import { estimateMastery } from '../src/models/oath.js';
import { describe, expect, it } from 'vitest';
import { deflateSync, gzipSync, inflateSync } from 'node:zlib';
import { createBuild } from '../src/models/build.js';
import { fossilProgress } from '../src/models/fossil.js';
import { deepRuneEffects } from '../src/models/runeEffects.js';
import { describeRuptureCards } from '../src/models/ruptureCards.js';
import { readCurrentSave } from '../src/utils/currentSave.js';
import { buildFromHash, buildHash } from '../src/utils/buildLink.js';
import catalog from '../src/data/buildCatalog.generated.json';

function number(value, method = 'writeInt32LE') {
  const buffer = Buffer.alloc(4);
  buffer[method](value);
  return buffer;
}

function string(text, wide = false) {
  const bytes = Buffer.from(text + '\0', wide ? 'utf16le' : 'utf8');
  return Buffer.concat([number(wide ? -bytes.length / 2 : bytes.length), bytes]);
}

function type(name, ...parameters) {
  return Buffer.concat([string(name), number(parameters.length), ...parameters]);
}

const struct = (name, outer) => type('StructProperty', type(name, type('/Script/' + outer)));
const property = (name, kind, body) => Buffer.concat([string(name), kind, number(body.length), Buffer.alloc(1), body]);
const props = (...entries) => Buffer.concat([...entries, string('None')]);
const str = (name, value, wide = false) => property(name, type('StrProperty'), string(value, wide));
const named = (name, value) => property(name, type('NameProperty'), string(value));
const int = (name, value) => property(name, type('IntProperty'), number(value));
const enumeration = (name, nameType, value) =>
  property(name, type('EnumProperty', type(nameType), type('ByteProperty')), string(value));
const collection = (name, entryType, ...entries) => property(
  name, type('ArrayProperty', entryType), Buffer.concat([number(entries.length), ...entries]),
);
const namedMap = (name, valueType, entries) => property(name, type('MapProperty', type('NameProperty'), type(valueType)),
  Buffer.concat([number(0), number(entries.length), ...entries.flatMap(([key, value]) => [string(key), value])]));

const tag = 'EasyRPG.Attributes.Base.Armor';
const additionalDragons = 'EasyRPG.Attributes.Abilities.ElectricDragons.Modifier.AdditionalDragons';
const bonusDamage = 'EasyRPG.Attributes.Abilities.ElectricDragons.Modifier.BonusDamage';
const fossilXp = [
  ['Attributes.Base.MaxHealth', 15],
  ['Attributes.Base.Armor%', 22],
  ['Attributes.Base.Damage%', 30],
  ['Attributes.DamageSystem.Damage.Boss%', 38],
  ['Attributes.Base.DamageReduction%', 5075],
  ['Attributes.DamageSystem.Damage.Lightning%', 46],
  ['Attributes.DamageSystem.Damage.Magery.Damage%', 56],
];
const tagType = struct('GameplayTag', 'GameplayTags');
const attributeType = struct('_DR_Attribute', 'DwarvenRealms');
const attribute = (name, value) => props(
  property('GameplayTag', tagType, props(named('TagName', name))),
  property('Value', type('FloatProperty'), number(value, 'writeFloatLE')),
);

function item(row, ...properties) {
  return props(property('ItemHandle', struct('DataTableRowHandle', 'Engine'), props(named('RowName', row))), ...properties);
}

const ruptureCardsTable = '/Game/DwarvenRealms/UI/Data/DT_RuptureCards.DT_RuptureCards';

function skill(table, row, level) {
  return props(
    property('Handle', struct('DataTableRowHandle', 'Engine'), props(
      property('DataTable', type('ObjectProperty'), string(table)),
      named('RowName', row),
    )),
    int('Level', level),
  );
}

