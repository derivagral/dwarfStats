import React from 'react';
import { fossilProgress } from '../../models/fossil.js';

const levels = new Intl.NumberFormat('en');
const bonuses = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });

export function FossilStats({ xp }) {
  if (!xp) return <p className="muted">Fossil progression is missing from this link.</p>;
  const { totalLevel, bars } = fossilProgress(xp);
  return (
    <section className="fossil-details" aria-label="Fossil progression">
      <h4>Total level {levels.format(totalLevel)}</h4>
      {bars.length === 0 ? <p className="muted">No fossil XP earned yet.</p> : (
        <ul className="fossil-bars">
          {bars.map(({ tag, name, level, percent, xpIntoLevel, xpForNextLevel }) => (
            <li key={tag}>
              <div className="fossil-bar-label">
                <span>{name}</span>
                {percent !== undefined && <span className="fossil-bonus">
                  {percent > 0 && name !== 'Stoneskin' ? '+' : ''}{bonuses.format(percent)}%
                </span>}
                <span className="fossil-level">Lv {levels.format(level)}</span>
              </div>
              <progress
                value={xpIntoLevel}
                max={xpForNextLevel}
                aria-label={name + ' progress to next level'}
                title={levels.format(xpIntoLevel) + ' / ' + levels.format(xpForNextLevel) + ' XP to next level'}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
