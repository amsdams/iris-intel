import { _android, expect } from '@playwright/test';
import {intelPage, intelResponses, featuredPortal, fixtureAppId, photoPath} from './screenshot-fixture.mjs';
import {openPanel} from '../tests/browser/navigation-fixture.mjs';
const [serial, mode] = process.argv.slice(2);
if (!serial || !['leaflet', 'maplibre', 'compare'].includes(mode)) {
  throw new Error('Usage: node scripts/check-map-engine-device.mjs SERIAL leaflet|maplibre|compare');
}
const pkg = fixtureAppId;
const origin = 'https://intel.ingress.com';

async function measureDensePan(page) {
  return page.evaluate(async () => {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const map = window.__iitcIrisMap ?? window.__iitcIrisMapLibre;
    const {lat, lng} = map.getCenter();
    const portals = Array.from({length: 2400}, (_, i) => ({
      guid: `perf-p${i}`, team: i % 2 ? 'R' : 'E', level: i % 8 + 1, isPlaceholder: false,
      latE6: Math.round((lat + (Math.floor(i / 60) - 20) * 0.00012) * 1e6),
      lngE6: Math.round((lng + (i % 60 - 30) * 0.00015) * 1e6),
    }));
    const links = Array.from({length: 600}, (_, i) => {
      const a = portals[i * 3];
      const b = portals[i * 3 + 61];
      return {guid: `perf-l${i}`, team: a.team, oGuid: a.guid, dGuid: b.guid, oLatE6: a.latE6, oLngE6: a.lngE6,
        dLatE6: b.latE6, dLngE6: b.lngE6};
    });
    const fields = Array.from({length: 200}, (_, i) => ({guid: `perf-f${i}`, team: 'R',
      points: [portals[i * 5], portals[i * 5 + 4], portals[i * 5 + 60]]}));
    const expectedCounts = {portals: portals.length, links: links.length, fields: fields.length};
    async function verifyEntities() {
      for (const [source, expected] of Object.entries(expectedCounts)) {
        const count = window.__iitcIrisMap ? window.__iitcIrisLayers.entityLayerIndex[source].size
          : (await map.getSource(source)?.getData())?.features.length;
        if (count !== expected) throw new Error(`Dense ${source} fixture expected ${expected} entities, received ${count}`);
      }
    }
    const result = [];
    for (let run = 0; run < 3; run++) {
      window.postMessage({type: 'IITC_IRIS_RENDER_ENTITIES', entities: {generation: 9000 + run, portals, links, fields}}, '*');
      for (let i = 0; i < 10; i++) await frame();
      await verifyEntities();
      const samples = [];
      let previous = await frame();
      for (let i = 0; i < 60; i++) {
        map.panBy([i < 30 ? 1 : -1, 0], {animate: false, duration: 0});
        const next = await frame();
        samples.push(next - previous);
        previous = next;
      }
      await verifyEntities();
      samples.sort((a, b) => a - b);
      if (run > 0) result.push({medianMs: samples[29], p95Ms: samples[56]});
    }
    return result;
  });
}
const devices = await _android.devices();
const device = devices.find(d => d.serial() === serial);
if (!device) throw new Error('No authorized physical Android device');
const windowState = await device.shell('dumpsys window');
if (/isKeyguardShowing=true/.test(windowState.toString())) {
  await Promise.all(devices.map(connected => connected.close()));
  throw new Error('Unlock the Android device before running the physical WebView checks.');
}
async function checkDevice() {
  await device.shell(`am force-stop ${pkg}`);
  await device.shell(`am start -n ${pkg}/io.github.amsdams.iris.MainActivity`);
  const webview = await device.webView({pkg}, {timeout: 15000});
  const page = await webview.page();
  page.setDefaultTimeout(10000);
  const responses = intelResponses(origin);
  let entityCalls = 0;
  let trackerFixtureActive = false;
  const fixtureSends = [];
  let releaseFirstSend;
  const firstSend = new Promise(resolve => { releaseFirstSend = resolve; });
  const now = Date.now();
  const trackerMessages = [
    ['ParityScout', 'first', 120_000, featuredPortal.latE6 - 400, featuredPortal.lngE6],
    ['ParityScout', 'latest', 60_000, featuredPortal.latE6, featuredPortal.lngE6],
    ['ParityPartner', 'colocated', 30_000, featuredPortal.latE6, featuredPortal.lngE6],
  ].map(([name, guid, age, latE6, lngE6]) => [guid, now - age, {plext:{
    text:`${name} captured ${featuredPortal.title}`, team:'RESISTANCE', categories:1, plextType:'SYSTEM_BROADCAST',
    markup:[['PLAYER', {plain:name, team:'RESISTANCE'}], ['TEXT', {plain:' captured '}],
      ['PORTAL', {guid:featuredPortal.guid, name:featuredPortal.title, latE6, lngE6}]],
  }}]);
  await page.addInitScript(() => {
    window.mapEvidence = {};
    localStorage.removeItem('plugin-draw-tools-layer');
    localStorage.removeItem('iitc-iris:layer-settings');
    localStorage.removeItem('iitc-iris:map-engine');
    window.addEventListener('message', ({data}) => {
      if (data.type === 'IITC_IRIS_ENTITY_STATUS') window.mapEvidence.status = data;
      if (data.type === 'IITC_IRIS_MAP_CONTEXT') window.mapEvidence.context = data;
      if (data.type === 'IITC_IRIS_COMM_STATUS') window.mapEvidence.comm = data.comm;
    });
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === 'https://tiles.openfreemap.org' && ['/styles/dark', '/styles/bright'].includes(url.pathname)) {
      const dark = url.pathname.endsWith('/dark');
      return route.fulfill({headers:{'access-control-allow-origin':origin}, json:{version:8, sources:{}, layers:[
        {id:dark ? 'iris-fixture-background' : 'iris-fixture-bright', type:'background',
          paint:{'background-color':dark ? '#21252d' : '#eeeeee'}},
      ]}});
    }
    if (url.href === 'https://tiles.openfreemap.org/planet') {
      return route.fulfill({headers:{'access-control-allow-origin':origin}, json:{tilejson:'3.0.0', maxzoom:0,
        tiles:[`${origin}/iris-building-tile/{z}/{x}/{y}.pbf`]}});
    }
    if (url.hostname === 'commondatastorage.googleapis.com' && /\/iris-fixture(?:_shard_target)?\.png$/.test(url.pathname)) {
      return route.fulfill({contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="12" fill="orange"/></svg>'});
    }
    if (url.origin === origin) {
      if (url.pathname === '/') {
        return route.fulfill({contentType:'text/html', body:intelPage({theme:'dark'},true).replace('"openfreemap-dark"', '"osm"')});
      }
      if (url.pathname.startsWith('/__iris_android__/')) return route.continue();
      if (url.pathname.startsWith('/iris-building-tile/')) return route.fulfill({status:200, body:Buffer.alloc(0)});
      if (url.pathname === photoPath) return route.fulfill({path: new URL('./screenshot-fixtures/westerkerk.jpg', import.meta.url).pathname});
      if (url.pathname === '/r/sendPlext') {
        fixtureSends.push(route.request().postDataJSON().message);
        if (fixtureSends.length === 1) await firstSend;
        return route.fulfill({json:{result:true}});
      }
      const rpc = url.pathname.slice(3);
      if (url.pathname.startsWith('/r/') && Object.hasOwn(responses,rpc)) {
        if (rpc === 'getEntities') entityCalls++;
        const params = route.request().postDataJSON() ?? {};
        let result = responses[rpc](params);
        if (rpc === 'getEntities') {
          for (const {gameEntities} of Object.values(result.map)) {
            const tuple = gameEntities.find(([guid]) => guid === featuredPortal.guid)?.[2];
            if (!tuple) continue;
            tuple[9] = ['iris-fixture'];
            tuple[12] = [[], [['iris-fixture', ['fixture-target']]]];
          }
        }
        if (rpc === 'getPlexts' && trackerFixtureActive && params.tab === 'all') {
          result = trackerMessages.filter(([, time]) => time >= params.minTimestampMs && (params.maxTimestampMs < 0 || time <= params.maxTimestampMs));
        }
        return route.fulfill({json:{result}});
      }
    }
    if (['tile.openstreetmap.org', 'tile.openmaps.fr'].includes(url.hostname)) return route.fulfill({
      headers:{'access-control-allow-origin':origin}, contentType:'image/png', body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAQAAAAEACAIAAADTED8xAAACwElEQVR4nO3TMQ0AMAzAsFLZsXP86Q1Gj1gygDyZcx9kzXoBLDIAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANI+dsoGvgUmN/sAAAAASUVORK5CYII=', 'base64')});
    return route.fulfill({status:204});
  });
  await page.goto(origin + '/?preview=map-engine');
  const hasPortal = (guid) => page.evaluate(guid => {
    const leaflet = window.__iitcIrisMap;
    if (leaflet) return Boolean(window.__iitcIrisLayers?.entityLayerIndex.portals.get(guid)?.some(layer => leaflet.hasLayer(layer)));
    const map = window.__iitcIrisMapLibre;
    return !!map?.getLayer('portals') && map.queryRenderedFeatures({layers: ['portals']}).some(item => item.properties.guid === guid);
  }, guid);
  await expect.poll(() => hasPortal(featuredPortal.guid), {timeout: 15000}).toBe(true);
  if (mode === 'maplibre') {
    expect(await page.evaluate(() => ({leaflet: !!window.__iitcIrisMap, maplibre: !!window.__iitcIrisMapLibre})))
      .toEqual({leaflet: false, maplibre: true});
  } else {
    expect(await page.evaluate(() => ({leaflet: !!window.__iitcIrisMap, maplibre: !!window.__iitcIrisMapLibre})))
      .toEqual({leaflet: true, maplibre: false});
  }
  async function openOverlayControls() {
    await openPanel(page, 'Map', 'Layers');
    const overlays = page.getByRole('group', {name: 'Detail overlay layers'});
    if (!await overlays.isVisible()) await page.locator('summary').filter({hasText: /^Detail overlays$/}).click();
    return overlays;
  }
  const labelsVisible = () => page.evaluate(() => {
    const map = window.__iitcIrisMapLibre;
    if (map) return !!map.getLayer('level-labels') && map.queryRenderedFeatures({layers: ['level-labels']})
      .some(label => map.hasImage(label.properties.icon));
    return Boolean(document.querySelector('.iitc-iris-level-labels-canvas') &&
      window.__iitcIrisLayers?.labels.some(layer => layer.options.levelLabel !== undefined));
  });
  const lineVisible = () => page.evaluate(() => {
    const map = window.__iitcIrisMapLibre;
    return map ? Boolean(map.getLayer('drawing-lines') && map.queryRenderedFeatures({layers: ['drawing-lines']}).length)
      : Boolean(window.__iitcIrisLayers?.drawnItems.some(layer => typeof layer.getLatLngs === 'function'));
  });
  const overlays = await openOverlayControls();
  await overlays.getByRole('checkbox', {name: 'Level labels', exact: true}).check();
  await expect.poll(labelsVisible).toBe(true);
  await overlays.getByRole('checkbox', {name: 'Level labels', exact: true}).uncheck();
  await expect.poll(labelsVisible).toBe(false);
  await overlays.getByRole('checkbox', {name: 'Level labels', exact: true}).check();
  await expect.poll(labelsVisible).toBe(true);
  await page.getByRole('button', {name: 'Close Layers', exact: true}).click();
  console.log('PASS physical WebView level labels render and follow the overlay setting');
  if (process.env.IRIS_MAP_ENGINE_BENCH === '1') {
    if (mode !== 'compare') throw new Error('Run the benchmark with the comparison APK.');
    await page.evaluate(() => {
      const {lat, lng} = window.__iitcIrisMap.getCenter();
      const items = Array.from({length: 20}, (_, i) => {
        const point = {lat: lat + (i - 10) * .00011, lng: lng + .00053};
        return [{type: 'marker', latLng: point, color: '#3355ff'},
          {type: 'polyline', color: '#3355ff', latLngs: [point, {lat: point.lat + .00015, lng: point.lng + .00026}]}];
      }).flat();
      window.postMessage({type: 'IITC_IRIS_DRAW_TOOLS', drawToolsAction: 'import', drawToolsJson: JSON.stringify(items)}, '*');
    });
    await expect(page.locator('.iitc-iris-draw-tools-marker svg')).toHaveCount(20);
    await expect.poll(lineVisible).toBe(true);
    const leaflet = await measureDensePan(page);
    await openPanel(page, 'System', 'Customize');
    await page.getByRole('combobox', {name: 'Map engine'}).selectOption('maplibre');
    await expect.poll(() => page.evaluate(() => Boolean(window.__iitcIrisMapLibre))).toBe(true);
    await page.getByRole('button', {name: 'Close Customize', exact: true}).click();
    await expect(page.locator('.iitc-iris-draw-tools-marker svg')).toHaveCount(20);
    await expect.poll(labelsVisible).toBe(true);
    await expect.poll(lineVisible).toBe(true);
    const maplibre = await measureDensePan(page);
    console.log(JSON.stringify({fixture: {portals: 2400, links: 600, fields: 200, levelLabels: true,
      drawnLinks: 20, drawnMarkers: 20}, leaflet, maplibre}));
    return;
  }
  const point = async guid => page.evaluate(guid => {
    const map = window.__iitcIrisMap ?? window.__iitcIrisMapLibre;
    let p;
    if (window.__iitcIrisMap) {
      const marker = window.__iitcIrisLayers.entityLayerIndex.portals.get(guid)[0];
      p = map.latLngToContainerPoint(marker.getLatLng());
    } else {
      const hit = map.queryRenderedFeatures({layers: ['portals']}).find(item => item.properties.guid === guid);
      p = map.project(hit.geometry.coordinates);
    }
    const rect = map.getContainer().getBoundingClientRect();
    return {x: p.x + rect.left, y: p.y + rect.top};
  }, guid);
  const cdp = await page.context().newCDPSession(page);
  const touch = async (p, duration = 0) => {
    await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[p]});
    if (duration) await new Promise(resolve=>setTimeout(resolve,duration));
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
  };
  await touch(await point(featuredPortal.guid));
  await expect.poll(() => page.evaluate(() => window.mapEvidence.status?.portalDetails?.status)).toBe('ready');
  await expect.poll(() => page.evaluate(() => window.mapEvidence.status?.portalDetails?.guid)).toBe(featuredPortal.guid);
  await expect.poll(() => page.evaluate(() => {
    const map = window.__iitcIrisMapLibre;
    if (map) {
      const [ring] = map.queryRenderedFeatures({layers: ['selection-ring']});
      return ring && {color: ring.properties.color, weight: ring.properties.weight, radius: ring.properties.radius + ring.properties.weight / 2};
    }
    return window.__iitcIrisLayers?.selectedPortal.find(layer => layer.options.color === '#ff9900')?.options;
  })).toMatchObject({color: '#ff9900', weight: 4, radius: 13});
  await page.locator('.iitc-iris-sheet-tabbar-primary').getByRole('button',{name:'Portal',exact:true}).click();
  const panel = page.getByRole('complementary',{name:'Selected portal details'});
  await expect(panel).toContainText('Westerkerk');
  console.log('PASS physical WebView touch hit and Portal Details');
  const drawings = panel.locator('details').filter({has:page.locator('summary').filter({hasText:/^Draw Tools$/})});
  await drawings.locator('summary').click();
  await drawings.getByRole('button',{name:'Start drawn link here'}).click();
  await touch(await point('demo-7'));
  await page.getByRole('button',{name:'Finish link',exact:true}).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('plugin-draw-tools-layer') ?? '[]').filter(x=>x.type==='polyline').length)).toBe(1);
  console.log('PASS physical WebView Draw Tools link creation');
  await page.getByRole('button',{name:'Markers',exact:true}).click();
  await page.getByRole('textbox',{name:'New marker label'}).fill('test marker');
  await page.locator('[aria-label="Add marker"] button').first().click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('plugin-draw-tools-layer') ?? '[]').find(x=>x.type==='marker')?.label)).toBe('test marker');
  await expect.poll(lineVisible).toBe(true);
  const pins = page.locator('.iitc-iris-draw-tools-marker svg');
  await expect(pins).toHaveCount(1);
  const drawingControls = await openOverlayControls();
  await drawingControls.getByRole('checkbox', {name: 'Drawn links', exact: true}).uncheck();
  await expect.poll(lineVisible).toBe(false);
  await expect(pins).toHaveCount(1);
  await drawingControls.getByRole('checkbox', {name: 'Drawn links', exact: true}).check();
  await drawingControls.getByRole('checkbox', {name: 'Drawn markers', exact: true}).uncheck();
  await expect(pins).toHaveCount(0);
  await expect.poll(lineVisible).toBe(true);
  await drawingControls.getByRole('checkbox', {name: 'Drawn markers', exact: true}).check();
  await expect(pins).toHaveCount(1);
  await page.getByRole('button', {name: 'Close Layers', exact: true}).click();
  console.log('PASS physical WebView drawn links and SVG pins follow independent overlay settings');
  const readDrawings = () => page.evaluate(() => JSON.parse(localStorage.getItem('plugin-draw-tools-layer') ?? '[]'));
  if (mode === 'compare') {
    const saved = await readDrawings();
    const before = await page.evaluate(() => window.__iitcIrisMap.getCenter());
    const requestsBeforeSwitch = entityCalls;
    const sendFixture = (commMessage) => page.evaluate(commMessage => window.postMessage(
      {type:'IITC_IRIS_SEND_COMM', commTab:'all', commMessage}, location.origin), commMessage);
    const commStatus = () => page.evaluate(() => window.mapEvidence.comm);
    await sendFixture('Fixture send before switch');
    await expect.poll(() => fixtureSends.length).toBe(1);
    await openPanel(page, 'System', 'Customize');
    const engine = page.getByRole('combobox',{name:'Map engine'});
    await engine.selectOption('maplibre');
    await expect.poll(() => page.evaluate(() => !!window.__iitcIrisMapLibre && !window.__iitcIrisMap)).toBe(true);
    await expect.poll(commStatus).toMatchObject({sendStatus:'sending', sendId:1});
    releaseFirstSend();
    await expect.poll(commStatus).toMatchObject({sendStatus:'sent', sendId:1});
    await sendFixture('Fixture send after switch');
    await expect.poll(commStatus).toMatchObject({sendStatus:'sent', sendId:2});
    expect(fixtureSends).toEqual(['Fixture send before switch', 'Fixture send after switch']);
    console.log('PASS physical WebView COMM acknowledgements survive switching without resending');
    await expect.poll(() => page.evaluate(() => window.mapEvidence.status?.portalDetails?.guid)).toBe('demo-7');
    await expect.poll(() => hasPortal('demo-7')).toBe(true);
    await expect.poll(labelsVisible).toBe(true);
    await expect.poll(lineVisible).toBe(true);
    await expect(pins).toHaveCount(1);
    const mapLibreView = await page.evaluate(() => window.__iitcIrisMapLibre.getCenter());
    expect(mapLibreView.lat).toBeCloseTo(before.lat, 5);
    expect(mapLibreView.lng).toBeCloseTo(before.lng, 5);
    expect(await readDrawings()).toEqual(saved);
    await engine.selectOption('leaflet');
    await expect.poll(() => page.evaluate(() => !!window.__iitcIrisMap && !window.__iitcIrisMapLibre)).toBe(true);
    await expect.poll(() => page.evaluate(() => window.mapEvidence.status?.portalDetails?.guid)).toBe('demo-7');
    expect(await readDrawings()).toEqual(saved);
    expect(entityCalls).toBe(requestsBeforeSwitch);
    console.log('PASS physical WebView switch Leaflet → MapLibre → Leaflet preserves viewport, portal and drawings');

    await openPanel(page, 'System', 'Appearance');
    await page.getByRole('button', {name: 'Topo', exact: true}).click();
    await expect.poll(() => page.locator('.leaflet-tile-loaded[src*="tile.openmaps.fr"]').count()).toBeGreaterThan(0);
    await page.getByRole('button', {name: 'OpenFreeMap Bright', exact: true}).click();
    await expect(page.locator('.leaflet-gl-layer canvas')).toBeVisible();
    await expect(page.getByRole('button', {name: 'OpenFreeMap Bright', exact: true})).toHaveAttribute('aria-pressed', 'true');
    await openPanel(page, 'System', 'Customize');
    await engine.selectOption('maplibre');
    await expect.poll(() => page.evaluate(() => !!window.__iitcIrisMapLibre?.getLayer('iris-fixture-bright'))).toBe(true);
    await page.getByRole('button', {name: 'Close Customize', exact: true}).click();
    const buildings = page.getByRole('button', {name: '3D buildings', exact: true});
    const tilted = () => page.evaluate(() => ({
      pitch: window.__iitcIrisMapLibre.getPitch(),
      buildings: !!window.__iitcIrisMapLibre.getLayer('iris-3d-buildings'),
    }));
    await buildings.click();
    await expect.poll(tilted).toEqual({pitch:40, buildings:true});
    await expect.poll(() => hasPortal(featuredPortal.guid)).toBe(true);
    await touch(await point(featuredPortal.guid));
    await expect.poll(() => page.evaluate(() => window.mapEvidence.status?.portalDetails?.guid)).toBe(featuredPortal.guid);
    await touch(await point('demo-7'));
    await expect.poll(() => page.evaluate(() => window.mapEvidence.status?.portalDetails?.guid)).toBe('demo-7');
    await openPanel(page, 'System', 'Appearance');
    await page.getByRole('button', {name: 'Topo', exact: true}).click();
    await expect.poll(() => page.evaluate(() => {
      const map = window.__iitcIrisMapLibre;
      return Boolean(map.getSource('topo') && map.isSourceLoaded('topo'));
    })).toBe(true);
    await expect.poll(tilted).toEqual({pitch:40, buildings:true});
    await page.getByRole('button', {name: 'Close appearance', exact: true}).click();
    const camera = () => page.evaluate(() => {
      const map = window.__iitcIrisMapLibre;
      const {lat, lng} = map.getCenter();
      return {pitch:map.getPitch(), bearing:map.getBearing(), zoom:map.getZoom(), lat, lng};
    });
    const beforeGestures = await camera();
    const gestureCenter = await page.evaluate(() => {
      const rect = window.__iitcIrisMapLibre.getContainer().getBoundingClientRect();
      return {x:rect.left + rect.width / 2, y:rect.top + rect.height / 3};
    });
    const twoFingers = async position => {
      await page.waitForFunction(() => !window.__iitcIrisMapLibre.isMoving());
      const points = fraction => [-1, 1].map((side, id) => ({id, ...position(side, fraction)}));
      await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:points(0)});
      for (const fraction of [0.2, 0.4, 0.6, 0.8, 1]) {
        await cdp.send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:points(fraction)});
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      }
      await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
    };
    const tilt = (side, fraction) => ({
      x:gestureCenter.x + side * 65, y:gestureCenter.y - fraction * 32,
    });
    const twist = (side, fraction) => ({
      x:gestureCenter.x + side * 70 * Math.cos(fraction * 0.95),
      y:gestureCenter.y + side * 70 * Math.sin(fraction * 0.95),
    });
    // A WebView touch sequence can be coalesced by the compositor. Retry the whole gesture,
    // giving each attempt a fresh pair of contacts.
    await expect(async () => {
      await twoFingers(tilt);
      await expect.poll(async () => (await camera()).pitch, {timeout: 1200}).toBeGreaterThan(45);
    }).toPass({timeout: 6000});
    await expect(async () => {
      await twoFingers(twist);
      await expect.poll(async () => Math.abs((await camera()).bearing), {timeout: 1200}).toBeGreaterThan(15);
    }).toPass({timeout: 6000});
    const compass = page.getByRole('button', {name:'Reset north', exact:true});
    await compass.click();
    await expect.poll(async () => (await camera()).bearing).toBe(0);
    await expect.poll(async () => (await camera()).pitch).toBeGreaterThan(45);

    await cdp.send('Emulation.setEmitTouchEventsForMouse', {enabled:false});
    await cdp.send('Input.dispatchMouseEvent', {type:'mousePressed', ...gestureCenter,
      button:'left', buttons:1, modifiers:2, clickCount:1});
    for (const fraction of [0.25, 0.5, 0.75, 1]) {
      await cdp.send('Input.dispatchMouseEvent', {type:'mouseMoved', x:gestureCenter.x + 40 * fraction,
        y:gestureCenter.y + 26 * fraction, button:'left', buttons:1, modifiers:2});
    }
    await cdp.send('Input.dispatchMouseEvent', {type:'mouseReleased', x:gestureCenter.x + 40, y:gestureCenter.y + 26,
      button:'left', buttons:0, modifiers:2, clickCount:1});
    await expect.poll(async () => Math.abs((await camera()).bearing)).toBeGreaterThan(10);
    await expect.poll(async () => (await camera()).pitch).toBeLessThan(50);
    await expect.poll(() => page.evaluate(() => !window.__iitcIrisMapLibre.isMoving())).toBe(true);
    await page.evaluate(() => window.postMessage({type:'IITC_IRIS_DRAW_TOOLS_EDITING', drawToolsEditing:true}, '*'));
    await expect(compass).toBeDisabled();
    const beforeDrawing = await camera();
    await twoFingers(twist);
    expect((await camera()).bearing).toBeCloseTo(beforeDrawing.bearing, 5);
    await twoFingers((side, fraction) => ({
      x:gestureCenter.x + side * (45 + fraction * 25), y:gestureCenter.y,
    }));
    await expect.poll(async () => (await camera()).zoom).toBeGreaterThan(beforeDrawing.zoom + 0.15);
    await page.evaluate(() => window.postMessage({type:'IITC_IRIS_DRAW_TOOLS_EDITING', drawToolsEditing:false}, '*'));
    await expect(compass).toBeEnabled();
    await expect.poll(() => page.evaluate(() => !window.__iitcIrisMapLibre.isMoving())).toBe(true);
    const beforeFlat = await camera();
    await buildings.click();
    await expect.poll(tilted).toEqual({pitch:0, buildings:false});
    await expect.poll(async () => (await camera()).bearing).toBe(0);
    const flat = await camera();
    expect(flat.zoom).toBeCloseTo(beforeFlat.zoom, 5);
    expect(flat.lat).toBeCloseTo(beforeFlat.lat, 5);
    expect(flat.lng).toBeCloseTo(beforeFlat.lng, 5);
    console.log('PASS physical WebView Bright/Topo, 3D touch and mouse gestures, compass, drawing safety and 2D reset');
    await page.evaluate(({lat, lng, zoom}) => {
      window.__iitcIrisMapLibre.jumpTo({center:[lng, lat], zoom});
    }, beforeGestures);
    await expect.poll(() => hasPortal('demo-7')).toBe(true);
    await openPanel(page, 'System', 'Appearance');
    await page.getByRole('button', {name: 'OpenFreeMap Dark', exact: true}).click();
    await expect.poll(() => page.evaluate(() => !!window.__iitcIrisMapLibre?.getLayer('iris-fixture-background'))).toBe(true);
    await expect.poll(() => hasPortal('demo-7')).toBe(true);
    await expect.poll(labelsVisible).toBe(true);
    await expect.poll(lineVisible).toBe(true);
    await expect(pins).toHaveCount(1);
    await expect.poll(() => page.evaluate(async () => {
      const data = await window.__iitcIrisMapLibre?.getSource('selection')?.getData();
      return data?.features.map(feature => feature.geometry.type) ?? [];
    })).toEqual(expect.arrayContaining(['Point', 'LineString']));
    expect(await readDrawings()).toEqual(saved);
    await page.getByRole('button', {name: 'OpenStreetMap', exact: true}).click();
    await expect.poll(() => page.evaluate(() => !!window.__iitcIrisMapLibre?.getLayer('iris-fixture-background'))).toBe(false);
    await expect.poll(() => hasPortal('demo-7')).toBe(true);
    console.log('PASS physical WebView MapLibre basemap style reload restores IRIS overlays');

    await openPanel(page, 'System', 'Customize');
    const lostContext = await page.evaluate(() => {
      const map = window.__iitcIrisMapLibre;
      const loseContext = map?.getCanvas().getContext('webgl2')?.getExtension('WEBGL_lose_context');
      loseContext?.loseContext();
      return Boolean(loseContext);
    });
    if (lostContext) {
      await expect.poll(() => page.evaluate(() => !!window.__iitcIrisMap && !window.__iitcIrisMapLibre),
        {timeout: 10000}).toBe(true);
      await expect(page.getByRole('alert')).toContainText('Switched to Leaflet Canvas.');
      expect(await readDrawings()).toEqual(saved);
      console.log('PASS physical WebView falls back to Leaflet after WebGL loss and retains drawings');
    } else {
      console.log('SKIP physical WebGL-loss injection is unavailable on this device');
      await engine.selectOption('leaflet');
      await expect.poll(() => page.evaluate(() => !!window.__iitcIrisMap && !window.__iitcIrisMapLibre)).toBe(true);
    }
  }
  await page.locator('.iitc-iris-sheet-tabbar-primary').getByRole('button',{name:'Portal',exact:true}).click();
  if (await drawings.getAttribute('open') === null) await drawings.locator('summary').click();
  await drawings.getByRole('button',{name:'Edit label'}).click();
  await drawings.getByRole('textbox',{name:'Marker label'}).fill('Edited test marker');
  await drawings.getByRole('button',{name:'Save',exact:true}).click();
  await expect(drawings.getByRole('rowheader',{name:'Marker Edited test marker'})).toBeVisible();
  await drawings.getByRole('button', {name: 'Edit color'}).click();
  await drawings.getByLabel('Link color').fill('#112233');
  await drawings.getByRole('button', {name: 'Save', exact: true}).click();
  await expect.poll(async () => (await readDrawings()).find(item => item.type === 'polyline')?.color).toBe('#112233');
  await drawings.getByRole('button',{name:'Delete drawn marker'}).click();
  await drawings.getByRole('button',{name:'Delete drawn link'}).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('plugin-draw-tools-layer') ?? '[]').length)).toBe(0);
  await expect.poll(lineVisible).toBe(false);
  await expect(pins).toHaveCount(0);
  console.log('PASS physical WebView marker creation, editing and deletion');

  await openPanel(page, 'Map', 'Search');
  await page.locator('.iitc-iris-search-input').fill('Canal Mural');
  await page.locator('.iitc-iris-search-result:not(:disabled)').filter({hasText: 'Canal Mural'}).first().click();
  await expect.poll(() => page.evaluate(() => window.mapEvidence.status?.portalDetails?.guid)).toBe('demo-7');
  const closeSearch = page.getByRole('button', {name: 'Close Search', exact: true});
  if (await closeSearch.isVisible()) await closeSearch.click();
  console.log('PASS physical WebView Search selects the correct portal before any context gesture');

  await page.locator('.iitc-iris-sheet-tabbar-primary').getByRole('button', {name: 'Map', exact: true}).click();
  const closeLayers = page.getByRole('button', {name: 'Close Layers', exact: true});
  if (await closeLayers.isVisible()) await closeLayers.click();
  const contextPoint = await point(featuredPortal.guid);
  await expect.poll(() => page.evaluate(({x, y}) => Boolean(document.elementFromPoint(x, y)?.closest('#iitc-iris-map')), contextPoint),
    {message: 'Portal context target is exposed on the map'}).toBe(true);
  await touch(contextPoint, 850);
  await expect.poll(() => page.evaluate(() => window.mapEvidence.context?.portalGuid)).toBe(featuredPortal.guid);
  console.log('PASS physical WebView long press opens portal context');

  await openPanel(page, 'Map', 'Missions');
  await page.getByRole('button', {name: /Jordaan canal walk/}).first().click();
  await expect(page.locator('.iitc-iris-mission-waypoint-label')).toHaveCount(6);
  const closeMissions = page.getByRole('button', {name: 'Close Missions', exact: true});
  if (await closeMissions.isVisible()) await closeMissions.click();
  await page.waitForFunction(() => !window.__iitcIrisMap?._panAnim?._inProgress && !window.__iitcIrisMapLibre?.isMoving());
  await touch(await point('demo-3'));
  await expect.poll(() => page.evaluate(() => window.mapEvidence.status?.portalDetails?.guid)).toBe('demo-3');
  console.log('PASS physical WebView Missions renders route waypoints and opens the portal');

  trackerFixtureActive = true;
  const parityControls = await openOverlayControls();
  await parityControls.getByRole('checkbox', {name:'Key counts', exact:true}).check();
  await parityControls.getByRole('checkbox', {name:'Ornaments', exact:true}).check();
  await parityControls.getByRole('checkbox', {name:'Artifacts', exact:true}).check();
  await parityControls.getByRole('checkbox', {name:'Tile debug overlay', exact:true}).check();
  await parityControls.getByRole('checkbox', {name:'Resistance player tracker', exact:true}).check();
  await openPanel(page, 'Agent', 'Inventory');
  await page.getByRole('button', {name:'Refresh', exact:true}).click();
  const keyBadgeVisible = () => page.evaluate(async guid => {
    const map = window.__iitcIrisMapLibre;
    if (map) {
      const data = await map.getSource('portal-badges')?.getData();
      const badge = data?.features.find(feature => feature.id === guid && feature.properties.label === 3);
      return Boolean(badge && map.hasImage(badge.properties.icon));
    }
    return Boolean(window.__iitcIrisLayers?.labels.some(layer => layer.options.keyCountLabel === 3));
  }, featuredPortal.guid);
  await expect.poll(keyBadgeVisible).toBe(true);
  await openPanel(page, 'Map', 'Layers');
  const insights = page.locator('details').filter({has:page.locator('summary').filter({hasText:/^Portal insights$/})});
  await insights.locator('summary').click();
  await insights.getByLabel('Map badge').selectOption('links');
  await expect.poll(() => page.evaluate(async () => {
    const map = window.__iitcIrisMapLibre;
    if (map) {
      const data = await map.getSource('portal-badges')?.getData();
      return Boolean(data?.features.some(feature => typeof feature.properties.label === 'string' && feature.properties.label.endsWith('L')));
    }
    return Boolean(window.__iitcIrisLayers?.labels.some(layer => typeof layer.options.keyCountLabel === 'string' && layer.options.keyCountLabel.endsWith('L')));
  })).toBe(true);
  await insights.getByLabel('Portal faction').selectOption('opposing');
  await expect.poll(() => hasPortal(featuredPortal.guid)).toBe(false);
  await insights.getByRole('button', {name:'Reset insights'}).click();
  await expect.poll(() => hasPortal(featuredPortal.guid)).toBe(true);
  await expect.poll(keyBadgeVisible).toBe(true);
  const decorationsVisible = () => page.evaluate(() => {
    if (window.__iitcIrisMapLibre) {
      const images = [...document.querySelectorAll('.iitc-iris-maplibre-portal-decoration')];
      return images.filter(image => image.complete && image.naturalWidth > 0).length === 2;
    }
    return window.__iitcIrisLayers?.ornaments.length === 1 && window.__iitcIrisLayers?.artifacts.length === 1;
  });
  await expect.poll(decorationsVisible).toBe(true);
  await expect.poll(() => page.evaluate(async () => {
    const map = window.__iitcIrisMapLibre;
    return map ? Boolean((await map.getSource('tile-debug')?.getData())?.features.length) : Boolean(window.__iitcIrisLayers?.tiles.length);
  })).toBe(true);
  await expect.poll(() => page.evaluate(() => ({markers: window.mapEvidence.status?.playerTracker?.markers,
    traces: window.mapEvidence.status?.playerTracker?.traces})), {timeout:20000}).toMatchObject({markers:1, traces:1});
  await page.getByRole('button', {name:'Close Layers', exact:true}).click();
  if (mode === 'compare') {
    await openPanel(page, 'System', 'Customize');
    await page.getByRole('combobox', {name:'Map engine'}).selectOption('maplibre');
    await expect.poll(() => page.evaluate(() => !!window.__iitcIrisMapLibre)).toBe(true);
    await page.getByRole('button', {name:'Close Customize', exact:true}).click();
    await expect.poll(decorationsVisible).toBe(true);
  }
  const trackerMarker = page.locator('.iitc-iris-maplibre-player-tracker-marker, .leaflet-marker-icon.iitc-iris-player-tracker-count');
  await trackerMarker.click();
  await expect(page.getByText('2 agents last seen here', {exact:true})).toBeVisible();
  if (await page.locator('.iitc-iris-player-tracker-maplibre-popup').count()) {
    const popupAboveDecorations = await page.locator('.iitc-iris-player-tracker-maplibre-popup .maplibregl-popup-content').evaluate(popup => {
      const rect = popup.getBoundingClientRect();
      const x = rect.x + rect.width / 2;
      const y = rect.y + rect.height / 2;
      const decorations = [...document.querySelectorAll('.iitc-iris-maplibre-portal-decoration')];
      return decorations.length === 2 && decorations.every(decoration => {
        const bounds = decoration.getBoundingClientRect();
        const {translate, pointerEvents} = decoration.style;
        decoration.style.translate = `${x - bounds.x - bounds.width / 2}px ${y - bounds.y - bounds.height / 2}px`;
        decoration.style.pointerEvents = 'auto';
        try {
          const stack = document.elementsFromPoint(x, y);
          return stack.includes(decoration) && stack.includes(popup) && stack.indexOf(popup) < stack.indexOf(decoration);
        } finally {
          decoration.style.translate = translate;
          decoration.style.pointerEvents = pointerEvents;
        }
      });
    });
    expect(popupAboveDecorations).toBe(true);
    console.log('PASS physical WebView player tracker popup paints above overlapping ornaments and artifacts');
  }
  await page.getByRole('button', {name:/ParityScout/}).click();
  const trackerPopup = page.locator('.iitc-iris-player-tracker-popup');
  await expect(trackerPopup.getByRole('row', {name:/Westerkerk/})).toBeVisible();
  await trackerPopup.getByRole('button', {name:featuredPortal.title}).first().click();
  await expect.poll(() => page.evaluate(() => window.mapEvidence.status?.portalDetails?.guid)).toBe(featuredPortal.guid);
  await openPanel(page, 'Portal', 'Details');
  const activity = page.locator('.iitc-iris-portal-activity');
  await activity.locator('summary').first().click();
  await activity.getByRole('button', {name:'Open All COMM', exact:true}).click();
  await expect(page.locator('.iitc-iris-comm-row').filter({hasText:'ParityScout'}).first()).toBeVisible({timeout:15000});
  await openPanel(page, 'Portal', 'Details');
  if (await activity.getAttribute('open') === null) await activity.locator('summary').first().click();
  await expect(activity.getByText('ParityScout', {exact:true}).first()).toBeVisible();
  console.log('PASS physical WebView key counts, Portal Insights, decorations, tile debug, grouped tracker and portal activity');
  if (mode === 'compare') {
    await openPanel(page, 'System', 'Customize');
    await page.getByRole('combobox', {name:'Map engine'}).selectOption('leaflet');
    await expect.poll(() => page.evaluate(() => !!window.__iitcIrisMap)).toBe(true);
  }

  await page.evaluate(() => {
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', {
      value: success => success({coords: {latitude: 52.373, longitude: 4.892, accuracy: 25}}),
    });
  });
  await openPanel(page, 'Map', 'Controls');
  await page.getByRole('button', {name: 'Locate', description: 'Pan to current browser location', exact: true}).click();
  await expect(page.getByText('located +/- 25m', {exact: true})).toBeVisible();
  const expectLocation = async () => {
    await expect(page.locator('#iitc-iris-map .iitc-iris-user-location-pin')).toHaveCount(1);
    await expect.poll(() => page.evaluate(async () => {
      const map = window.__iitcIrisMapLibre;
      if (map) {
        const data = await map.getSource('user-location')?.getData();
        return data?.features[0]?.geometry.type === 'Polygon';
      }
      return window.__iitcIrisLayers?.userLocation.some(layer => layer.getRadius?.() === 25);
    })).toBe(true);
    await expect.poll(() => page.evaluate(() => {
      const {lat, lng} = (window.__iitcIrisMapLibre ?? window.__iitcIrisMap).getCenter();
      return Math.hypot(lat - 52.373, lng - 4.892);
    })).toBeLessThan(0.0001);
  };
  await expectLocation();
  if (mode === 'compare') {
    await openPanel(page, 'System', 'Customize');
    const engine = page.getByRole('combobox', {name: 'Map engine'});
    await engine.selectOption('maplibre');
    await expect.poll(() => page.evaluate(() => !!window.__iitcIrisMapLibre && !window.__iitcIrisMap)).toBe(true);
    await expectLocation();
    await expect.poll(keyBadgeVisible).toBe(true);
    await expect.poll(decorationsVisible).toBe(true);
    await expect.poll(() => page.evaluate(() => window.mapEvidence.status?.playerTracker?.markers)).toBe(1);
    await engine.selectOption('leaflet');
    await expect.poll(() => page.evaluate(() => !!window.__iitcIrisMap && !window.__iitcIrisMapLibre)).toBe(true);
    await expectLocation();
    await expect.poll(keyBadgeVisible).toBe(true);
    await expect.poll(decorationsVisible).toBe(true);
  }
  console.log('PASS physical WebView Locate centers the map and displays its pin and accuracy');
}

try {
  await checkDevice();
} finally {
  try { await device.shell(`am force-stop ${pkg}`); }
  finally { await Promise.all(devices.map(device => device.close())); }
}
