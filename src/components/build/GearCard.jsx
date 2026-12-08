import React from 'react';
import catalog from '../../data/buildCatalog.generated.json';
import { slotLabel } from '../../models/build.js';
import { deepRuneEffects } from '../../models/runeEffects.js';
import { modifierName, sigilName } from './SigilCards.jsx';
import { FossilStats } from './FossilStats.jsx';

const numberFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
const forgePercent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2, signDisplay: 'exceptZero' });

function humanize(value) {
  return value.replace(/[_-]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\bCritcal\b/g, 'Critical');
}

function readableTag(tag) {
  return tag.replace(/^(Attributes|Items\.Modifiers)\./, '')
    .replace(/^(Base|DamageSystem\.Damage|Characteristics|Abilities)\./, '')
    .split('.').map(humanize).join(' ').replace(/%$/, '');
}

function rollValue(tag, amount) {
  const percent = tag.endsWith('%') || /\.(?:Additional)?DamageMultiplier$/.test(tag);
  return numberFormat.format(percent ? amount * 100 : amount) + (percent ? '%' : '');
}

function itemName(row) {
  return Object.hasOwn(catalog.items, row) ? catalog.items[row] : humanize(row);
}

function RollList({ rolls, lucky = [] }) {
  return (
    <ul className="rolls">
      {rolls.map(([tag, amount], index) => {
        const [name, description] = Object.hasOwn(catalog.attributes, tag) ? catalog.attributes[tag] : [];
        const modifier = tag.startsWith('Items.Modifiers.');
        return (
          <li key={`${tag}:${index}`} className={modifier ? 'modifier' : undefined}>
            <span className="roll-row" title={tag}>
              <span>{name || readableTag(tag)}{lucky.includes(tag) && <small className="lucky-mark">Lucky</small>}</span>
              {(!modifier || amount !== 1 || !description) && <span className="roll-value">{rollValue(tag, amount)}</span>}
            </span>
            {modifier && description && <p className="modifier-description">{description}</p>}
          </li>
        );
      })}
    </ul>
  );
}

export function GearCard({ item, primarySigil }) {
  const baseName = itemName(item.row);
  const title = item.name || baseName;
  const socketEffects = deepRuneEffects(item.sockets, primarySigil, catalog.deepRuneUpgrades);
  const target = primarySigil && socketEffects.some((effect) => effect?.modifier)
    ? sigilName(primarySigil.id) : '';
  return (
    <article className="gear-card" data-rarity={item.rarity.toLowerCase()}>
      <header className="gear-card-header">
        <div className="gear-slot"><span className="slot-label">{slotLabel(item.slot)}</span>{item.tier > 0 && <span>Tier {item.tier}</span>}</div>
        <h3>{title}</h3>
        {title !== baseName && <p className="base-name">{baseName}</p>}
        {item.rarity && <p className="rarity">{item.rarity}</p>}
      </header>
      <div className="gear-card-body">
        {item.slot === 'fossil' && <FossilStats xp={item.fossilXp} />}
        {item.rolls.length > 0 && <RollList rolls={item.rolls} lucky={item.lucky} />}
        {item.anvil.length > 0 && <section className="item-details">
          <h4>Anvil gains</h4>
          <RollList rolls={item.anvil} />
        </section>}
        {item.forged && (
          <section className="item-details">
            <h4>Forge bonus {item.forged.level > 0 && `· Level ${item.forged.level}`}</h4>
            <p className="roll-row"><span>{humanize(item.forged.stat)}</span><span className="roll-value">{forgePercent.format(item.forged.amount)}</span></p>
          </section>
        )}
        {item.sockets.length > 0 && (
          <section className="item-details">
            <h4>Sockets{target && ' · ' + target}</h4>
            <ol className="sockets" aria-label="Runes in socket order">
              {item.sockets.map((row, index) => {
                const effect = socketEffects[index];
                return (
                  <li key={index} title={row || undefined}>
                    <span>{row ? itemName(row) : 'Empty'}</span>
                    {effect && <small className="socket-effect">
                      {effect.modifier ? '+1 rank to ' + modifierName(effect.modifier)
                        : effect.unselected ? 'Needs a chosen sigil modifier' : effect.rule}
                    </small>}
                  </li>
                );
              })}
            </ol>
          </section>
        )}
        {item.slot !== 'fossil' && !item.rolls.length && !item.anvil.length && !item.sockets.length && !item.forged &&
          <p className="muted">No saved affix rolls.</p>}
      </div>
    </article>
  );
}
