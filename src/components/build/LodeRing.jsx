import React from 'react';

const buffs = [
  ['Warband', rank => `Elites come ${25 * rank}% more often.`],
  ['Kin-Call', rank => `A killed elite calls another ${10 * rank}% of the time.`],
  ['Prime Blood', rank => `${10 * rank}% more of the elites are Primes.`],
  ['Twin Coffers', rank => `An elite’s chest is a twin chest ${15 * rank}% of the time.`],
  ['Torn Hours', () => 'Time tears come more often.'],
  ['Brood Cache', () => 'Qhik’zichar and the Emerald spider leave more chests.'],
];

export function LodeRing({ ring }) {
  const stones = ring.ranks.reduce((total, rank) => total + rank, 0);
  return <section className="sigils-section" aria-labelledby="lode-title">
    <h2 id="lode-title">Lode Ring preset</h2>
    <p className="cards-summary">{stones} stones · Keep stones {ring.keep ? 'on' : 'off'}</p>
    <div className="sigil-grid">
      {ring.ranks.map((rank, index) => rank > 0 && <article className="sigil-card" key={index}>
        <h3>{buffs[index]?.[0] ?? `Lode ${index + 1}`} {['', 'I', 'II', 'III'][rank] ?? rank}</h3>
        <p>{buffs[index]?.[1](rank)}</p>
      </article>)}
    </div>
  </section>;
}
