import {test, expect} from './smoke-fixtures.mjs';
import {openPanel} from './navigation-fixture.mjs';

test('System About checks for extension updates on request and can retry a failure', {tag: '@smoke'}, async ({page, context}) => {
  let checks = 0;
  const commit = 'a'.repeat(40);
  const api = 'https://api.github.com/repos/amsdams/iris-intel';
  const headers = {'Access-Control-Allow-Origin': '*'};
  await context.route(`${api}/git/ref/tags/latest`, async route => {
    checks += 1;
    if (checks === 1) return route.fulfill({status: 503, headers});
    return route.fulfill({headers, json: {ref: 'refs/tags/latest', object: {type: 'commit', sha: commit}}});
  });
  await context.route(`${api}/releases/tags/iris-build-${commit}`, route => {
    return route.fulfill({headers, json: {body: '<!-- iris-browser-build: 0.6.1 123 -->', assets: [
      {name: 'iitc-iris-chrome.zip', state: 'uploaded'}, {name: 'iitc-iris-firefox.xpi', state: 'uploaded'},
    ]}});
  });
  await page.goto('/');
  await page.evaluate(() => {
    window.chrome ??= {};
    window.chrome.runtime = {getManifest: () => ({version: '0.6.1', version_name: '0.6.1 (build 122)'})};
  });
  await openPanel(page, 'System', 'About');
  const about = page.getByRole('complementary', {name: 'About IRIS'});
  const check = about.getByRole('button', {name: 'Check for updates'});
  await expect(about.getByText('Extension version 0.6.1 (build 122)')).toBeVisible();
  await expect(check).toBeEnabled();
  expect(checks).toBe(0);
  await check.click();
  await expect(about.getByRole('status')).toContainText('Could not check for updates.');
  await check.click();
  await expect(about.getByRole('status')).toContainText('Browser update available: 0.6.1 (build 123).');
  await expect(about.getByRole('link', {name: 'Open release'})).toHaveAttribute('href',
    `https://github.com/amsdams/iris-intel/releases/tag/iris-build-${commit}`);
  await expect(about.getByRole('link', {name: 'Releases'})).toHaveAttribute('href', 'https://github.com/amsdams/iris-intel/releases/tag/latest');
  expect(checks).toBe(2);
});

test('System About shows the installed APK version and links to the native update action', async ({page}) => {
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => Boolean(window.__iitcIrisMap))).toBe(true);
  await page.evaluate(() => {
    const host = document.querySelector('meta[name="iitc-iris-asset-base"]');
    host.content = 'https://intel.ingress.com/__iris_android__/';
    host.dataset.irisAndroidVersion = '0.6.1-alpha+abcdef0';
  });
  await openPanel(page, 'System', 'About');
  const about = page.getByRole('complementary', {name: 'About IRIS'});
  await expect(about.getByText('Android version 0.6.1-alpha+abcdef0')).toBeVisible();
  await expect(about.getByRole('link', {name: 'Check for updates'})).toHaveAttribute('href',
    'https://intel.ingress.com/__iris_android__/check-for-updates');
});
