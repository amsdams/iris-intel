import {test, expect, setFixtureSource} from './smoke-fixtures.mjs';
import {installPortalFixture, setupPortalMap, selectPortal} from './portal-fixture.mjs';
import {openPanel} from './navigation-fixture.mjs';

test.use({locale: 'en-US', timezoneId: 'UTC'});
test.beforeEach(installPortalFixture);

test('Portal Details edits and deletes individual local drawings', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('plugin-draw-tools-layer', JSON.stringify([
    {type: 'marker', latLng: {lat: 52, lng: 4}, label: 'At Alpha', color: '#ff0000'},
    {type: 'polyline', latLngs: [{lat: 52, lng: 4}, {lat: 52.001, lng: 4.001}], color: '#aa00cc'},
    {type: 'marker', latLng: {lat: 52.001, lng: 4.001}, label: 'Elsewhere', color: '#ff0000'},
  ])));
  await setupPortalMap(page);
  await selectPortal(page, 'alpha');
  await page.locator('.iitc-iris-sheet-tabbar-primary').getByRole('button', {name: 'Portal', exact: true}).click();
  const panel = page.getByRole('complementary', {name: 'Selected portal details'});
  const drawings = panel.locator('details').filter({has: page.locator('summary').filter({hasText: /^Draw Tools$/})});
  await drawings.locator('summary').click();
  await expect(drawings.getByRole('rowheader', {name: 'Marker At Alpha', exact: true})).toBeVisible();
  await expect(drawings.getByRole('table', {name: 'Drawings at this portal'})).toBeVisible();
  await drawings.getByRole('button', {name: 'Edit label'}).click();
  await drawings.getByRole('textbox', {name: 'Marker label'}).fill('Rally point');
  await drawings.getByRole('button', {name: 'Save', exact: true}).click();
  const renamedMarker = drawings.getByRole('rowheader', {name: 'Marker Rally point', exact: true});
  await expect(renamedMarker).toBeVisible();
  await drawings.getByRole('button', {name: 'Edit color'}).click();
  await drawings.getByLabel('Link color').fill('#112233');
  await drawings.getByRole('button', {name: 'Save', exact: true}).click();
  const storedDrawings = () => page.evaluate(() => JSON.parse(localStorage.getItem('plugin-draw-tools-layer')));
  await expect.poll(storedDrawings).toMatchObject([{label: 'Rally point'}, {color: '#112233'}, {label: 'Elsewhere'}]);
  await drawings.getByRole('button', {name: 'Delete drawn marker'}).click();
  await expect(renamedMarker).toHaveCount(0);
  await drawings.getByRole('button', {name: 'Delete drawn link'}).click();
  await expect(drawings).toContainText('No drawings touch this portal.');
  await expect.poll(storedDrawings).toMatchObject([{label: 'Elsewhere'}]);
});

