import {openPanel} from './navigation-fixture.mjs';
import {test, expect} from './smoke-fixtures.mjs';
test.setTimeout(30_000);

test('wide screens position the menu and open panel together while narrow screens stay centered', async ({page}) => {
  const wide = {width: 1440, height: 900};
  const narrow = {width: 900, height: 700};
  await page.setViewportSize(wide);
  await page.goto('/');
  const menu = page.locator('.iitc-iris-sheet-tabbar');
  const panel = await openPanel(page, 'System', 'Appearance');
  const positionButton = name => panel.getByRole('button', {name, exact: true});
  const expectPosition = async (position, width) => {
    const menuBounds = await menu.boundingBox();
    const panelBounds = await panel.boundingBox();
    expect(panelBounds.x).toBeCloseTo(menuBounds.x, 0);
    expect(panelBounds.y + panelBounds.height).toBeLessThanOrEqual(menuBounds.y);
    if (position === 'left') expect(menuBounds.x).toBeLessThan(16);
    if (position === 'right') expect(menuBounds.x + menuBounds.width).toBeGreaterThan(width - 16);
    if (position === 'center') expect(menuBounds.x + menuBounds.width / 2).toBeCloseTo(width / 2, 0);
  };

  await expect(positionButton('Center')).toHaveAttribute('aria-pressed', 'true');
  await expectPosition('center', wide.width);
  await positionButton('Left').click();
  await openPanel(page, 'Map', 'Layers');
  await expectPosition('left', wide.width);
  await openPanel(page, 'System', 'Appearance');
  await positionButton('Right').click();
  await expectPosition('right', wide.width);
  await page.setViewportSize(narrow);
  await expectPosition('center', narrow.width);
  await page.reload();
  await openPanel(page, 'System', 'Appearance');
  await expect(positionButton('Right')).toHaveAttribute('aria-pressed', 'true');
  await page.setViewportSize(wide);
  await expectPosition('right', wide.width);
  await positionButton('Center').click();
  await expectPosition('center', wide.width);
});

async function reachable(locator) {
  // scrollIntoView can scroll overflow:hidden too, so first reject clipping ancestors.
  expect(await locator.evaluate(element => {
    const clipped = [];
    for (let parent = element.parentElement; parent && !parent.classList.contains('iitc-iris-shell'); parent = parent.parentElement) {
      if (parent.scrollHeight > parent.clientHeight + 2 && getComputedStyle(parent).overflowY === 'hidden') {
        clipped.push(parent.className);
      }
    }
    return clipped;
  })).toEqual([]);
  await locator.scrollIntoViewIfNeeded();
  await expect.poll(() => locator.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return hit !== null && element.contains(hit);
  })).toBe(true);
}

