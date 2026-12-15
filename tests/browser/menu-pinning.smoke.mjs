import {openPanel as open} from './navigation-fixture.mjs';
import {installPortalFixture, selectPortal, setupPortalMap} from './portal-fixture.mjs';
import {test, expect} from './smoke-fixtures.mjs';

const secondary = page => page.locator('.iitc-iris-sheet-tabbar-secondary');
const settings = page => page.getByRole('complementary', {name: 'Customize tools'});
const more = page => secondary(page).getByRole('button', {name: 'More tools', exact: true});
const preferences = async page => (await page.evaluate(() => JSON.parse(localStorage.getItem('iitc-iris:menu-preferences:v2'))))?.pinnedTools;

test('Customize pins Map and Agent tools, persists placement and keeps drawings and layers', {tag: '@smoke'}, async ({page}) => {
  await page.setViewportSize({width: 320, height: 780});
  await page.addInitScript(() => {
    if (sessionStorage.getItem('menu-pinning-seeded')) return;
    sessionStorage.setItem('menu-pinning-seeded', 'true');
    localStorage.setItem('plugin-draw-tools-layer', JSON.stringify([
      {type: 'marker', latLng: {lat: 52, lng: 4}, color: '#ff0000', label: 'Saved marker'},
      {type: 'polyline', latLngs: [{lat: 52, lng: 4}, {lat: 52.01, lng: 4.01}], color: '#ff0000'},
    ]));
    localStorage.setItem('iitc-iris:layer-settings', JSON.stringify({drawnLinks: true, drawnMarkers: true, labels: true}));
  });
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => window.__iitcIrisLayers?.drawnItems.length)).toBe(2);
  const getDrawingsAndLayers = () => page.evaluate(() => ({
    drawings: localStorage.getItem('plugin-draw-tools-layer'), layers: localStorage.getItem('iitc-iris:layer-settings'),
  }));
  const original = await getDrawingsAndLayers();
  await open(page, 'System', 'Customize');
  const panel = settings(page);
  await expect(panel.getByRole('button', {name: 'Restore defaults'})).toBeDisabled();
  await expect(panel.getByRole('group', {name: 'Pin default shortcuts'}).getByRole('group', {name: 'Map', exact: true}).getByRole('checkbox', {name: 'Missions', exact: true})).toBeChecked();
  await expect(panel.getByRole('checkbox', {name: 'Regional scores', exact: true})).toBeChecked();
  const pinCounts = panel.getByRole('group', {name: 'Pin optional shortcuts'}).getByRole('group', {name: 'Map', exact: true}).getByRole('checkbox', {name: 'Portal counts', exact: true});
  await expect(pinCounts).not.toBeChecked();
  await expect(panel.getByRole('group', {name: 'Pin optional shortcuts'}).getByRole('group', {name: 'Map', exact: true}).getByRole('checkbox', {name: 'Drawn markers', exact: true})).toHaveCount(0);

  await pinCounts.check();
  await panel.getByRole('checkbox', {name: 'Passcode', exact: true}).uncheck();
  await expect.poll(() => preferences(page)).toEqual(expect.arrayContaining(['missions', 'scores', 'inventory', 'portalCounts']));
  expect(await preferences(page)).not.toContain('passcode');
  expect(await getDrawingsAndLayers()).toEqual(original);
  await expect.poll(() => page.evaluate(() => window.__iitcIrisLayers.drawnItems
    .filter(layer => window.__iitcIrisMap.hasLayer(layer)).length)).toBe(2);

  await page.reload();
  await expect(pinCounts).toBeChecked();
  await expect(panel.getByRole('checkbox', {name: 'Passcode', exact: true})).not.toBeChecked();
  await open(page, 'Map', 'Layers');
  await expect(secondary(page).getByRole('button', {name: 'Counts', exact: true})).toBeVisible();
  await more(page).click();
  const mapTools = page.getByRole('group', {name: 'More Map tools'});
  await expect(mapTools.getByRole('button', {name: 'Counts', exact: true})).toHaveCount(0);
  await expect(mapTools.getByRole('button', {name: 'Markers', exact: true})).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(secondary(page).getByRole('button', {name: 'Markers', exact: true})).toBeVisible();
  await open(page, 'Map', 'Markers');
  await expect(page.getByText('Saved marker', {exact: true})).toBeVisible();

  await open(page, 'Agent', 'Profile');
  await expect(secondary(page).getByRole('button', {name: 'Passcode', exact: true})).toHaveCount(0);
  await more(page).click();
  const agentTools = page.getByRole('group', {name: 'More Agent tools'});
  await expect(agentTools.getByRole('button', {name: 'Back to Agent menu'})).toBeFocused();
  await agentTools.getByRole('button', {name: 'Passcode', exact: true}).click();
  await expect(page.getByLabel('Passcode', {exact: true})).toBeVisible();
  await expect(more(page)).toHaveClass(/is-active/);

  await open(page, 'System', 'Customize');
  await panel.getByRole('button', {name: 'Restore defaults'}).click();
  await expect(pinCounts).not.toBeChecked();
  await expect(panel.getByRole('checkbox', {name: 'Passcode', exact: true})).toBeChecked();
  await expect.poll(() => preferences(page)).toEqual(expect.arrayContaining(['missions', 'scores', 'inventory', 'passcode']));
  expect(await preferences(page)).not.toContain('portalCounts');
  expect(await getDrawingsAndLayers()).toEqual(original);
  await open(page, 'Agent', 'Profile');
  await expect(more(page)).toHaveCount(0);
});