function fixture(saveClass = '/Game/DwarvenRealms/Core/Save/BP_GameSave_Session.BP_GameSave_Session_C') {
  const engine = Buffer.from([5, 0, 8, 0, 4, 0, 0, 0, 0, 0]);
  const itemType = struct('_DR_Item', 'DwarvenRealms');
  const ring = item('Jewelry_Ring_Test',
    str('GeneratedName', 'Twinned Ring'),
    enumeration('Rarity', 'E_DR_Rarity', 'E_DR_Rarity::Flawless'),
    int('ItemTier', 18),
    collection('GeneratedEquipmentAttributes', attributeType, attribute(tag, 25.5), attribute(tag, 10.25)),
    collection('AnvilGains', attributeType, attribute(tag, 4)),
    collection('LuckyLines', tagType, props(named('TagName', tag))),
    collection('Sockets', struct('DRSocket', 'DwarvenRealms'), props(named('RuneId', 'Rune_Iron')), props()),
  );
  const fossil = item('Equipment_Dwarven_Heart',
    collection('HeartXp', struct('DRHeartBarXp', 'DwarvenRealms'), ...fossilXp.map(([bar, xp]) => {
      const amount = Buffer.alloc(8);
      amount.writeDoubleLE(xp);
      return props(
        property('Bar', tagType, props(named('TagName', 'EasyRPG.' + bar))),
        property('Xp', type('DoubleProperty'), amount),
      );
    })),
  );
  return Buffer.concat([
    Buffer.from('GVAS'), number(3), number(522), number(1018), engine,
    string('++UE5+Release-5.8'), number(3), number(0), string(saveClass), Buffer.alloc(1),
    props(property('PlayerData', struct('_DR_SaveData_Player', 'DwarvenRealms'), props(
      str('playerName', 'Förja ⛏', true), int('Level', 99),
      collection('Attributes', attributeType,
        attribute('EasyRPG.Attributes.Characteristics.Luck', 538),
        attribute('EasyRPG.Attributes.Characteristics.Stamina', 4),
        attribute('EasyRPG.Attributes.Characteristics.Strength', 0),
      ),
      property('SpearSkill', type('Int64Property'), Buffer.concat([number(8605552), number(0)])),
      property('MagerySkill', type('Int64Property'), Buffer.concat([number(123), number(0)])),
      property('CustomizationData', struct('_DR_CharacterCustomizationSettings', 'DwarvenRealms'),
        props(enumeration('Race', 'E_DR_CharacterRace', 'E_DR_CharacterRace::Dwarf'))),
      collection('InventoryItems', itemType, item('Private_Inventory_Item')),
      collection('EquipmentItems', itemType, ...Array.from({ length: 6 }, () => item('None')),
        ring, ring, item('None'), item('None'), fossil),
      collection('HotbarItems', itemType, item('Weapon_Spear_Stance_Base_End_Game_1')),
      collection('CharacterSkills', struct('_DR_Skill', 'DwarvenRealms'),
        skill(ruptureCardsTable, 'L-WILD', 1), skill(ruptureCardsTable, 'R-PREY', 2),
        skill(ruptureCardsTable, 'C-LORD', 4), skill(ruptureCardsTable, 'L-ECHO', 0),
        skill('/Game/OtherTable', 'L-TIDE', 1)),
    )), named('RuptureWildCardPick', 'R-PREY'),
    property('RolledCards', type('ArrayProperty', type('NameProperty')),
      Buffer.concat([number(1), string('R-THORNS')])),
    property('StanceOaths',
      type('MapProperty', type('EnumProperty', type('E_DR_Stance')), struct('DRStanceOathRecord', 'DwarvenRealms')),
      Buffer.concat([
        number(0), number(2),
        string('E_DR_Stance::Magic'), props(
          named('Subclass', 'magery-starcaller'),
          namedMap('Choices', 'NameProperty', [['qspell', string('ChainLightning')]]),
        ),
        string('E_DR_Stance::Spear'), props(
          named('Subclass', 'spear-phalanx'),
          namedMap('Choices', 'NameProperty', [
            ['Q', string('Spear_Strike')], ['qspell', string('ElectricDragons')], ['qmod', string(additionalDragons)],
            ['rspell', string('BurningShield')], ['rmod', string('Refunded_Modifier')],
          ]),
          namedMap('Ranks', 'IntProperty', [
            ['Might', number(2)], ['qspell', number(1)], ['qmod', number(3)], ['rspell', number(1)], ['rmod', number(0)],
          ]),
        ),
      ]))),
  ]);
}

