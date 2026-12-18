import { oathKeys } from '../models/oath.js';

// Dwarven Realms stores character equipment in Unreal's tagged SaveGame format.
// Property lengths let us skip unrelated data without deserializing the entire save.
const utf8 = new TextDecoder();
const utf16 = new TextDecoder('utf-16le');
const SESSION_CLASS = '/Game/DwarvenRealms/Core/Save/BP_GameSave_Session.BP_GameSave_Session_C';
const RUPTURE_CARDS_TABLE = '/Game/DwarvenRealms/UI/Data/DT_RuptureCards.DT_RuptureCards';
const MAX_COLLECTION = 1024;

class Reader {
  constructor(view) {
    this.view = view;
    this.offset = 0;
  }

  take(size) {
    const start = this.offset;
    if (size < 0 || start + size > this.view.byteLength) {
      throw new Error('Unexpected end of save data.');
    }
    this.offset += size;
    return start;
  }

  byte() { return this.view.getUint8(this.take(1)); }
  short() { return this.view.getUint16(this.take(2), true); }
  int() { return this.view.getInt32(this.take(4), true); }
  float() { return this.view.getFloat32(this.take(4), true); }
  double() { return this.view.getFloat64(this.take(8), true); }

  string() {
    const count = this.int();
    if (count === 0) return '';
    const width = count < 0 ? 2 : 1;
    const size = Math.abs(count) * width;
    const start = this.take(size);
    if (this.view.getUint8(start + size - 1) !== 0 ||
        (width === 2 && this.view.getUint8(start + size - 2) !== 0)) {
      throw new Error('Invalid string in save data.');
    }
    const bytes = new Uint8Array(this.view.buffer, this.view.byteOffset + start, size - width);
    return (width === 2 ? utf16 : utf8).decode(bytes);
  }

  subreader(size) {
    const start = this.take(size);
    return new Reader(new DataView(this.view.buffer, this.view.byteOffset + start, size));
  }
}

function readType(reader, depth = 0) {
  if (depth > 12) throw new Error('Invalid property type in save data.');
  const name = reader.string();
  const count = reader.int();
  if (count < 0 || count > 8) throw new Error('Invalid property type in save data.');
  const parameters = Array.from({ length: count }, () => readType(reader, depth + 1));
  return { name, parameters };
}

function* properties(reader) {
  while (true) {
    const name = reader.string();
    if (name === 'None') return;
    const type = readType(reader);
    const size = reader.int();
    const flags = reader.byte();
    if (flags & 1) reader.take(4); // Static array index
    if (flags & 2) reader.take(16); // Property GUID
    if (flags & 4) {
      const extensions = reader.byte();
      if (extensions !== 0) throw new Error('Unsupported property extension in the save.');
    }
    yield { name, type, flags, value: reader.subreader(size) };
  }
}

function fields(reader) {
  return new Map(Array.from(properties(reader), (property) => [property.name, property]));
}

function list(property, readEntry, maxCount = MAX_COLLECTION) {
  if (!property) return [];
  const { type, value } = property;
  if (type.name !== 'ArrayProperty' || type.parameters[0]?.name !== 'StructProperty') {
    throw new Error(`Unsupported format for ${property.name}.`);
  }
  const count = value.int();
  if (count < 0 || count > maxCount || count > Math.floor((value.view.byteLength - 4) / 9)) {
    throw new Error('Invalid count for ' + property.name + '.');
  }
  const entries = Array.from({ length: count }, () => readEntry(fields(value)));
  if (value.offset !== value.view.byteLength) throw new Error(`Invalid data for ${property.name}.`);
  return entries;
}

const readString = (field) => field?.value.string();
const readInt = (field) => field?.value.int();

function rowHandle(itemFields) {
  return {
    table: readString(itemFields.get('DataTable')),
    row: readString(itemFields.get('RowName')),
  };
}

function learnedSkill(skill) {
  const handle = skill.get('Handle');
  if (!handle) return undefined;
  const { table, row } = rowHandle(fields(handle.value));
  const level = readInt(skill.get('Level'));
  if (row && row !== 'None' && level > 0) return { table, row, level };
}

function attribute(itemFields) {
  const tag = itemFields.get('GameplayTag');
  const magnitude = itemFields.get('Value');
  return {
    tag: tag && gameplayTag(fields(tag.value)),
    value: readNumber(magnitude),
  };
}

function readNumber(field) {
  if (field?.type.name === 'FloatProperty') return field.value.float();
  if (field?.type.name === 'DoubleProperty') return field.value.double();
}

function gameplayTag(tagFields) {
  return readString(tagFields.get('TagName'));
}

function heartBar(barFields) {
  const bar = barFields.get('Bar');
  return {
    tag: bar && gameplayTag(fields(bar.value)),
    value: readNumber(barFields.get('Xp')),
  };
}

function enumName(field) {
  return readString(field)?.split('::').pop();
}

