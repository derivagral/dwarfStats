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

function compactTail(values) {
  while (values.length && values.at(-1) === undefined) values.pop();
  return values;
}

function encodeTag(tag) {
  const index = TAGS.indexOf(tag);
  if (index >= 0) return index;
  const prefix = TAG_PREFIXES.findIndex((part) => tag.startsWith(part));
  if (prefix >= 0) return prefix + ':' + tag.slice(TAG_PREFIXES[prefix].length);
  return tag.startsWith('!') || PREFIX_CODE.test(tag) ? '!' + tag : tag;
}

function decodeTag(tag) {
  if (typeof tag === 'number') return TAGS[tag];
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
const decodeRolls = (rolls) => (rolls ?? []).map(([tag, value]) => [decodeTag(tag), decodeAmount(value)]);

function encodeGear(item) {
  const slot = SLOTS.indexOf(item.slot);
  return compactTail([
    slot < 0 ? item.slot : slot, item.row, item.name, item.rarity, item.tier,
    item.rolls.length ? encodeRolls(item.rolls) : undefined,
    item.anvil.length ? encodeRolls(item.anvil) : undefined,
    item.lucky.length ? item.lucky.map(encodeTag) : undefined,
    item.sockets.length ? item.sockets : undefined,
    item.fossilXp === undefined ? undefined : encodeRolls(item.fossilXp),
    item.forged && [item.forged.stat, encodeAmount(item.forged.amount), item.forged.level],
  ]);
}

function decodeGear([slot, row, name, rarity, tier, rolls, anvil, lucky, sockets, fossilXp, forged]) {
  return {
    slot: typeof slot === 'number' ? SLOTS[slot] : slot, row, name, rarity, tier,
    rolls: decodeRolls(rolls),
    anvil: decodeRolls(anvil),
    lucky: (lucky ?? []).map(decodeTag),
    sockets: sockets ?? [],
    ...(fossilXp != null && { fossilXp: decodeRolls(fossilXp) }),
    ...(forged != null && { forged: { stat: forged[0], amount: decodeAmount(forged[1]), level: forged[2] } }),
  };
}

function encodeSigil(selection) {
  return selection && compactTail([selection.id, selection.modifier, selection.rank]);
}

function decodeSigil([id, modifier, rank]) {
  return { id, ...(modifier != null && { modifier }), ...(rank != null && { rank }) };
}

export function encodeCompactBuild(build) {
  const { name, level, race, weapon, oath, gear, sigils, cards, wildCard } = build;
  return compactTail([
    name, level, race, weapon, oath, gear.map(encodeGear),
    sigils && compactTail([encodeSigil(sigils.primary), encodeSigil(sigils.secondary)]),
    cards, wildCard,
  ]);
}

export function decodeCompactBuild([name, level, race, weapon, oath, gear, sigils, cards, wildCard]) {
  return {
    v: 1, name, level,
    ...(race != null && { race }),
    ...(weapon != null && { weapon }),
    ...(oath != null && { oath }),
    gear: gear.map(decodeGear),
    ...(sigils != null && {
      sigils: {
        ...(sigils[0] != null && { primary: decodeSigil(sigils[0]) }),
        ...(sigils[1] != null && { secondary: decodeSigil(sigils[1]) }),
      },
    }),
    ...(cards != null && { cards }),
    ...(wildCard != null && { wildCard }),
  };
}
