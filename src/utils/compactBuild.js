import shareIds from '../data/buildShareIds.generated.json' with { type: 'json' };
import catalog from '../data/buildCatalog.generated.json' with { type: 'json' };

// These indexes are part of the link format. Keep their order stable across game updates.
const SLOTS = ['weapon', 'head', 'chest', 'legs', 'hands', 'feet', 'relic', 'ring-1', 'ring-2', 'neck', 'bracers', 'fossil', 'dragonling'];
const TAGS = [
  'Attributes.Base.Armor',
  'Attributes.Base.Damage',
  'Attributes.Base.MaxEnergy',
  'Attributes.Base.Armor%',
  'Attributes.Base.Damage%',
  'Attributes.Base.MaxHealth',
  'Attributes.Base.DamageReduction%',
  'Attributes.Abilities.PrimarySigil.DamageMultiplier',
  'Attributes.Abilities.SecondarySigil.DamageMultiplier',
  'Attributes.SigilCriticalChance%',
  'Attributes.SigilCriticalDamage%',
  'Attributes.SigilChargeSpeed%',
  'Attributes.SigilDamage%',
  'Attributes.Characteristics.Luck',
  'Attributes.DamageSystem.Damage.Boss%',
  'Attributes.DamageSystem.Damage.Physical%',
  'Attributes.DamageSystem.Damage.Fire%',
  'Attributes.DamageSystem.Damage.Arcane%',
  'Attributes.DamageSystem.Damage.Lightning%',
  'Attributes.DamageSystem.Damage.Magery.Damage%',
];
const TAG_PREFIXES = [
  'Attributes.DamageSystem.Damage.',
  'Attributes.Abilities.',
  'Attributes.Base.',
  'Attributes.',
  'Items.Modifiers.',
];
const PREFIX_CODE = /^([0-4]):/;
const FLOAT_BITS = new DataView(new ArrayBuffer(4));
const CATALOG_IDS = new Map(shareIds.map((key, index) => [key, index]));

function compactTail(values) {
  while (values.length && values.at(-1) === undefined) values.pop();
  return values;
}

function encodeId(key) {
  return CATALOG_IDS.get(key) ?? key;
}

function decodeId(key) {
  if (typeof key !== 'number') return key;
  const value = shareIds[key];
  if (value === undefined) throw new Error('Unknown build catalog ID.');
  return value;
}

function encodeTag(tag) {
  const index = TAGS.indexOf(tag);
  if (index >= 0) return index;
  const catalogId = CATALOG_IDS.get(tag);
  if (catalogId !== undefined) return TAGS.length + catalogId;
  const prefix = TAG_PREFIXES.findIndex((part) => tag.startsWith(part));
  if (prefix >= 0) return prefix + ':' + tag.slice(TAG_PREFIXES[prefix].length);
  return tag.startsWith('!') || PREFIX_CODE.test(tag) ? '!' + tag : tag;
}

function decodeTag(tag, decodeCatalogId) {
  if (typeof tag === 'number') {
    return tag < TAGS.length ? TAGS[tag] : decodeCatalogId(tag - TAGS.length);
  }
  if (tag.startsWith('!')) return tag.slice(1);
  const prefixCode = tag.match(PREFIX_CODE);
  return prefixCode ? TAG_PREFIXES[Number(prefixCode[1])] + tag.slice(2) : tag;
}

function encodeAmount(value) {
  // Save rolls are often float32s with long decimal expansions in JSON.
  // Encode their exact bits. Integers and true float64s stay as JSON numbers.
  if (!Object.is(value, -0) && (Number.isInteger(value) || Math.fround(value) !== value)) return value;
  FLOAT_BITS.setFloat32(0, value);
  return FLOAT_BITS.getUint32(0).toString(36);
}

function decodeAmount(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || !/^[a-z0-9]{1,7}$/.test(value)) throw new Error('Invalid roll value.');
  const bits = Number.parseInt(value, 36);
  if (bits > 0xffffffff) throw new Error('Invalid roll value.');
  FLOAT_BITS.setUint32(0, bits);
  return FLOAT_BITS.getFloat32(0);
}

const encodeRolls = (rolls) => rolls.map(([tag, value]) => [encodeTag(tag), encodeAmount(value)]);
const decodeRolls = (rolls, readTag) => (rolls ?? []).map(([tag, value]) => [readTag(tag), decodeAmount(value)]);

