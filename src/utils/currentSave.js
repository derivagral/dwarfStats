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

function ruptureCard(skill) {
  const handle = skill.get('Handle');
  if (!handle) return undefined;
  const { table, row } = rowHandle(fields(handle.value));
  const level = readInt(skill.get('Level'));
  if (table === RUPTURE_CARDS_TABLE && row && row !== 'None' && level > 0) return [row, level];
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

function stanceOaths(property) {
  const records = readMap(property, 'EnumProperty', 'StructProperty', fields);
  return Array.from(records.values(), (record) => {
    const id = readString(record.get('Subclass'));
    const choices = readMap(record.get('Choices'), 'NameProperty', 'NameProperty', (entry) => entry.string());
    const ranks = readMap(record.get('Ranks'), 'NameProperty', 'IntProperty', (entry) => entry.int());
    const primary = sigilChoice(choices, ranks, 'qspell', 'qmod');
    const secondary = sigilChoice(choices, ranks, 'rspell', 'rmod');
    return { id, primary, secondary };
  }).filter(({ id }) => id && id !== 'None');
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

function item(itemFields) {
  const handle = itemFields.get('ItemHandle');
  const forgedStat = enumName(itemFields.get('ForgedStat'));
  const forgedAmount = readNumber(itemFields.get('ForgedAmount'));
  return {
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
  const customization = data.get('CustomizationData');
  return {
    name: readString(data.get('playerName')),
    level: readInt(data.get('Level')) ?? readInt(data.get('level')),
    investedAttributes: list(data.get('Attributes'), attribute),
    race: customization && enumName(fields(customization.value).get('Race')),
    oaths: stanceOaths(session.get('StanceOaths')),
    sigilTrees: sigilTrees(session.get('SigilTrees')),
    cards: list(data.get('CharacterSkills'), ruptureCard, 10000).filter(Boolean),
    wildCard: readString(session.get('RuptureWildCardPick')),
    equipment: list(data.get('EquipmentItems'), item),
    hotbar: list(data.get('HotbarItems'), item),
  };
}