test('disabled drawing tools stay out of Portal Details and reappear with their saved items @smoke', async ({page}) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('plugin-draw-tools-layer')) return;
    localStorage.setItem('plugin-draw-tools-layer', JSON.stringify([
      {type: 'marker', latLng: {lat: 52, lng: 4}, label: 'Saved marker', color: '#ff0000'},
      {type: 'polyline', latLngs: [{lat: 52, lng: 4}, {lat: 52.001, lng: 4.001}], color: '#aa00cc'},
    ]));
  });
  await setupPortalMap(page);
  const drawnLayers = () => page.evaluate(() => window.__iitcIrisLayers.drawnItems.length);
  const detailOverlays = page.locator('summary').filter({hasText: /^Detail overlays$/});
  const drawingOverlays = page.getByRole('group', {name: 'Detail overlay layers'});
  const drawnLinks = drawingOverlays.getByRole('checkbox', {name: 'Drawn links', exact: true});
  await openPanel(page, 'Map', 'Layers');
  await detailOverlays.click();
  await expect(drawnLinks).toBeVisible();
  await expect(drawnLinks).toBeChecked();
  await drawnLinks.uncheck();
  await expect.poll(drawnLayers).toBe(1);
  await openPanel(page, 'System', 'Customize');
  const enabled = page.getByRole('group', {name: 'Optional tools'}).getByRole('group', {name: 'Enable tools'});
  const mapPins = page.getByRole('group', {name: 'Pin default shortcuts'}).getByRole('group', {name: 'Map', exact: true});
  await expect(mapPins.getByRole('checkbox', {name: /^Drawn (links|markers)$/})).toHaveCount(0);
  await expect(enabled.getByRole('checkbox')).toHaveCount(5);
  await expect(enabled.getByRole('checkbox', {name: 'Drawn links'})).toBeChecked();
  await enabled.getByRole('checkbox', {name: 'Drawn links'}).uncheck();
  await expect.poll(drawnLayers).toBe(1);
  await openPanel(page, 'Map', 'Layers');
  await detailOverlays.click();
  await expect(drawnLinks).toHaveCount(0);
  await expect(drawingOverlays.getByRole('checkbox', {name: 'Drawn markers', exact: true})).toBeChecked();
  await expect(page.getByRole('checkbox', {name: 'Links', exact: true})).toBeChecked();
  await expect(page.getByRole('checkbox', {name: 'Portals', exact: true})).toBeChecked();
  const mapTools = page.locator('.iitc-iris-sheet-tabbar-secondary');
  await expect(mapTools.getByRole('button', {name: 'Links', exact: true})).toHaveCount(0);
  await expect(mapTools.getByRole('button', {name: 'Markers', exact: true})).toBeVisible();
  await selectPortal(page, 'alpha');
  const portalTab = page.locator('.iitc-iris-sheet-tabbar-primary').getByRole('button', {name: 'Portal', exact: true});
  await portalTab.click();
  const drawings = page.getByRole('complementary', {name: 'Selected portal details'})
    .locator('details').filter({has: page.locator('summary').filter({hasText: /^Draw Tools$/})});
  await drawings.locator('summary').click();
  await expect(drawings.getByRole('rowheader', {name: /Saved marker/})).toBeVisible();
  await expect(drawings.getByRole('button', {name: 'Edit color'})).toHaveCount(0);
  await expect(drawings.getByRole('button', {name: 'Start drawn link here'})).toHaveCount(0);

  await openPanel(page, 'System', 'Customize');
  await page.reload();
  await expect(enabled.getByRole('checkbox', {name: 'Drawn links'})).not.toBeChecked();
  await enabled.getByRole('checkbox', {name: 'Drawn links'}).check();
  await expect(enabled.getByRole('checkbox', {name: 'Drawn links'})).toBeChecked();
  await expect.poll(drawnLayers).toBe(1);
  await openPanel(page, 'Map', 'Layers');
  await detailOverlays.click();
  await expect(drawnLinks).not.toBeChecked();
  await expect(mapTools.getByRole('button', {name: 'Links', exact: true})).toBeVisible();
  await setFixtureSource(page, {id: 'portal', label: 'portal features', url: '/portal-feature-map.json'});
  await selectPortal(page, 'alpha');
  await portalTab.click();
  await drawings.locator('summary').click();
  await expect(drawings.getByRole('button', {name: 'Edit color'})).toBeVisible();
  await openPanel(page, 'Map', 'Layers');
  await detailOverlays.click();
  await drawnLinks.check();
  await expect.poll(drawnLayers).toBe(2);
});

