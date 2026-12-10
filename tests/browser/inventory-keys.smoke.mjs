import {openPanel} from './navigation-fixture.mjs';
import {test, expect} from './smoke-fixtures.mjs';

test('Inventory searches beyond the first page of keys and jumps to an unloaded portal', {tag: '@smoke'}, async ({page}) => {
  await page.addInitScript(() => {
    const keys = Array.from({length: 28}, (_, index) => [`key-${index}`, 1, {resource: {resourceType: 'PORTAL_LINK_KEY'},
      portalCoupler: {portalGuid: `loaded-key-${index}`, portalTitle: `City portal ${index}`}}]);
    keys.push(['west-key', 1, {resource: {resourceType: 'PORTAL_LINK_KEY'}, portalCoupler: {
      portalGuid: 'west-unloaded', portalTitle: 'West fixture', portalLocation: '031c8240,ffbe6320',
    }}]);
    window.__irisRpcHandlers = {
      getHasActiveSubscription: () => Response.json({result: true}),
      getInventory: () => Response.json({result: keys}),
    };
  });
  await page.goto('/');
  const panel = await openPanel(page, 'Agent', 'Inventory');
  const keys = panel.getByRole('region', {name: 'Portal keys'});
  const search = keys.getByRole('searchbox', {name: 'Search portal keys'});
  await expect(keys.getByRole('status')).toHaveText('29 portals');
  await expect(keys.getByRole('button', {name: /West fixture/})).toHaveCount(0);
  await keys.getByLabel('Sort keys').selectOption('distance');
  await expect(keys.getByRole('button').first()).toContainText('West fixture');
  await expect(keys.getByRole('button').first()).toContainText('1 loose · 0 in capsules');
  await expect(keys.getByRole('button', {name: /City portal 0/})).toContainText('Distance unknown');
  await keys.getByLabel('Sort keys').selectOption('count');
  await keys.getByRole('button', {name: 'Show more portals'}).click();
  await expect(keys.getByRole('button', {name: /West fixture/})).toBeVisible();
  await search.fill('absent');
  await expect(keys.getByRole('status')).toHaveText('No matching portals');
  await search.fill('  WEST FIX  ');
  await expect(keys.getByRole('status')).toHaveText('1 portal');
  await keys.getByRole('button', {name: /West fixture/}).click();
  await expect.poll(() => page.evaluate(() => {
    const {lat, lng} = window.__iitcIrisMap.getCenter();
    return [Math.round(lat * 1_000_000), Math.round(lng * 1_000_000)];
  })).toEqual([52_200_000, -4_300_000]);
  expect(await page.evaluate(() => window.__irisRpcCalls.filter(name => name === 'getInventory').length)).toBe(1);
});