for (const viewport of [{width: 780, height: 360}, {width: 780, height: 280}, {width: 660, height: 280}, {width: 412, height: 780}]) {
  test(`panel contents remain reachable at ${viewport.width}×${viewport.height}`, async ({page}, testInfo) => {
    await page.setViewportSize(viewport);

    await page.addInitScript(() => {window.__irisRpcHandlers = {
      getTopMissionsInBounds: () => Response.json({result: []}),
      getGameScore: () => Response.json({result: false}),
      getRegionScoreDetails: () => Response.json({result: false}),
    };});
    await page.goto('/');

    for (const [menu, name] of [
      ['Map', 'Missions'], ['Map', 'Links'], ['Map', 'Markers'], ['Agent', 'Profile'], ['Agent', 'Inventory'],
      ['Map', 'Layers'], ['Map', 'Controls'], ['Map', 'Regional scores'], ['Map', 'Counts'], ['Map', 'List'],
      ['Map', 'Viewport scores'], ['Map', 'Search'], ['Agent', 'Passcode'], ['COMM', null],
      ['System', 'Appearance'], ['System', 'Customize'], ['System', 'Diagnostics'], ['System', 'Shortcuts'], ['System', 'About'],
    ]) {
      await test.step(name ?? menu, async () => {
        const panel = await openPanel(page, menu, name);
        await expect(panel).toBeVisible();
        if (name === 'Inventory' || name === 'Missions') {
          // The base fixture has no subscription; Inventory must stop before fetching items.
          await expect(panel.locator('.iitc-iris-panel-state')).toHaveText(name === 'Inventory' ? 'error' : 'empty');
        }
        // Supply representative data through the real UI message boundary, without Intel credentials.
        await page.evaluate(name => {
          if (name === 'Missions') window.postMessage({type: 'IITC_IRIS_MISSIONS_STATUS', missions: {
            status: 'ready', requestState: 'ready', source: 'view', caption: 'Landscape fixture',
            missions: Array.from({length: 24}, (_, i) => ({guid: `mission-${i}`, title: `Mission ${i}`, waypointCount: 6})),
          }}, '*');
          if (name === 'Inventory') window.postMessage({type: 'IITC_IRIS_INVENTORY_STATUS', inventory: {
            status: 'ready', requestState: 'ready', items: 24, keys: 24, portalsWithKeys: 24, capsules: 0,
            portalKeysForSelectedPortal: null,
            topKeys: Array.from({length: 24}, (_, i) => ({portalGuid: `portal-${i}`, portalTitle: `Key ${i}`, count: 1, capsule: 0})),
          }}, '*');
          if (name === 'Links' || name === 'Markers') window.postMessage({type: 'IITC_IRIS_DRAW_TOOLS_STATUS',
            drawToolsItems: Array.from({length: 24}, (_, i) => name === 'Links'
              ? {type: 'polyline', storageIndex: i, latLngs: [{lat: 52, lng: 4}, {lat: 52.01, lng: 4.01}]}
              : {type: 'marker', storageIndex: i, latLng: {lat: 52, lng: 4}, label: `Marker ${i}`, color: '#ff0000'}),
          }, '*');
        }, name);
        if (name === 'Missions') await reachable(panel.getByText('Mission 23', {exact: true}));
        if (name === 'Inventory') await reachable(panel.getByText('Key 23', {exact: true}));
        if (viewport.height === 280 && (name === 'Layers' || name === 'Diagnostics')) {
          const scroll = await panel.evaluate(frame => {
            const header = frame.firstElementChild;
            const body = header.nextElementSibling;
            const before = header.getBoundingClientRect();
            body.scrollTop = body.scrollHeight;
            return {
              viewportStartsBelowHeader: body.getBoundingClientRect().top >= before.bottom,
              scrolled: body.scrollTop > 0,
              headerStayedPut: header.getBoundingClientRect().top === before.top,
              frameScroll: frame.scrollTop,
            };
          });
          expect(scroll).toEqual({viewportStartsBelowHeader: true, scrolled: true, headerStayedPut: true, frameScroll: 0});
        }
        if (name === 'About') {
          await expect(panel).toContainText('Stefan Breunig');
          await expect(panel).toContainText('DanielOnDiordna');
          await expect(panel.getByRole('link', {name: 'Full credits and original sources'}))
            .toHaveAttribute('href', 'https://github.com/amsdams/iris-intel/blob/main/CREDITS.md');
          for (const label of ['IRIS — GPL-3.0', 'IITC / IITC-CE — ISC', 'Leaflet — BSD-2-Clause',
            'Preact — MIT', 'MapLibre GL JS — license and bundled notices', 'MapLibre GL Leaflet — ISC']) {
            const disclosure = panel.locator('details').filter({has: page.locator('summary', {hasText: label})});
            await disclosure.locator('summary').click();
            await expect(disclosure.locator('pre')).toContainText(/Copyright|copyright/);
            await expect(disclosure.locator('pre')).toBeVisible();
            expect(await disclosure.locator('pre').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
            expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
            await disclosure.locator('summary').click();
          }
          if (viewport.width === 412) await testInfo.attach('about', {body: await page.screenshot(), contentType: 'image/png'});
        }
        if (name === 'Links' || name === 'Markers') {
          await expect(panel.locator('.iitc-iris-draw-tools-list-item')).toHaveCount(24);
          await reachable(panel.locator('.iitc-iris-draw-tools-list-item').last());
          if (!await panel.locator('.iitc-iris-draw-tools-import-input').count()) {
            await panel.getByRole('button', {name: 'Import', exact: true}).click();
          }
          await reachable(panel.locator('.iitc-iris-draw-tools-import-input'));
        }
        const footer = panel.locator('.iitc-iris-panel-footer');
        if (await footer.count()) await reachable(footer);
        const bounds = await panel.boundingBox();
        expect(bounds.y).toBeGreaterThanOrEqual(0);
        const menuBounds = await page.locator('.iitc-iris-sheet-tabbar').boundingBox();
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(menuBounds.y);
        if (name === 'Profile') await testInfo.attach('profile', {body: await page.screenshot(), contentType: 'image/png'});
        const close = panel.getByRole('button', {name: /^Close /});
        await expect(close).toHaveCount(1);
        await reachable(close);
        await close.click();
        await expect(page.locator('.iitc-iris-shell')).toHaveClass(/iitc-iris-sheet-map(?:\s|$)/);
        await expect(page.locator('aside:visible')).toHaveCount(0);
      });
    }

  });
}