test('optional tools disappear from both menu locations and retain their pins', {tag: '@smoke'}, async ({page}) => {
  await page.goto('/');
  await open(page, 'System', 'Customize');
  const optional = settings(page).getByRole('group', {name: 'Optional tools', exact: true});
  const enabled = optional.getByRole('group', {name: 'Enable tools'});
  const pins = optional.getByRole('group', {name: 'Pin optional shortcuts'}).getByRole('group', {name: 'Map', exact: true});
  const counts = secondary(page).getByRole('button', {name: 'Counts', exact: true});
  const viewportScores = enabled.getByRole('checkbox', {name: 'Viewport scores', exact: true});
  await expect(enabled.getByRole('checkbox')).toHaveCount(5);
  await expect(settings(page).getByRole('group', {name: 'Default tools'}).getByRole('checkbox', {name: 'Passcode'})).toBeChecked();
  await pins.getByRole('checkbox', {name: 'Portal counts', exact: true}).check();
  await enabled.getByRole('checkbox', {name: 'Portal counts', exact: true}).uncheck();
  await viewportScores.uncheck();

  await open(page, 'Map', 'Layers');
  await expect(counts).toHaveCount(0);
  await more(page).click();
  const overflow = page.getByRole('group', {name: 'More Map tools'});
  await expect(overflow.getByRole('button', {name: 'List', exact: true})).toBeVisible();
  await expect(overflow.getByRole('button', {name: 'Counts', exact: true})).toHaveCount(0);
  await expect(overflow.getByRole('button', {name: 'Viewport scores', exact: true})).toHaveCount(0);
  await page.keyboard.press('Escape');

  await open(page, 'System', 'Customize');
  await page.reload();
  await expect(viewportScores).not.toBeChecked();
  await expect(pins.getByRole('checkbox', {name: 'Portal counts', exact: true})).toBeChecked();
  await enabled.getByRole('checkbox', {name: 'Portal counts', exact: true}).check();
  await open(page, 'Map', 'Layers');
  await expect(counts).toBeVisible();
});

test('enabled drawing tools remain in the Map menu with legacy menu preferences', async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('iitc-iris:active-sheet', 'drawMarkers');
    localStorage.setItem('iitc-iris:hidden-panels', JSON.stringify(['drawMarkers', 'layers', 'panelSettings', 'unknown']));
  });
  await page.goto('/');
  await expect(page.locator('.iitc-iris-shell')).toHaveClass(/iitc-iris-sheet-drawMarkers(?:\s|$)/);
  await expect(secondary(page).getByRole('button', {name: 'Markers', exact: true})).toHaveAttribute('aria-pressed', 'true');
  await expect(secondary(page).getByRole('button', {name: 'Links', exact: true})).toBeVisible();
  await expect(secondary(page).getByRole('button', {name: 'Layers', exact: true})).toBeVisible();
  await more(page).click();
  await expect(page.getByRole('group', {name: 'More Map tools'})
    .getByRole('button', {name: /^(Links|Markers)$/})).toHaveCount(0);
  await open(page, 'System', 'Customize');
  await expect(settings(page).getByRole('checkbox', {name: 'Markers', exact: true})).toHaveCount(0);
  await expect(settings(page).getByRole('checkbox', {name: 'Links', exact: true})).toHaveCount(0);
  await expect(settings(page).getByRole('checkbox', {name: 'Drawn markers', exact: true})).toBeChecked();
  await expect(settings(page).getByRole('checkbox', {name: 'Drawn links', exact: true})).toBeChecked();
  expect(await preferences(page)).toBeUndefined();
});

