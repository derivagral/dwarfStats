// Fixed row-major order in the share format, matching DT_SubclassTrees.
export const oathKeys = [
  'might', 'q', 'edge', 'qpow', 'qspell', 'qflow', 'n1', 'n2', 'focus',
  'swift', 'qmod', 'quick', 'rpow', 'r', 'rflow', 'qrel', 'rspell',
  'n3', 'rmod', 'n4', 'cap', 'rrel',
];

// Fitted to Starcaller screenshots at mastery 921 and 4,449. Store the
// original stance XP in links so rounding and later tiers can be revised.
export function estimateMastery(xp) {
  const earned = xp - 95750;
  if (!Number.isSafeInteger(xp) || earned < 0) return null;
  // Invert the cumulative cost n * (3201 + n) / 4.
  const level = Math.floor((Math.sqrt(3201 ** 2 + 16 * earned) - 3201) / 2);
  const cost = n => Math.ceil(n * (3201 + n) / 4);
  return { level, progress: earned - cost(level), next: cost(level + 1) - cost(level) };
}
