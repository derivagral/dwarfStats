import React from 'react';
import catalog from '../../data/buildCatalog.generated.json';

function humanizeId(id) {
  return id.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
}

export function sigilName(id) {
  return Object.hasOwn(catalog.sigils, id) ? catalog.sigils[id] : humanizeId(id);
}

export function modifierName(tag) {
  const key = tag.replace(/^EasyRPG\./, '');
  return Object.hasOwn(catalog.attributes, key)
    ? catalog.attributes[key][0]
    : humanizeId(tag.split('.').at(-1)).replace('Bruning', 'Burning');
}

const SLOTS = [['primary', 'Primary'], ['secondary', 'Secondary']];

export function SigilCards({ sigils = {}, trees = [] }) {
  const slots = SLOTS.map(([key, label]) => [key, label, sigils[key]]);
  for (const [id] of trees) {
    if (!Object.values(sigils).some(selection => selection?.id === id)) {
      slots.push(['tree-' + id, 'Unequipped', { id }]);
    }
  }
  return (
    <section className="sigils-section" aria-labelledby="sigils-title">
      <h2 id="sigils-title">Sigils</h2>
      <div className="sigil-grid">
        {slots.map(([key, label, selection]) => {
          const tree = trees.find(([id]) => id === selection?.id);
          const modifier = selection?.modifier;
          const description = modifier && Object.hasOwn(catalog.sigilModifiers, modifier)
            ? catalog.sigilModifiers[modifier] : undefined;
          return (
            <article className="sigil-card" key={key}>
              <p className="slot-label">{label}</p>
              <h3>{selection ? sigilName(selection.id) : 'No sigil selected'}</h3>
              {selection && label !== 'Unequipped' && (modifier ? (
                <div className="sigil-modifier" title={modifier}>
                  <p><strong>{modifierName(modifier)}</strong> <span className="muted">· Rank {selection.rank}</span></p>
                  {description && <p className="sigil-description">{description}</p>}
                </div>
              ) : <p className="sigil-modifier muted">No modifier selected</p>)}
              {tree && <div className="sigil-modifier">
                <p className="muted">{BigInt(tree[1]).toLocaleString('en')} kills</p>
                {tree[2].map(([branch, choice]) => <p className="roll-row" key={branch}>
                  <span>{branch}</span><strong>{humanizeId(choice)}</strong>
                </p>)}
                {tree[3].length > 0 && <p><strong>Allocation order</strong><br />{tree[3].join(' → ')}</p>}
              </div>}
            </article>
          );
        })}
      </div>
    </section>
  );
}
