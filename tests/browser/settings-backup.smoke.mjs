import {openPanel} from './navigation-fixture.mjs';
import {test, expect} from './smoke-fixtures.mjs';

test('pin presets apply and a copied settings backup restores pins, layers and appearance after reload', {tag: '@smoke'}, async ({page}) => {
  await page.goto('/');
  const panel = await openPanel(page, 'System', 'Customize');
  const compact = panel.getByRole('button', {name: 'Compact', exact: true});
  const planning = panel.getByRole('button', {name: 'Planning', exact: true});
  const viewportScores = panel.getByRole('group', {name: 'Enable tools'}).getByRole('checkbox', {name: 'Viewport scores', exact: true});
  const sheetMenu = page.locator('.iitc-iris-sheet-tabbar-secondary');
  await viewportScores.uncheck();
  await compact.click();
  await expect(compact).toHaveAttribute('aria-pressed', 'true');
  await expect(sheetMenu.getByRole('button')).toHaveText(['Customize', 'More tools']);
  await planning.click();
  await expect(planning).toHaveAttribute('aria-pressed', 'true');
  await expect(viewportScores).not.toBeChecked();
  await expect(sheetMenu.getByRole('button', {name: 'More tools', exact: true})).toHaveCount(0);
  await panel.getByRole('group', {name: 'Pin default shortcuts'}).getByRole('group', {name: 'Map', exact: true}).getByRole('checkbox', {name: 'Layers', exact: true}).uncheck();
  await expect(planning).toHaveAttribute('aria-pressed', 'false');
  await expect(panel).toContainText('Custom pin selection');

  await panel.getByText('Settings backup', {exact: true}).click();
  const backup = panel.getByRole('textbox', {name: 'Backup JSON'});
  await panel.getByRole('button', {name: 'Copy backup', exact: true}).click();
  const saved = JSON.parse(await backup.inputValue());
  expect(saved.pinnedTools).toContain('locate');
  expect(saved.pinnedTools).not.toContain('layers');
  expect(saved.optionalTools.scoreboard).toBe(false);
  expect(saved.appearance.panelPosition).toBe('center');
  await backup.fill('not JSON');
  await panel.getByRole('button', {name: 'Restore settings', exact: true}).click();
  await expect(panel.getByRole('status')).toContainText('supported IRIS settings backup');
  await expect(planning).toHaveAttribute('aria-pressed', 'false');

  await viewportScores.check();
  await backup.fill(JSON.stringify({...saved, pinnedTools: [], layers: {...saved.layers, fields: false},
    appearance: {...saved.appearance, theme: 'light', textSize: 'larger', panelPosition: 'left'}, unrelated: true}));
  await panel.getByRole('button', {name: 'Restore settings', exact: true}).click();
  await expect(panel.getByRole('status')).toContainText('Skipped 1 entry.');
  await expect(compact).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-iitc-iris-theme', 'light');
  await expect(page.locator('html')).toHaveAttribute('data-iitc-iris-text-size', 'larger');
  await expect(page.locator('.iitc-iris-shell')).toHaveAttribute('data-panel-position', 'left');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('iitc-iris:layer-settings')).fields)).toBe(false);

  await page.reload();
  await expect(compact).toHaveAttribute('aria-pressed', 'true');
  await expect(viewportScores).not.toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-iitc-iris-theme', 'light');
  await openPanel(page, 'Map', 'Layers');
  await expect(page.getByRole('checkbox', {name: 'Fields', exact: true})).not.toBeChecked();
});