function readMap(property, keyType, valueType, readValue) {
  if (!property) return new Map();
  const { type, value } = property;
  if (type.name !== 'MapProperty' || type.parameters[0]?.name !== keyType ||
      type.parameters[1]?.name !== valueType) {
    throw new Error('Unsupported format for ' + property.name + '.');
  }
  const removed = value.int();
  if (removed < 0 || removed > MAX_COLLECTION) throw new Error('Invalid data for ' + property.name + '.');
  for (let index = 0; index < removed; index++) value.string();
  const count = value.int();
  if (count < 0 || count > MAX_COLLECTION) throw new Error('Invalid count for ' + property.name + '.');
  const entries = new Map();
  for (let index = 0; index < count; index++) {
    const key = value.string();
    entries.set(key, readValue(value));
  }
  if (value.offset !== value.view.byteLength) throw new Error('Invalid data for ' + property.name + '.');
  return entries;
}

function sigilChoice(choices, ranks, sigilKey, modifierKey) {
  const id = choices.get(sigilKey);
  if (!id || id === 'None' || ranks.get(sigilKey) === 0) return undefined;
  const modifier = choices.get(modifierKey);
  const rank = ranks.get(modifierKey);
  if (!modifier || modifier === 'None' || !(rank > 0)) return { id };
  return { id, modifier, rank };
}

const oathSkills = {
  spear: 'SpearSkill', magery: 'MagerySkill', mauls: 'MaulsSkill', bow: 'BowSkill',
  fists: 'UnarmedSkill', scythe: 'ScytheSkill', axe: 'TwoHandSkill', sword: 'OneHandSkill',
};

function withOathXp(oath, data) {
  const skill = data.get(oathSkills[oath.id.split('-')[0]]);
  if (skill?.type.name !== 'Int64Property' || skill.value.view.byteLength !== 8) return oath;
  const xp = Number(skill.value.view.getBigInt64(0, true));
  return Number.isSafeInteger(xp) && xp >= 0 ? { ...oath, xp } : oath;
}

function stanceOaths(property) {
  const records = readMap(property, 'EnumProperty', 'StructProperty', fields);
  return Array.from(records.values(), (record) => {
    const id = readString(record.get('Subclass'));
    const choices = readMap(record.get('Choices'), 'NameProperty', 'NameProperty', (entry) => entry.string());
    const ranks = readMap(record.get('Ranks'), 'NameProperty', 'IntProperty', (entry) => entry.int());
    const primary = sigilChoice(choices, ranks, 'qspell', 'qmod');
    const secondary = sigilChoice(choices, ranks, 'rspell', 'rmod');
    const byKey = new Map(Array.from(ranks, ([key, rank]) => [key.toLowerCase(), rank]));
    const attacks = new Map(Array.from(choices, ([key, choice]) => [key.toLowerCase(), choice]));
    return { id, primary, secondary, ...(ranks.size && {
      path: [oathKeys.map(key => byKey.get(key) ?? 0), attacks.get('q') ?? '', attacks.get('r') ?? ''],
    }) };
  }).filter(({ id }) => id && id !== 'None');
}

function lodeRing(session) {
  const stones = session.get('LodeLastStones');
  if (!stones) return undefined;
  const { type, value } = stones;
  const count = value.int();
  if (type.name !== 'ArrayProperty' || type.parameters[0]?.name !== 'IntProperty' ||
      count < 0 || count > 64 || value.view.byteLength !== 4 + count * 4) {
    throw new Error('Invalid Lode Ring preset.');
  }
  const ranks = Array.from({ length: count }, () => value.int());
  if (ranks.some((rank) => rank < 0)) throw new Error('Invalid Lode Ring rank.');
  return { ranks, keep: Boolean(session.get('bLodeKeepStones')?.flags & 16) };
}

function sigilTrees(property) {
  const trees = readMap(property, 'NameProperty', 'StructProperty', fields);
  return Array.from(trees, ([id, record]) => {
    const answers = readMap(record.get('Answers'), 'NameProperty', 'NameProperty', (entry) => entry.string());
    const order = record.get('Order');
    const count = order?.value.int() ?? 0;
    if (count < 0 || count > MAX_COLLECTION || (order && order.type.parameters[0]?.name !== 'NameProperty')) {
      throw new Error('Invalid sigil tree order.');
    }
    const nodes = Array.from({ length: count }, () => order.value.string());
    const kills = record.get('Kills')?.value.view.getBigInt64(0, true) ?? 0n;
    return [id, kills.toString(), [...answers], nodes];
  });
}

function dragonTraining(record) {
  return {
    scales: readNumber(record.get('ScalesFed')) ?? readInt(record.get('ScalesFed')) ?? 0,
    picks: ['HuntPick', 'CallPick', 'TemperPick'].map(key => enumName(record.get(key)) ?? 'Closed'),
  };
}

function restingLords(property) {
  if (!property) return [];
  const count = property.value.int();
  if (property.type.parameters[0]?.name !== 'NameProperty' || count < 0 || count > MAX_COLLECTION) {
    throw new Error('Invalid resting Lords list.');
  }
  return Array.from({ length: count }, () => property.value.string());
}

