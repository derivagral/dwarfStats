const DEEP_RUNES = new Set(['Rune_Vein', 'Rune_Delve', 'Rune_Anvil', 'Rune_Hearth']);

export function deepRuneEffects(sockets, primary, upgrades) {
  // Deep-only setups use the main sigil. In mixed setups an Oathword can
  // change the target, so we show the rune's rule without assigning a sigil.
  const deepOnly = sockets.every((rune) => !rune || DEEP_RUNES.has(rune));
  const marked = deepOnly && primary && Object.hasOwn(upgrades, primary.id)
    ? upgrades[primary.id] : {};
  return sockets.map((rune, index) => {
    if (!DEEP_RUNES.has(rune) || !(sockets[index - 1] || sockets[index + 1])) return null;
    if (rune === 'Rune_Hearth') {
      if (deepOnly && primary) {
        return primary.modifier ? { modifier: primary.modifier } : { unselected: true };
      }
      return { rule: '+1 to the chosen sigil upgrade' };
    }
    return marked[rune] ? { modifier: marked[rune] } : { rule: '+1 to the rune’s marked sigil upgrade' };
  });
}
