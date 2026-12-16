import { expect, it } from 'vitest';
import { describeTree } from '../src/models/passiveTree.js';
import { buildFromHash, buildHash } from '../src/utils/buildLink.js';

it('preserves selected branches and endless ranks through a build link', async () => {
  const skillTree = [['Outer_Orbit', 256], ['DropDown_5_6', 1], ['Large', 1]];
  const build = { v: 1, level: 691, name: 'Test', gear: [], skillTree };
  const restored = await buildFromHash(await buildHash(build));
  expect(restored.skillTree).toEqual(skillTree);
  const { missing, groups } = describeTree(restored.skillTree);
  expect(missing).toBe(0);
  expect(groups[1].count).toBe(2);
  expect([...groups[1].totals.values()]).toContainEqual(expect.objectContaining({ label: 'Luck', value: 2 }));
  expect([...groups[0].totals.values()]).toContainEqual(expect.objectContaining({ label: 'Orbit Damage', value: 64 }));
  await expect(buildHash({ ...build, skillTree: [['Large', -1]] })).rejects.toThrow();
});