describe('current character build sharing', () => {
  it('omits catalog item names while preserving custom names and sigil tree allocations', async () => {
    const build = createBuild(readCurrentSave(fixture()));
    expect(build.oathPath[0]).toHaveLength(22);
    expect(build.oathPath[0][0]).toBe(2);
    expect(build.oathPath[0][10]).toBe(3);
    expect(build.oathPath[1]).toBe('Spear_Strike');
    expect((await buildFromHash(await buildHash(build))).oathPath).toEqual(build.oathPath);
    const weapon = build.gear[0];
    weapon.name = catalog.items[weapon.row];
    expect(weapon.name).toBeTruthy();
    build.sigilTrees = [['ElectricDragons', '1234', [['Shape', 'GreatWyrm']], ['Shape', 'Shape.leaf']]];

    const decoded = await buildFromHash(await buildHash(build));
    expect(decoded).toEqual({
      ...build,
      gear: [{ ...weapon, name: '' }, ...build.gear.slice(1)],
    });
  });

  it('keeps equipped slots, duplicate rolls, anvil gains, and socket order in the URL', async () => {
    const build = createBuild(readCurrentSave(fixture()));
    expect(build.name).toBe('Förja ⛏');
    expect(build.level).toBe(99);
    expect(build).toMatchObject({ race: 'Dwarf', weapon: 'Spear', oath: 'spear-phalanx', oathXp: 8605552 });
    expect(build.sigils).toEqual({
      primary: { id: 'ElectricDragons', modifier: additionalDragons, rank: 3 },
      secondary: { id: 'BurningShield' },
    });
    expect(build.gear.map(({ slot }) => slot)).toEqual(['weapon', 'ring-1', 'ring-2', 'fossil']);
    expect(build.gear[1]).toMatchObject({
      name: 'Twinned Ring',
      rarity: 'Flawless',
      tier: 18,
      rolls: [['Attributes.Base.Armor', 25.5], ['Attributes.Base.Armor', 10.25]],
      anvil: [['Attributes.Base.Armor', 4]],
      lucky: ['Attributes.Base.Armor'],
      sockets: ['Rune_Iron', ''],
    });
    const hash = await buildHash(build);
    expect(hash).toMatch(/^#build=3\.[A-Za-z0-9_-]+$/);
    const [name, , race, weapon, oath, gear, sigils, cards, wildCard] = JSON.parse(
      inflateSync(Buffer.from(hash.slice('#build=3.'.length), 'base64url')).toString('utf8'),
    );
    expect(name).toBe(build.name);
    expect([race, weapon, oath, gear[0][1], gear[1][3], gear[1][8][0],
      sigils[0][0], sigils[0][1], cards[0][0], wildCard]).toEqual(Array(10).fill(expect.any(Number)));
    expect(gear[1][1]).toBe('Jewelry_Ring_Test');
    const decoded = await buildFromHash(hash);
    expect(decoded).toEqual(build);
    expect(JSON.stringify(decoded)).not.toContain('Private_Inventory_Item');
  });

  it('shares fossil XP and calculates the displayed bonuses and progress', async () => {
    const build = createBuild(readCurrentSave(fixture()));
    const decoded = await buildFromHash(await buildHash(build));
    const fossil = decoded.gear.find(({ slot }) => slot === 'fossil');
    expect(fossil.fossilXp).toEqual(fossilXp);
    const { totalLevel, bars } = fossilProgress(fossil.fossilXp);
    expect(totalLevel).toBe(145);
    expect(bars.map(({ name, level, percent }) => [name, level, Number(percent.toFixed(1))])).toEqual([
      ['Damage', 7, 7], ['Armor', 6, 6], ['Max Health', 5, 5],
      ['Boss Damage', 8, 8], ['Lightning', 9, 9], ['Magery', 10, 10], ['Stoneskin', 100, 19.7],
    ]);
    expect(bars.at(-1)).toMatchObject({ xpIntoLevel: 25, xpForNextLevel: 101 });
    expect(fossilProgress([['Attributes.Base.Damage%', 6]]).bars[0]).toMatchObject({ level: 3, xpIntoLevel: 0 });
    expect(fossilProgress([])).toEqual({ totalLevel: 0, bars: [] });
  });

  it('shares invested attribute points, preserving the distinction between zero and older links', async () => {
    const build = createBuild(readCurrentSave(fixture()));
    expect(build.investedAttributes).toEqual([
      ['Attributes.Characteristics.Luck', 538],
      ['Attributes.Characteristics.Stamina', 4],
    ]);
    const hash = await buildHash(build);
    const compact = JSON.parse(inflateSync(Buffer.from(hash.slice('#build=3.'.length), 'base64url')).toString('utf8'));
    expect(compact.splice(9)[0]).toEqual([[expect.any(Number), 538], [expect.any(Number), 4]]);
    await expect(buildFromHash(hash)).resolves.toEqual(build);

    const earlierLink = '#build=3.' + deflateSync(JSON.stringify(compact)).toString('base64url');
    expect(await buildFromHash(earlierLink)).not.toHaveProperty('investedAttributes');
    const noInvestment = { ...build, investedAttributes: [] };
    await expect(buildFromHash(await buildHash(noInvestment))).resolves.toEqual(noInvestment);
  });

  it('shares learned Rupture Cards and applies Wild Card only to its held Rare', async () => {
    const build = createBuild(readCurrentSave(fixture()));
    const decoded = await buildFromHash(await buildHash(build));
    expect(decoded.cards).toEqual([['L-WILD', 1], ['R-PREY', 2], ['C-LORD', 4]]);
    expect(decoded.wildCard).toBe('R-PREY');
    expect(describeRuptureCards(decoded.cards, decoded.wildCard, catalog.cards)).toEqual([
      expect.objectContaining({ name: 'Wild Card', rarity: 'Lord', copies: 1 }),
      expect.objectContaining({ name: 'Marked Prey', copies: 2, effectiveCopies: 4, wildTarget: true, complete: true }),
      expect.objectContaining({ name: 'Lordslayer', rarity: 'Common', copies: 4, wildTarget: false, complete: true }),
    ]);
    const [rareWithoutWild] = describeRuptureCards([['R-PREY', 2]], 'R-PREY', catalog.cards);
    expect(rareWithoutWild).toMatchObject({ effectiveCopies: 2, wildTarget: false, complete: false });
  });

  it('resolves marked and chosen Deep Rune upgrades without rearranging the sockets', () => {
    const primary = { id: 'ElectricDragons', modifier: additionalDragons };
    const slots = ['Rune_Delve', 'Rune_Anvil', 'Rune_Hearth'];
    expect(deepRuneEffects(slots, primary, catalog.deepRuneUpgrades)).toEqual([
      { modifier: additionalDragons }, { modifier: bonusDamage }, { modifier: additionalDragons },
    ]);
    expect(deepRuneEffects(slots, { id: 'ElectricDragons' }, catalog.deepRuneUpgrades)[2]).toEqual({ unselected: true });
    expect(deepRuneEffects(slots, undefined, catalog.deepRuneUpgrades)[0]).toHaveProperty('rule');
    expect(deepRuneEffects(['Rune_Delve', '', 'Rune_Hearth'], primary, catalog.deepRuneUpgrades)).toEqual([null, null, null]);
  });

  it('still reads earlier build links without sigil data', async () => {
    const build = createBuild(readCurrentSave(fixture()));
    delete build.investedAttributes;
    delete build.sigils;
    delete build.cards;
    delete build.wildCard;
    delete build.gear.find(({ slot }) => slot === 'fossil').fossilXp;
    const oldLink = '#build=' + gzipSync(JSON.stringify(build)).toString('base64url');
    const decoded = await buildFromHash(oldLink);
    expect(decoded).toEqual(build);
    const shorter = await buildHash(decoded);
    expect(shorter.length).toBeLessThan(oldLink.length);
    await expect(buildFromHash(shorter)).resolves.toEqual(build);
  });

  it('opens the previous compact format and copies it with catalog IDs', async () => {
    const compact = [
      'Förja ⛏', 99, 'Dwarf', 'Spear', 'spear-phalanx',
      [[7, 'Jewelry_Ring_Test', 'Twinned Ring', 'Flawless', 18, [[0, 25], ['2:Armor', 10]],
        [[0, 4]], [0], ['Rune_Iron', '']]],
      [['ElectricDragons', additionalDragons, 3]], [['L-WILD', 1], ['R-PREY', 2]], 'R-PREY',
    ];
    const oldLink = '#build=2.' + deflateSync(JSON.stringify(compact)).toString('base64url');
    const build = await buildFromHash(oldLink);
    expect(build.gear[0]).toMatchObject({
      slot: 'ring-1', rolls: [['Attributes.Base.Armor', 25], ['Attributes.Base.Armor', 10]], sockets: ['Rune_Iron', ''],
    });
    expect(build.sigils.primary).toEqual({ id: 'ElectricDragons', modifier: additionalDragons, rank: 3 });
    const link = await buildHash(build);
    expect(link).toMatch(/^#build=3\./);
    await expect(buildFromHash(link)).resolves.toEqual(build);
  });

  it('round-trips exact rolls and unmapped item identifiers in compact links', async () => {
    const build = createBuild(readCurrentSave(fixture()));
    const item = build.gear[0];
    item.slot = 'unmapped-slot';
    item.rolls = [
      ['Attributes.DamageSystem.Damage.Example%', Math.fround(0.3712345678)],
      ['Attributes.Abilities.Example.DamageMultiplier', Math.fround(-0.438211)],
      ['3:unknown', 1 / 7],
      ['!unknown', -0],
    ];
    item.forged = { stat: 'New Stat', level: 4, amount: Math.fround(0.009) };
    await expect(buildFromHash(await buildHash(build))).resolves.toEqual(build);
  });

  it('rejects truncated saves, other save classes, and invalid build links', async () => {
    expect(() => readCurrentSave(fixture().subarray(0, -10))).toThrow();
    expect(() => readCurrentSave(fixture('/Game/DwarvenRealms/WorldSave'))).toThrow(/character save/);
    await expect(buildFromHash('#build=garbage')).rejects.toThrow();
    await expect(buildFromHash('#build=' + 'x'.repeat(20001))).rejects.toThrow();
    const badCatalogId = deflateSync(JSON.stringify(['Test', 1, 999999, null, null, []])).toString('base64url');
    await expect(buildFromHash('#build=3.' + badCatalogId)).rejects.toThrow(/unknown build catalog ID/i);
    await expect(buildHash({ v: 2 })).rejects.toThrow(/unsupported version/);
  });
});

it('estimates oath levels and rolls over at the next threshold', () => {
  expect(estimateMastery(8605552)).toEqual({ level: 4449, progress: 1089, next: 3025 });
  expect(estimateMastery(8607488)).toMatchObject({ level: 4450, progress: 0 });
  expect(estimateMastery(1045224)).toMatchObject({ level: 921, next: 1261 });
  expect(estimateMastery(0)).toBeNull();
});