function encodeGear(item) {
  const slot = SLOTS.indexOf(item.slot);
  // The viewer already uses the catalog name when the shared name is empty.
  const name = item.name === catalog.items[item.row] ? '' : item.name;
  return compactTail([
    slot < 0 ? item.slot : slot, encodeId(item.row), name, encodeId(item.rarity), item.tier,
    item.rolls.length ? encodeRolls(item.rolls) : undefined,
    item.anvil.length ? encodeRolls(item.anvil) : undefined,
    item.lucky.length ? item.lucky.map(encodeTag) : undefined,
    item.sockets.length ? item.sockets.map(encodeId) : undefined,
    item.fossilXp === undefined ? undefined : encodeRolls(item.fossilXp),
    item.forged && [encodeId(item.forged.stat), encodeAmount(item.forged.amount), item.forged.level],
  ]);
}

function decodeGear([slot, row, name, rarity, tier, rolls, anvil, lucky, sockets, fossilXp, forged], readId, readTag) {
  return {
    slot: typeof slot === 'number' ? SLOTS[slot] : slot, row: readId(row), name, rarity: readId(rarity), tier,
    rolls: decodeRolls(rolls, readTag),
    anvil: decodeRolls(anvil, readTag),
    lucky: (lucky ?? []).map(readTag),
    sockets: (sockets ?? []).map(readId),
    ...(fossilXp != null && { fossilXp: decodeRolls(fossilXp, readTag) }),
    ...(forged != null && { forged: { stat: readId(forged[0]), amount: decodeAmount(forged[1]), level: forged[2] } }),
  };
}

function encodeSigil(selection) {
  return selection && compactTail([encodeId(selection.id), encodeId(selection.modifier), selection.rank]);
}

function decodeSigil([id, modifier, rank], readId) {
  return { id: readId(id), ...(modifier != null && { modifier: readId(modifier) }), ...(rank != null && { rank }) };
}

export function encodeCompactBuild(build) {
  const { name, level, race, weapon, oath, gear, sigils, cards, wildCard, investedAttributes } = build;
  return compactTail([
    name, level, encodeId(race), encodeId(weapon), encodeId(oath), gear.map(encodeGear),
    sigils && compactTail([encodeSigil(sigils.primary), encodeSigil(sigils.secondary)]),
    cards?.map(([id, count]) => [encodeId(id), count]), encodeId(wildCard),
    investedAttributes && encodeRolls(investedAttributes),
    build.sigilTrees?.map(([id, kills, answers, nodes]) => [encodeId(id), kills, answers, nodes]),
    build.lodeRing && [build.lodeRing.keep, build.lodeRing.ranks],
    build.greatTree,
    build.restingLords?.map(encodeId),
    build.dragonling && [build.dragonling.brood, build.dragonling.scales, ...build.dragonling.picks],
    build.oathXp,
    build.skillTree?.map(([key, rank]) => rank === 1 ? key : [key, rank]),
    build.oathPath,
  ]);
}

export function decodeCompactBuild(values, useCatalogIds) {
  const [name, level, race, weapon, oath, gear, sigils, cards, wildCard, investedAttributes] = values;
  const readId = useCatalogIds ? decodeId : (key) => key;
  const readTag = (tag) => decodeTag(tag, readId);
  return {
    v: 1, name, level,
    ...(useCatalogIds && values[17] != null && { oathPath: values[17] }),
    ...(useCatalogIds && values[16] != null && {
      skillTree: values[16].map(entry => typeof entry === 'string' ? [entry, 1] : entry),
    }),
    ...(useCatalogIds && values[15] != null && { oathXp: values[15] }),
    ...(useCatalogIds && values[13] != null && { restingLords: values[13].map(readId) }),
    ...(useCatalogIds && values[14] != null && { dragonling: { brood: values[14][0], scales: values[14][1], picks: values[14].slice(2) } }),
    ...(useCatalogIds && values[12] != null && { greatTree: values[12] }),
    ...(useCatalogIds && values[11] != null && { lodeRing: { keep: values[11][0], ranks: values[11][1] } }),
    ...(useCatalogIds && values[10] != null && {
      sigilTrees: values[10].map(([id, kills, answers, nodes]) => [readId(id), kills, answers, nodes]),
    }),
    ...(race != null && { race: readId(race) }),
    ...(weapon != null && { weapon: readId(weapon) }),
    ...(oath != null && { oath: readId(oath) }),
    gear: gear.map((item) => decodeGear(item, readId, readTag)),
    ...(sigils != null && {
      sigils: {
        ...(sigils[0] != null && { primary: decodeSigil(sigils[0], readId) }),
        ...(sigils[1] != null && { secondary: decodeSigil(sigils[1], readId) }),
      },
    }),
    ...(cards != null && { cards: cards.map(([id, count]) => [readId(id), count]) }),
    ...(wildCard != null && { wildCard: readId(wildCard) }),
    ...(useCatalogIds && investedAttributes != null && { investedAttributes: decodeRolls(investedAttributes, readTag) }),
  };
}