function item(itemFields) {
  const handle = itemFields.get('ItemHandle');
  const pet = itemFields.get('Dragonling');
  const dragon = pet && fields(pet.value);
  const brood = dragon && enumName(dragon.get('Brood'));
  const forgedStat = enumName(itemFields.get('ForgedStat'));
  const forgedAmount = readNumber(itemFields.get('ForgedAmount'));
  return {
    ...(brood && brood !== 'None' && { dragonling: { brood, ...dragonTraining(dragon) } }),
    ...(handle && rowHandle(fields(handle.value))),
    name: readString(itemFields.get('GeneratedName')),
    rarity: enumName(itemFields.get('Rarity')),
    tier: readInt(itemFields.get('ItemTier')),
    attributes: list(itemFields.get('GeneratedEquipmentAttributes'), attribute),
    anvil: list(itemFields.get('AnvilGains'), attribute),
    lucky: list(itemFields.get('LuckyLines'), gameplayTag),
    sockets: list(itemFields.get('Sockets'), (socket) => readString(socket.get('RuneId'))),
    fossilXp: list(itemFields.get('HeartXp'), heartBar),
    forged: forgedStat && forgedStat !== 'None' && Number.isFinite(forgedAmount)
      ? { stat: forgedStat, amount: forgedAmount, level: readInt(itemFields.get('ForgedLevel')) ?? 0 }
      : undefined,
  };
}

export function readCurrentSave(bytes) {
  const reader = new Reader(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  if (reader.int() !== 0x53415647) throw new Error('Choose a Dwarven Realms character .sav file.');
  if (reader.int() !== 3) throw new Error('This save uses an unsupported Unreal save format.');
  reader.take(8); // UE4 and UE5 package versions
  const major = reader.short();
  const minor = reader.short();
  reader.take(6); // Engine patch and changelist
  reader.string(); // Engine branch
  reader.take(4); // Custom version serialization format
  reader.take(20 * reader.int()); // Custom version GUIDs and version numbers
  if (major !== 5 || minor < 4 || reader.string() !== SESSION_CLASS) {
    throw new Error('Choose a character save from the current Dwarven Realms update.');
  }
  // UE 5.8 writes serialization control before the root's tagged properties.
  if (minor >= 8 && reader.byte() !== 0) {
    throw new Error('Unsupported character save serialization.');
  }
  const session = fields(reader);
  const player = session.get('PlayerData');
  if (!player) throw new Error('No character data found in this save.');
  const data = fields(player.value);
  if (!data.has('EquipmentItems') || !data.has('HotbarItems')) {
    throw new Error('Equipment data is missing from this character save.');
  }
  const skills = list(data.get('CharacterSkills'), learnedSkill, 10000).filter(Boolean);
  const tree = skills.filter(skill => skill.table === '/Game/DwarvenRealms/UI/Data/DT_ElvenTreeNodes.DT_ElvenTreeNodes');
  const bond = session.get('Dragonbond');
  const equipment = list(data.get('EquipmentItems'), item);
  const pet = equipment.find(entry => entry.dragonling)?.dragonling;
  const crown = tree.find(skill => skill.row === 'Roots_Crown')?.level ?? 0;
  const best = Math.max(0, readInt(session.get('LadderBest')) ?? readInt(data.get('EndZoneLevel')) ?? 0);
  const customization = data.get('CustomizationData');
  return {
    name: readString(data.get('playerName')),
    level: readInt(data.get('Level')) ?? readInt(data.get('level')),
    investedAttributes: list(data.get('Attributes'), attribute),
    race: customization && enumName(fields(customization.value).get('Race')),
    oaths: stanceOaths(session.get('StanceOaths')).map(oath => withOathXp(oath, data)),
    sigilTrees: sigilTrees(session.get('SigilTrees')),
    lodeRing: lodeRing(session),
    skillTree: skills.filter(skill => skill.table === '/Game/DwarvenRealms/UI/SkillTree_S3/SkillDataTables/DT_GENERATED_SkillTree_Main.DT_GENERATED_SkillTree_Main')
      .map(skill => [skill.row.replace(/^UI_SkillTreeNode_/, ''), skill.level]),
    cards: skills.filter(skill => skill.table === RUPTURE_CARDS_TABLE).map(skill => [skill.row, skill.level]),
    greatTree: tree.length || session.get('bElvenTreeWoken')?.flags & 16
      ? [tree.reduce((sum, skill) => sum + skill.level, 0), crown, Math.min(2147483647, 250 + 3 * (best + crown))]
      : undefined,
    wildCard: readString(session.get('RuptureWildCardPick')),
    equipment,
    restingLords: restingLords(session.get('RestingLords')),
    dragonling: bond || pet ? { brood: pet?.brood ?? 'Unknown', ...(bond ? dragonTraining(fields(bond.value)) : pet) } : undefined,
    hotbar: list(data.get('HotbarItems'), item),
  };
}
