import React from 'react';
import catalog from '../../data/buildCatalog.generated.json';
import { describeRuptureCards } from '../../models/ruptureCards.js';

export function RuptureCards({ cards, wildCard, resting, headingRef }) {
  const held = new Set(cards.map(([id]) => id));
  const restingOnly = [...new Set(resting)].filter(id => !held.has(id)).map(id => [id, 1]);
  const rows = describeRuptureCards([...cards, ...restingOnly], wildCard, catalog.cards, resting);
  const lords = rows.filter(({ rarity }) => rarity === 'Lord').length;
  const wildTarget = rows.find(({ wildTarget }) => wildTarget);
  return (
    <section className="cards-section" aria-labelledby="cards-title">
      <h2 id="cards-title" tabIndex={-1} ref={headingRef}>Rupture Cards</h2>
      {rows.length === 0 ? <p className="muted">No Rupture cards learned yet.</p> : (
        <>
          <p className="cards-summary muted">
            <span>{lords} Lords learned{resting && ` · ${rows.filter(card => card.rarity === 'Lord' && !resting.includes(card.id)).length} active`}</span>
            {wildTarget && <span>Wild Card doubles {wildTarget.name}</span>}
          </p>
          <div className="card-grid">
            {rows.map((card) => (
              <article className="rupture-card" key={card.id} data-rarity={card.rarity.toLowerCase()}>
                <div className="card-kicker">
                  <span className="slot-label">{card.rarity}</span>
                  {card.rarity === 'Lord' && resting && <span>{resting.includes(card.id) ? 'Resting' : 'Active'}</span>}
                  {card.rarity !== 'Lord' && <span>{card.copies} held</span>}
                </div>
                <h3>{card.name}</h3>
                {card.wildTarget && <p className="card-wild">Wild Card ×2 · counts as {card.effectiveCopies}</p>}
                {card.effect && <p className="card-effect">{card.effect}</p>}
                {card.completion && (
                  <p className="card-completion" data-complete={card.complete}>
                    <strong>{card.complete ? 'Complete' : 'With all 4'}</strong> · {card.completion}
                  </p>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
