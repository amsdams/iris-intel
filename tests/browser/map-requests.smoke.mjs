import {openPanel, waitForMapFrames} from './navigation-fixture.mjs';
import {test, expect} from './smoke-fixtures.mjs';

test('live request retries deliver real layers and subsequent refreshes reuse cached tiles', {tag: '@smoke'}, async ({page}) => {

  await page.addInitScript(() => {
    window.requestFixture = {requests: 0};
    window.addEventListener('message', ({data}) => {
      if (data.type === 'IITC_IRIS_ENTITY_STATUS') window.requestFixture.status = data;
    });
  });
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => Boolean(window.__iitcIrisMap && window.requestFixture.status))).toBe(true);
  await page.evaluate(() => {
    const fetchBefore = window.fetch;
    const attempted = new Set();
    window.fetch = async (url, init) => {
      if (String(url).includes('/r/getArtifactPortals')) return Response.json({result: {}});
      if (!String(url).includes('/r/getEntities')) return fetchBefore(url, init);
      window.requestFixture.requests += 1;
      const {tileKeys, v} = JSON.parse(init.body);
      if (v !== 'smoke-test' || init.headers['X-CSRFToken'] !== 'smoke-test') throw new Error('Missing Intel request metadata');
      return Response.json({result: {map: Object.fromEntries(tileKeys.map(key => {
        if (!attempted.has(key)) {
          attempted.add(key);
          return [key, {error: 'TIMEOUT'}];
        }
        return [key, {gameEntities: [['request-portal', 1000,
          ['p', 'R', 52000000, 4000000, 8, 100, 8, '', 'Request fixture', [], false, false, null, 1000]]]}];
      }))}});
    };
    window.postMessage({type: 'IITC_IRIS_DATA_SOURCE_SETTINGS', dataSource: {mode: 'live'}, refreshMapData: true}, '*');
  });
  await expect.poll(() => page.evaluate(() => window.requestFixture.status.status)).toBe('entities ready');
  const status = await page.evaluate(() => window.requestFixture.status);
  expect(status.retryRequests).toBeGreaterThan(0);
  expect(status.recoveredTileKeys.length).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => window.__iitcIrisLayers.entityLayerIndex.portals.get('request-portal')?.length)).toBe(1);
  const before = await page.evaluate(() => window.requestFixture.requests);
  await page.evaluate(() => window.__iitcIrisMap.fire('moveend'));
  await expect.poll(() => page.evaluate(() => window.requestFixture.status.cacheFreshTileKeys?.length ?? 0)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.requestFixture.requests)).toBe(before);
  await waitForMapFrames(page);

});

for (const engine of ['leaflet', 'maplibre']) {
  test(`map auth recovery pauses scheduled requests until an explicit retry in ${engine}`, {tag: '@smoke'}, async ({page}) => {
    await page.clock.install();
    await page.addInitScript(engine => {
      localStorage.setItem('iitc-iris:map-engine', engine);
      const fixture = window.authFixture = {blocked: true, mapRequests: 0, commRequests: 0};
      window.__irisRpcHandlers = {
        getEntities: init => {
          fixture.mapRequests += 1;
          if (fixture.blocked) return new Response('<!doctype html><html>Login</html>');
          const {tileKeys} = JSON.parse(init.body);
          return Response.json({result: {map: Object.fromEntries(tileKeys.map(key => [key, {gameEntities: []}]))}});
        },
        getPlexts: () => {
          fixture.commRequests += 1;
          return Response.json({result: []});
        },
      };
      window.addEventListener('message', ({data}) => {
        if (data.type === 'IITC_IRIS_ENTITY_STATUS') fixture.status = data;
      });
    }, engine);
    await page.goto('/');
    await expect.poll(() => page.evaluate(engine => Boolean(engine === 'leaflet' ? window.__iitcIrisMap : window.__iitcIrisMapLibre), engine)).toBe(true);
    await expect.poll(() => page.evaluate(() => window.authFixture.status?.authRequired)).toBe(true);
    const retry = page.getByTitle('Retry the latest affected request', {exact: true});
    await expect(retry).toBeVisible();

    const comm = await openPanel(page, 'COMM');
    await page.clock.runFor(2_000);
    await expect(comm).toContainText('No COMM messages for this channel and map bounds.');
    const counts = () => page.evaluate(() => ({map: window.authFixture.mapRequests, comm: window.authFixture.commRequests}));
    const blockedCounts = await counts();
    await page.evaluate(() => {
      (window.__iitcIrisMap ?? window.__iitcIrisMapLibre).fire('moveend');
      window.postMessage({type: 'IITC_IRIS_DATA_SOURCE_SETTINGS', dataSource: {mode: 'live'}}, '*');
    });
    await page.clock.fastForward(40_100);
    expect(await counts()).toEqual(blockedCounts);

    await openPanel(page, 'System', 'Diagnostics');
    expect(await counts()).toEqual(blockedCounts);
    await page.evaluate(() => {window.authFixture.blocked = false;});
    await retry.click();
    await page.clock.runFor(2_000);
    await expect.poll(() => page.evaluate(() => window.authFixture.status?.status)).toBe('entities ready');
    await openPanel(page, 'COMM');
    await page.clock.runFor(1_000);
    await expect.poll(async () => (await counts()).comm).toBeGreaterThan(blockedCounts.comm);
    expect((await counts()).map).toBeGreaterThan(blockedCounts.map);
  });
}
