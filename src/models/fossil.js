const DAMAGE = 'Attributes.DamageSystem.Damage.';
const STONESKIN = 'Attributes.Base.DamageReduction%';
const BAR_NAMES = new Map([
  ['Attributes.Base.Damage%', 'Damage'],
  ['Attributes.Base.Armor%', 'Armor'],
  ['Attributes.Base.MaxHealth', 'Max Health'],
  [DAMAGE + 'Boss%', 'Boss Damage'],
  [DAMAGE + 'Fire%', 'Fire'],
  [DAMAGE + 'Lightning%', 'Lightning'],
  [DAMAGE + 'Arcane%', 'Arcane'],
  [DAMAGE + 'OneHanded%', 'Swords'],
  [DAMAGE + 'TwoHanded%', 'Two-Handed'],
  [DAMAGE + 'PoleArm%', 'Mauls & Maces'],
  [DAMAGE + 'Spear%', 'Spears'],
  [DAMAGE + 'Archery.Damage%', 'Archery'],
  [DAMAGE + 'Magery.Damage%', 'Magery'],
  [DAMAGE + 'Fists.Damage%', 'Fists'],
  [DAMAGE + 'Scythe.Damage%', 'Scythes'],
  [STONESKIN, 'Stoneskin'],
]);

function xpToLevel(xp) {
  // Reaching level L costs L(L+1)/2 cumulative XP.
  const level = Math.floor(Math.sqrt(xp * 2 + 0.25) - 0.5);
  const nextLevel = level + 1;
  if (nextLevel * (nextLevel + 1) / 2 <= xp) return nextLevel;
  return level * (level + 1) / 2 > xp ? level - 1 : level;
}

export function fossilProgress(fossilXp) {
  const earnedXp = new Map(fossilXp);
  const bars = [];
  let totalLevel = 0;
  for (const tag of new Set([...BAR_NAMES.keys(), ...earnedXp.keys()])) {
    const xp = earnedXp.get(tag);
    if (!(xp > 0)) continue;
    const level = xpToLevel(xp);
    const xpIntoLevel = xp - level * (level + 1) / 2;
    const percent = tag === STONESKIN ? 50 * (1 - 0.995 ** level)
      : BAR_NAMES.has(tag) ? level : undefined;
    bars.push({ tag, name: BAR_NAMES.get(tag) ?? tag, level, percent, xpIntoLevel, xpForNextLevel: level + 1 });
    totalLevel += level;
  }
  return { totalLevel, bars };
}
