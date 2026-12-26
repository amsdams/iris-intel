import {execFile, spawnSync} from 'node:child_process';
import {copyFile, mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {homedir, tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs, promisify} from 'node:util';
import {_android, chromium, expect} from '@playwright/test';
import {openPanel, waitForMapFrames} from '../tests/browser/navigation-fixture.mjs';
import {buildWeb} from './web-build.mjs';
import {demoTime, featuredPortal, fixtureAppId, intelPage, intelResponses, missionBadge, missionMetrics, photoPath, portalCount}
  from './screenshot-fixture.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'apps/iitc-iris/dist');
const apk = join(root, 'apps/android/app/build/outputs/apk/debug/app-debug.apk');
const run = promisify(execFile);
const appId = 'io.github.amsdams.iris';
const browserOrigin = 'http://127.0.0.1:6973';
const androidOrigin = 'https://intel.ingress.com';
const menuName = 'app-menu';
const shots = [
  {name: 'intel-map', theme: 'dark'},
  {name: 'portal-details', theme: 'light', menu: 'Portal', panel: 'Details'},
  {name: 'comm-activity', theme: 'dark', menu: 'COMM'},
  {name: 'inventory', theme: 'light', menu: 'Agent', panel: 'Inventory'},
  {name: 'missions', theme: 'dark', menu: 'Map', panel: 'Missions'},
  {name: 'regional-scores', theme: 'light', menu: 'Map', panel: 'Regional scores'},
  {name: 'layers', theme: 'dark', menu: 'Map', panel: 'Layers'},
  {name: 'agent-profile', theme: 'light', menu: 'Agent', panel: 'Profile'},
  {name: 'passcode', theme: 'dark', menu: 'Agent', panel: 'Passcode'},
  {name: 'system-appearance', theme: 'light', menu: 'System', panel: 'Appearance'},
  {name: 'system-diagnostics', theme: 'dark', menu: 'System', panel: 'Diagnostics'},
  {name: menuName, theme: 'dark'},
];
const mapLibreShots = [
  {name: 'maplibre-map', theme: 'dark'},
  {name: 'maplibre-portal', theme: 'light', menu: 'Portal', panel: 'Details'},
  {name: 'maplibre-engine', theme: 'dark', menu: 'System', panel: 'Customize'},
  {name: 'maplibre-transit', theme: 'dark', basemap: 'Transit Dark', center: [4.9006, 52.38], layers: ['transit-rail', 'transit-ferry']},
  {name: 'maplibre-explore', theme: 'light', basemap: 'Explore', center: [4.887, 52.373], layers: ['explore-paths', 'explore-landmarks']},
];

const {values} = parseArgs({options: {
  android: {type: 'string'}, 'android-map-fixture': {type: 'string'}, apk: {type: 'string'}, out: {type: 'string'},
  shot: {type: 'string', multiple: true}, help: {type: 'boolean'},
}});
if (values.help) {
  console.log('npm run screenshots -- [--android emulator-5554 [--apk debug.apk]] [--shot name] [--out directory]');
  console.log('npm run screenshots -- --android-map-fixture SERIAL [--shot name] [--out directory]');
  console.log('Screens: ' + shots.map(shot => shot.name).join(', '));
  console.log('MapLibre screenshots: ' + mapLibreShots.map(shot => shot.name).join(', '));
  process.exit(0);
}
if (values.android !== undefined && !/^emulator-\d+$/.test(values.android)) {
  throw new Error('--android requires the serial of a dedicated local emulator, such as emulator-5554.');
}
if (values.apk && !values.android) throw new Error('--apk requires --android.');
const mapFixtureSerial = values['android-map-fixture'];
if (mapFixtureSerial && values.android) throw new Error('Choose either --android or --android-map-fixture.');
const available = mapFixtureSerial ? mapLibreShots : shots;
for (const name of values.shot ?? []) {
  if (!available.some(shot => shot.name === name) || (name === menuName && !values.android)) {
    throw new Error(`Unknown screenshot for the selected platforms: ${name}. See --help.`);
  }
}
const selected = available.filter(shot => !values.shot || values.shot.includes(shot.name));
const output = values.out ? resolve(values.out) : join(root, 'site/screenshots');

const assets = new Map();
function externalAsset(url) {
  if (!assets.has(url)) {
    // Use host networking for both capture hosts. The dedicated emulator can stay offline.
    const overrides = (process.env.IRIS_SCREENSHOT_CURL_RESOLVE ?? '').split(',').filter(Boolean);
    const args = overrides.flatMap(entry => ['--resolve', entry]);
    assets.set(url, run('curl', ['--fail', '--silent', '--show-error', '--location', '--compressed',
      '--user-agent', 'IRIS screenshot capture (https://github.com/amsdams/iris-intel)',
      '--max-time', '20', '--write-out', '%{stderr}%{content_type}', ...args, url],
    {encoding: 'buffer', maxBuffer: 10 * 1024 * 1024})
      .then(({stdout, stderr}) => ({body: stdout, contentType: stderr.toString().trim(),
        headers: {'access-control-allow-origin': '*'}})));
  }
  return assets.get(url);
}

async function capturePage(page, android, list, takeScreenshot, stage, mapFixture = false) {
  const origin = android ? androidOrigin : browserOrigin;
  const responses = intelResponses(origin);
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  await page.clock.setFixedTime(new Date(demoTime));
  if (mapFixture) {
    await page.addInitScript(() => {
      localStorage.removeItem('iitc-iris:layer-settings');
      localStorage.removeItem('plugin-draw-tools-layer');
      localStorage.removeItem('iitc-iris:map-engine');
    });
  }
  await page.addInitScript(() => {
    globalThis.addEventListener('message', ({data}) => {
      if (data.type === 'IITC_IRIS_ENTITY_STATUS' && data.portalDetails) globalThis.previewPortal = data.portalDetails;
    });
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const {pathname} = url;
    try {
      if (url.origin === origin) {
        if (pathname === '/') {
          const shot = list.find(candidate => candidate.name === url.searchParams.get('preview'));
          if (shot) return await route.fulfill({contentType: 'text/html; charset=utf-8', body: intelPage(shot, android)});
        }
        if (pathname === '/favicon.ico') return await route.fulfill({status: 204});
        if (pathname === photoPath) {
          return await route.fulfill({path: join(root, 'scripts/screenshot-fixtures/westerkerk.jpg')});
        }
        if (pathname === '/__iris_preview__/canal-walk.svg') {
          return await route.fulfill({contentType: 'image/svg+xml', body: missionBadge});
        }
        const rpc = pathname.match(/^\/r\/([a-zA-Z]+)$/)?.[1];
        if (rpc && Object.hasOwn(responses, rpc)) {
          return await route.fulfill({json: {result: responses[rpc](route.request().postDataJSON() ?? {})}});
        }
        if (android && pathname.startsWith('/__iris_android__/')) return await route.continue();
        if (!android && /^\/(content\.js|page-map-runtime\.js|(?:leaflet|maplibre)-runtime\.js|maplibre-worker\.cjs|iitc-iris\.css|leaflet\.css|images\/[a-z0-9-]+\.png)$/.test(pathname)) {
          return await route.fulfill({path: join(dist, pathname)});
        }
      }
      if (url.origin === 'https://tiles.openfreemap.org') {
        if (mapFixture) return await route.continue();
        return await route.fulfill(await externalAsset(url.href));
      }
      if (mapFixture && url.origin === 'https://tile.openstreetmap.org') return await route.continue();
      const metric = pathname.match(/^\/ingress\.com\/img\/tm_icons\/([a-z]+\.png)$/)?.[1];
      if (url.origin === 'https://commondatastorage.googleapis.com' && Object.hasOwn(missionMetrics, metric)) {
        return await route.fulfill({contentType: 'image/svg+xml',
          body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#669ba7" stroke-width="2">${missionMetrics[metric]}</svg>`});
      }
      throw new Error(`Unexpected request: ${url.origin}${pathname}`);
    } catch (error) {
      if (!route.request().failure()) failures.push(error.message);
      await route.abort().catch(() => {});
    }
  });

  const files = [];
  for (const shot of list) {
    console.log(`Capturing ${android ? 'Android' : 'browser'} ${shot.name}`);
    await page.goto(`${origin}/?preview=${shot.name}`);
    await expect.poll(() => page.evaluate(() => globalThis.__iitcIrisLayers?.entityLayerIndex.portals.size),
      {timeout: 20_000}).toBe(portalCount);
    if (mapFixture) await showMapLibrePanel(page, shot);
    else await showPanel(page, shot, android);
    await expect.poll(() => page.evaluate(() => {
      const mapLibre = globalThis.__iitcIrisMapLibre;
      if (mapLibre) return mapLibre.loaded() && mapLibre.areTilesLoaded() && Boolean(mapLibre.getLayer('portals')) &&
        Object.values(mapLibre.getStyle().sources).some(source => source.type === 'vector');
      let ready = false;
      globalThis.__iitcIrisMap.eachLayer(layer => {
        const vectorMap = layer.getMaplibreMap?.();
        if (vectorMap?.loaded() && vectorMap.areTilesLoaded()) ready = true;
      });
      return ready;
    }), {timeout: 20_000, message: 'OpenFreeMap viewport should finish rendering'}).toBe(true);
    await page.evaluate(() => globalThis.document.fonts.ready);
    await waitForMapFrames(page);
    expect(failures, 'Unexpected requests or browser errors').toEqual([]);

    const androidNames = {'intel-map': 'map', 'system-appearance': 'appearance'};
    const name = android ? `android-${androidNames[shot.name] ?? shot.name}` : shot.name;
    const capture = await takeScreenshot(shot);
    const {png, crop} = Buffer.isBuffer(capture) ? {png: capture} : capture;
    const width = 828;
    if (png.length < 24 || png.toString('hex', 0, 8) !== '89504e470d0a1a0a') throw new Error(`${name} is not a PNG screenshot.`);
    const height = crop ? Math.round(width * crop.height / crop.width) : android ? 1656 : 1688;
    if (!crop && png.readUInt32BE(16) * height !== png.readUInt32BE(20) * width) {
      const expected = android ? '1080 × 2160 emulator display' : '414 × 844 browser viewport';
      throw new Error(`${name} has an unexpected aspect ratio. Use the ${expected}.`);
    }
    const source = join(stage, `${name}.png`);
    const file = `${name}.webp`;
    await writeFile(source, png);
    const cropArgs = crop ? ['-crop', ...[crop.x, crop.y, crop.width, crop.height].map(String)] : [];
    await run('cwebp', ['-quiet', '-q', '88', '-m', '6', '-sharp_yuv', ...cropArgs, '-resize', String(width), String(height),
      source, '-o', join(stage, file)]);
    files.push(file);
  }
  return files;
}

async function showMapLibrePanel(page, shot) {
  await openPanel(page, 'System', 'Customize');
  await page.getByRole('combobox', {name: 'Map engine'}).selectOption('maplibre');
  await expect.poll(() => page.evaluate(() => !!globalThis.__iitcIrisMapLibre && !globalThis.__iitcIrisMap)).toBe(true);
  await openPanel(page, 'System', 'Appearance');
  await page.getByRole('button', {
    name: shot.basemap ?? (shot.theme === 'light' ? 'OpenFreeMap Light' : 'OpenFreeMap Dark'), exact: true,
  }).click();
  await page.getByRole('button', {name: 'Close appearance', exact: true}).click();

  if (shot.center) {
    await page.evaluate(center => globalThis.__iitcIrisMapLibre.jumpTo({center, zoom: 15}), shot.center);
    await expect.poll(() => page.evaluate(ids => {
      const map = globalThis.__iitcIrisMapLibre;
      return ids.every(id => map.getLayer(id) && map.queryRenderedFeatures({layers: [id]}).length);
    }, shot.layers)).toBe(true);
  } else if (shot.name === 'maplibre-map') {
    await openPanel(page, 'Map', 'Layers');
    await page.locator('summary').filter({hasText: /^Detail overlays$/}).click();
    await page.getByRole('checkbox', {name: 'Level labels', exact: true}).check();
    await page.getByRole('button', {name: 'Close Layers', exact: true}).click();
    await expect.poll(() => page.evaluate(() => {
      const map = globalThis.__iitcIrisMapLibre;
      return Boolean(map?.getLayer('level-labels') && map.queryRenderedFeatures({layers: ['level-labels']}).length);
    })).toBe(true);
  } else if (shot.name === 'maplibre-portal') {
    await showPanel(page, {...shot, name: 'portal-details'}, true);
  } else {
    const panel = await openPanel(page, shot.menu, shot.panel);
    await expect(panel.getByRole('combobox', {name: 'Map engine'})).toHaveValue('maplibre');
    await panel.getByRole('combobox', {name: 'Map engine'}).scrollIntoViewIfNeeded();
  }
}

async function showPanel(page, shot, android) {
  if (['portal-details', 'inventory'].includes(shot.name)) {
    await page.evaluate(portalGuid => globalThis.postMessage({type: 'IITC_IRIS_ZOOM_TO_AND_SHOW_PORTAL', portalGuid}, '*'),
      featuredPortal.guid);
    await expect.poll(() => page.evaluate(() => globalThis.previewPortal?.status)).toBe('ready');
  }
  if (!shot.menu) return;
  const panel = await openPanel(page, shot.menu, shot.panel);
  switch (shot.name) {
    case 'portal-details':
      await expect(panel).toContainText(featuredPortal.title);
      await page.evaluate(() => globalThis.postMessage({type: 'IITC_IRIS_REQUEST_INVENTORY'}, '*'));
      await expect(panel).not.toContainText('Unknown');
      if (!android) {
        await expect.poll(() => panel.locator('img').first().evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
      }
      break;
    case 'comm-activity':
      await expect(panel.locator('.iitc-iris-comm-row')).toHaveCount(4);
      if (android) await panel.getByRole('button', {name: 'Expand', exact: true}).click();
      break;
    case 'inventory': {
      const keys = panel.getByLabel('Selected portal keys');
      await expect(keys).toContainText('3 selected keys');
      await keys.locator('summary').click();
      break;
    }
    case 'missions': {
      const mission = panel.getByRole('button', {name: /Jordaan canal walk/});
      await expect(mission).toBeVisible();
      if (!android) {
        await mission.click();
        await expect(panel.locator('.iitc-iris-mission-metrics')).toContainText('waypoints');
      }
      break;
    }
    case 'regional-scores': {
      await expect(panel).toContainText('Amsterdam demo cell');
      await panel.locator('summary').filter({hasText: /^Checkpoint history$/}).click();
      const chart = panel.getByRole('img', {name: 'Regional checkpoint MU history'});
      await expect(chart).toBeVisible();
      await panel.getByRole('button', {name: 'Expand', exact: true}).click();
      if (android) await chart.scrollIntoViewIfNeeded();
      break;
    }
    case 'layers':
      await expect(panel.getByRole('group', {name: 'Portal level filters'})).toBeVisible();
      break;
    case 'agent-profile':
      await expect(panel.getByRole('progressbar', {name: 'XM capacity'})).toHaveAttribute('aria-valuenow', '76');
      break;
    case 'passcode':
      await expect(panel.getByLabel('Passcode', {exact: true})).toHaveValue('');
      break;
    case 'system-appearance':
      await expect(panel.getByRole('button', {name: 'Larger', exact: true})).toBeVisible();
      break;
    case 'system-diagnostics':
      await panel.locator('summary').filter({hasText: /^Panel details$/}).click();
      break;
  }
}

async function browserScreenshots(stage) {
  const list = selected.filter(shot => shot.name !== menuName);
  if (!list.length) return [];
  buildWeb();
  const executablePath = process.env.IRIS_SCREENSHOT_CHROME;
  const args = JSON.parse(process.env.IRIS_SCREENSHOT_CHROME_ARGS ?? '[]');
  const browser = await chromium.launch(executablePath ? {executablePath, args} : {channel: 'chrome', args});
  try {
    const page = await browser.newPage({viewport: {width: 414, height: 844}, deviceScaleFactor: 2,
      isMobile: true, hasTouch: true, locale: 'en-GB', timezoneId: 'Europe/Amsterdam'});
    return await capturePage(page, false, list, () => page.screenshot({animations: 'disabled'}), stage);
  } finally {
    await browser.close();
  }
}

async function androidScreenshots(stage, reuseWebBuild) {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT
    || (process.platform === 'darwin' ? join(homedir(), 'Library/Android/sdk') : '');
  const adb = sdk ? join(sdk, 'platform-tools', 'adb') : 'adb';
  await run(adb, ['start-server'], {timeout: 15_000});
  const devices = await _android.devices();
  const device = devices.find(candidate => candidate.serial() === values.android);
  await Promise.all(devices.filter(candidate => candidate !== device).map(candidate => candidate.close()));
  if (!device) throw new Error(`Start the dedicated screenshot emulator (${values.android}) and wait for it to boot.`);
  try {
    if (!values.apk) {
      const env = {...process.env, IRIS_REUSE_WEB_BUILD: reuseWebBuild ? '1' : '0'};
      const result = spawnSync(process.execPath, ['scripts/android.mjs', ':app:assembleDebug'], {cwd: root, stdio: 'inherit', env});
      if (result.error) throw result.error;
      if (result.status !== 0) throw new Error('Android debug build failed.');
    }
    await run(adb, ['-s', values.android, 'install', '-r', values.apk ? resolve(values.apk) : apk], {timeout: 60_000});
    await device.shell(`am force-stop ${appId}`);
    await device.shell(`am start -n ${appId}/.MainActivity`);
    const webView = await device.webView({pkg: appId}, {timeout: 20_000});
    const page = await webView.page();
    return await capturePage(page, true, selected, async shot => {
      if (shot.name === menuName) {
        const hierarchy = await device.shell('uiautomator dump /dev/tty');
        const bounds = hierarchy.toString().match(/<node(?=[^>]*\btext="App")[^>]+\bbounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
        if (!bounds) throw new Error('Android App button is missing. Use an English-language emulator.');
        const [left, top, right, bottom] = bounds.slice(1).map(Number);
        await device.shell(`input tap ${Math.round((left + right) / 2)} ${Math.round((top + bottom) / 2)}`);
        const menu = await device.shell('uiautomator dump /dev/tty');
        expect(menu.toString()).toContain('Check for updates');
      }
      return device.screenshot();
    }, stage);
  } finally {
    // Leave the dedicated emulator running, with the fixture no longer open.
    try { await device.shell(`am force-stop ${appId}`); }
    finally { await device.close(); }
  }
}

async function mapLibreScreenshots(stage, serial) {
  const devices = await _android.devices();
  const device = devices.find(candidate => candidate.serial() === serial);
  let started = false;
  try {
    if (!device) throw new Error(`Connect and authorize the Android device ${serial}.`);
    const packages = await device.shell(`pm list packages --user 0 ${fixtureAppId}`);
    if (!packages.toString().split(/\r?\n/).includes(`package:${fixtureAppId}`)) {
      throw new Error('Install the Android map comparison fixture APK first.');
    }
    const windows = await device.shell('dumpsys window');
    if (/isKeyguardShowing=true/.test(windows.toString())) throw new Error('Unlock the Android device for screenshot capture.');
    await device.shell(`am force-stop ${fixtureAppId}`);
    await device.shell(`am start -n ${fixtureAppId}/${appId}.MainActivity`);
    started = true;
    const webView = await device.webView({pkg: fixtureAppId}, {timeout: 20_000});
    const page = await webView.page();
    return await capturePage(page, true, selected, async () => {
      // Android WebView screenshots of the page alone can omit its WebGL surface.
      const hierarchy = await device.shell('uiautomator dump /dev/tty');
      const nodes = hierarchy.toString().match(/<node(?=[^>]*\bclass="android\.webkit\.WebView")[^>]*>/g);
      const fixtureNode = nodes?.find(node => node.includes(` package="${fixtureAppId}"`));
      const bounds = fixtureNode?.match(/\bbounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
      if (!bounds) throw new Error('Could not find the fixture WebView in the Android window.');
      const [left, top, right, bottom] = bounds.slice(1).map(Number);
      return {png: await device.screenshot(), crop: {x: left, y: top, width: right - left, height: bottom - top}};
    }, stage, true);
  } finally {
    try { if (started) await device.shell(`am force-stop ${fixtureAppId}`); }
    finally { await Promise.all(devices.map(candidate => candidate.close())); }
  }
}

const stage = await mkdtemp(join(tmpdir(), 'iris-screenshots-'));
try {
  await run('cwebp', ['-version']);
  const files = mapFixtureSerial ? await mapLibreScreenshots(stage, mapFixtureSerial) : await browserScreenshots(stage);
  if (values.android) files.push(...await androidScreenshots(stage, files.length > 0));
  await mkdir(output, {recursive: true});
  for (const file of files) await copyFile(join(stage, file), join(output, file));
  console.log(`Saved ${files.length} screenshots to ${output}`);
} finally {
  await rm(stage, {recursive: true, force: true});
}