test('every secondary menu can move shortcuts to More tools while Customize stays accessible', {tag: '@smoke'}, async ({page, context}) => {
  await page.setViewportSize({width: 320, height: 780});
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({latitude: 52.01, longitude: 4.02, accuracy: 5});
  await installPortalFixture({page, context});
  await setupPortalMap(page);
  await selectPortal(page, 'alpha');
  await open(page, 'System', 'Customize');
  for (const [menu, label] of [['Selected', 'Details'], ['Map', 'Layers'], ['Map', 'Locate'],
    ['Agent', 'Inventory'], ['COMM', 'Faction'], ['System', 'About']]) {
    await settings(page).getByRole('group', {name: `Pin ${menu} tools`})
      .getByRole('checkbox', {name: label, exact: true}).uncheck();
  }
  await expect(settings(page).getByRole('checkbox', {name: 'Customize', exact: true})).toHaveCount(0);
  await expect(secondary(page).getByRole('button').last()).toHaveText('More tools');
  await expect(secondary(page).getByRole('button', {name: 'Customize', exact: true})).toBeInViewport({ratio: 1});
  const menuTools = menu => page.getByRole('group', {name: `More ${menu} tools`, exact: true});
  await open(page, 'System', 'About');
  await expect(page.locator('.iitc-iris-shell')).toHaveClass(/iitc-iris-sheet-about(?:\s|$)/);
  await open(page, 'Agent', 'Inventory');
  await expect(page.locator('.iitc-iris-shell')).toHaveClass(/iitc-iris-sheet-inventory(?:\s|$)/);
  await open(page, 'COMM', 'Faction');
  await expect(page.getByRole('tab', {name: 'Faction', exact: true})).toHaveAttribute('aria-selected', 'true');
  await open(page, 'Portal');
  await more(page).click();
  await expect(menuTools('Portal').getByRole('button', {name: 'Details', exact: true})).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await open(page, 'Map', 'Layers');
  await expect(page.locator('.iitc-iris-shell')).toHaveClass(/iitc-iris-sheet-layers(?:\s|$)/);
  await expect(more(page)).toBeInViewport({ratio: 1});
  await expect(secondary(page).getByRole('button').last()).toHaveText('More tools');
  await open(page, 'Map', 'Locate');
  await expect(page.getByRole('status').filter({hasText: 'Location: located'})).toBeVisible();
});

test('unpinned Missions still opens view and portal requests through their own menus', async ({page, context}) => {
  await installPortalFixture({page, context});
  await setupPortalMap(page);
  await page.evaluate(() => {
    Object.assign(window.__irisRpcHandlers, {
      getTopMissionsInBounds: () => Response.json({result: []}),
      getTopMissionsForPortal: () => Response.json({result: []}),
    });
  });
  await selectPortal(page, 'alpha');
  await open(page, 'System', 'Customize');
  for (const menu of ['Map', 'Selected']) {
    await settings(page).getByRole('group', {name: `Pin ${menu} tools`})
      .getByRole('checkbox', {name: 'Missions', exact: true}).uncheck();
  }

  const view = await open(page, 'Map', 'Missions');
  await expect(view.getByRole('button', {name: 'View', exact: true})).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.evaluate(() => window.__irisRpcCalls)).toContain('getTopMissionsInBounds');
  await expect(secondary(page).getByRole('button', {name: 'Missions', exact: true})).toHaveCount(0);

  const portal = await open(page, 'Portal', 'Missions');
  await expect(portal.getByRole('button', {name: 'Portal', exact: true})).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.evaluate(() => window.__irisRpcCalls)).toContain('getTopMissionsForPortal');
});
