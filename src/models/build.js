import { activeWildCard } from './ruptureCards.js';

const EQUIPMENT_SLOTS = [
  'head', 'chest', 'legs', 'hands', 'feet', 'relic', 'ring-1', 'ring-2', 'neck', 'bracers',
  'fossil', 'equipment-12', 'equipment-13', 'equipment-14', 'dragonling', 'equipment-16',
];

const SLOT_LABELS = {
  head: 'Helmet', chest: 'Chest', legs: 'Pants', hands: 'Gloves', feet: 'Boots', relic: 'Relic',
  'ring-1': 'Ring 1', 'ring-2': 'Ring 2', neck: 'Amulet', bracers: 'Bracers',
  fossil: 'Fossil', dragonling: 'Dragonling', weapon: 'Weapon',
};

export function slotLabel(slot) {
  if (Object.hasOwn(SLOT_LABELS, slot)) return SLOT_LABELS[slot];
  return slot.replace(/-/g, ' ').replace(/^./, (letter) => letter.toUpperCase());
}

const WEAPON_FAMILIES = [
  ['spear', /^Weapon_(?:Spear|MetalSpear)(?:_|$)/i, 'Spear'],
  ['magery', /^(?:Weapon_(?:Magery|Wand)|Weapon_Test_Wand)(?:_|$)/i, 'Wand'],
  ['mauls', /^Weapon_(?:Maul|Polearm_Stance|(?:Bone|Metal)_Hammer)(?:_|$)/i, 'Maul'],
  ['bow', /^Weapon_(?:.*_)?Bow(?:_|$)/i, 'Bow'],
  ['fists', /^Weapon_Fists(?:_|$)/i, 'Fists'],
  ['scythe', /^Weapon_(?:Necro|Scythe)(?:_|$)/i, 'Scythe'],
  ['axe', /^Weapon_(?:TwoHanded|Two_Handed|2H|Axe|Starfish_Axe)(?:_|$)/i, 'Axe'],
  ['sword', /^Weapon_(?:(?:.*_)?Sword|1H|One_Handed)(?:_|$)/i, 'Sword'],
];

function savedRolls(entries) {
  return entries
    .filter(({ tag, value }) => tag && tag !== 'None' && Number.isFinite(value))
    .map(({ tag, value }) => [tag.replace(/^EasyRPG\./, ''), value]);
}

export function createBuild(save) {
  const toGear = (item, slot) => ({
    slot,
    row: item.row,
    name: item.name || '',
    rarity: item.rarity || '',
    tier: item.tier || 0,
    rolls: savedRolls(item.attributes),
    anvil: savedRolls(item.anvil),
    lucky: item.lucky.filter(Boolean).map((tag) => tag.replace(/^EasyRPG\./, '')),
    sockets: item.sockets.map((rune) => rune && rune !== 'None' ? rune : ''),
    ...(slot === 'fossil' && {
      fossilXp: savedRolls(item.fossilXp ?? []).filter(([, xp]) => xp >= 0 && xp <= Number.MAX_SAFE_INTEGER),
    }),
    ...(item.forged && { forged: item.forged }),
  });
  const equipped = (item) => item.row && item.row !== 'None';
  const weapons = save.hotbar
    .map((item, index) => equipped(item) && toGear(item, index ? `hotbar-${index + 1}` : 'weapon'))
    .filter(Boolean);
  const equipment = save.equipment
    .map((item, index) => equipped(item) && toGear(item, EQUIPMENT_SLOTS[index] ?? `equipment-${index + 1}`))
    .filter(Boolean);
  const weaponRows = weapons.filter(({ row }) => /^Weapon_/i.test(row));
  const family = weaponRows.length ? WEAPON_FAMILIES.find(([, pattern]) => pattern.test(weaponRows[0].row)) : undefined;
  const oath = family && (save.oaths ?? []).find(({ id }) => id.startsWith(family[0] + '-'));
  const sigils = oath && Object.fromEntries([
    ['primary', oath.primary],
    ['secondary', oath.secondary],
  ].filter(([, selection]) => selection));
  const cards = save.cards ?? [];
  const wildCard = activeWildCard(cards, save.wildCard, save.restingLords);
  return {
    v: 1,
    ...(save.restingLords && { restingLords: save.restingLords }),
    ...(save.dragonling && { dragonling: save.dragonling }),
    ...(save.greatTree && { greatTree: save.greatTree }),
    ...(save.lodeRing && { lodeRing: save.lodeRing }),
    ...(save.sigilTrees?.length && { sigilTrees: save.sigilTrees }),
    name: save.name || '',
    level: save.level ?? 0,
    investedAttributes: savedRolls(save.investedAttributes ?? [])
      .filter(([, points]) => points > 0 && points <= Number.MAX_SAFE_INTEGER),
    ...(save.race && save.race !== 'None' && { race: save.race }),
    ...(family && { weapon: family[2] }),
    ...(save.skillTree?.length && { skillTree: save.skillTree }),
    ...(oath && { oath: oath.id }),
    ...(oath?.path && { oathPath: oath.path }),
    ...(oath?.xp != null && { oathXp: oath.xp }),
    ...(sigils && Object.keys(sigils).length > 0 && { sigils }),
    cards,
    ...(wildCard && { wildCard }),
    gear: [...weapons, ...equipment],
  };
}
