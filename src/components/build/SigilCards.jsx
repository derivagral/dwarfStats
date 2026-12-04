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

export function SigilCards({ sigils }) {
  return (
    <section className="sigils-section" aria-labelledby="sigils-title">
      <h2 id="sigils-title">Sigils</h2>
      <div className="sigil-grid">
        {SLOTS.map(([key, label]) => {
          const selection = sigils[key];
          const modifier = selection?.modifier;
          const description = modifier && Object.hasOwn(catalog.sigilModifiers, modifier)
            ? catalog.sigilModifiers[modifier] : undefined;
          return (
            <article className="sigil-card" key={key}>
              <p className="slot-label">{label}</p>
              <h3>{selection ? sigilName(selection.id) : 'No sigil selected'}</h3>
              {selection && (modifier ? (
                <div className="sigil-modifier" title={modifier}>
                  <p><strong>{modifierName(modifier)}</strong> <span className="muted">· Rank {selection.rank}</span></p>
                  {description && <p className="sigil-description">{description}</p>}
                </div>
              ) : <p className="sigil-modifier muted">No modifier selected</p>)}
            </article>
          );
        })}
      </div>
    </section>
  );
}