for (const theme of ['light', 'dark']) for (const width of [320, 1200]) {
  test(`portal statistics and access/link ranges (${theme}, ${width}px)`, async ({page}) => {
    await page.setViewportSize({width, height: 780});
    await setupPortalMap(page, theme);
    await selectPortal(page, 'alpha');
    const primary = page.locator('.iitc-iris-sheet-tabbar-primary');
    await primary.getByRole('button', {name: 'Portal', exact: true}).click();
    const portal = page.getByRole('complementary', {name: 'Selected portal details'});
    await portal.locator('summary').filter({hasText: /^Advanced statistics$/}).click();
    await expect(portal).toContainText('320 m');
    const glance = portal.locator('dl[aria-label="Portal statistics at a glance"]');
    await expect(glance.locator('dt:text-is("Energy") + dd')).toHaveText('4,000 / 8,000 XM');
    await expect(glance.locator('dt:text-is("Hack cooldown") + dd')).toHaveText('1m 30s');
    const advanced = portal.locator('dl[aria-label="Advanced portal statistics"]');
    await expect(advanced.locator('dt:text-is("Destroy resonators") + dd')).toHaveText('600 AP');
    await expect(advanced.locator('dt', {hasText: /^(Attack + capture AP|Hack cooldown)$/})).toHaveCount(0);
    const range = await page.evaluate(() => window.__iitcIrisLayers.selectedPortal.map(layer => ({
      name: layer.options.className, radius: layer.getRadius?.(), dashed: layer.options.dashArray,
    })));
    expect(range).toHaveLength(3);
    expect(range).toContainEqual(expect.objectContaining({name: 'iitc-iris-portal-access-range', radius: 40}));
    expect(range).toContainEqual(expect.objectContaining({name: 'iitc-iris-portal-link-range'}));
    const rangeDistances = await page.evaluate(() => {
      const ring = window.__iitcIrisLayers.selectedPortal.find(layer => layer.options.className === 'iitc-iris-portal-link-range');
      const radians = Math.PI / 180;
      return ring.getLatLngs()[0].map(point => {
        const a = Math.sin((point.lat - 52) * radians / 2) ** 2
          + Math.cos(52 * radians) * Math.cos(point.lat * radians) * Math.sin((point.lng - 4) * radians / 2) ** 2;
        return 2 * 6367000 * Math.asin(Math.sqrt(a));
      });
    });
    expect(rangeDistances.length).toBeGreaterThanOrEqual(48);
    expect(rangeDistances.every(distance => Math.abs(distance - 320) < 0.001)).toBe(true);
    expect(await portal.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await selectPortal(page, 'beta');
    expect(await page.evaluate(() => window.__iitcIrisLayers.selectedPortal.find(layer =>
      layer.options.className === 'iitc-iris-portal-link-range')?.options.dashArray)).toBe('10,10');
  });
}

test('range zoom keeps a visible circle when wider map responses omit the selected portal', async ({page, context}) => {
  await page.setViewportSize({width: 412, height: 780});
  await setupPortalMap(page);
  await page.evaluate(() => {
    const original = window.__irisRpcHandlers.getPortalDetails;
    window.__irisRpcHandlers.getPortalDetails = async init => {
      const body = await (await original(init)).json();
      body.result[4] = 8;
      body.result[15].forEach(reso => {reso[1] = 8;});
      return Response.json(body);
    };
  });
  await selectPortal(page, 'alpha');
  await page.locator('.iitc-iris-sheet-tabbar-primary').getByRole('button', {name: 'Portal', exact: true}).click();
  const panel = page.getByRole('complementary', {name: 'Selected portal details'});
  let wideResponses = 0;
  await context.route('**/portal-feature-map.json', async route => {
    if (await page.evaluate(() => window.__iitcIrisMap.getZoom()) >= 15) return route.fallback();
    wideResponses += 1;
    return route.fulfill({json: {result: {map: {wide: {gameEntities: []}}}}});
  });
  await panel.getByTitle('Zoom to portal link range', {exact: true}).click();
  await expect.poll(() => wideResponses).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => ({
    guid: window.portalFixture.entity?.selectedPortal?.guid,
    range: window.portalFixture.entity?.portalDetails?.statistics?.range.range,
    overlays: window.__iitcIrisLayers.selectedPortal.length,
    mapPortals: window.__iitcIrisLayers.entityLayerIndex.portals.size,
  }))).toEqual({guid: 'alpha', range: 1310720, overlays: 3, mapPortals: 0});
  await expect(panel).toBeHidden();
  await expect(page.locator('.leaflet-zoom-anim, .leaflet-pan-anim')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => {
    const layer = window.__iitcIrisLayers.selectedPortal.find(item => item.options.className === 'iitc-iris-portal-link-range');
    if (!layer || !window.__iitcIrisMap.getBounds().contains(layer.getBounds())) return 0;
    const canvas = layer._renderer?._container;
    if (!(canvas instanceof HTMLCanvasElement)) return 0;
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let red = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] > 180 && pixels[i + 1] < 100 && pixels[i + 2] < 100 && pixels[i + 3] > 128) red++;
    }
    return red;
  })).toBeGreaterThan(50);
});
