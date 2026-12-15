import {waitForMapFrames, openPanel} from './navigation-fixture.mjs';
import {test, expect} from './smoke-fixtures.mjs';

test.beforeEach(async ({page}) => {

  await page.addInitScript(() => {
    window.panelFixture = {};
    window.__irisRpcHandlers = {getPortalDetails: () => Response.json({result: false})};
    window.addEventListener('message', ({data}) => {
      if (data.type === 'IITC_IRIS_SCORES_STATUS') window.panelFixture.scores = data.scores;
      if (data.type === 'IITC_IRIS_INVENTORY_STATUS') window.panelFixture.inventory = data.inventory;
      if (data.type === 'IITC_IRIS_PASSCODE_STATUS') window.panelFixture.passcode = data.passcode;
      if (data.type === 'IITC_IRIS_AGENT_STATUS') window.panelFixture.agent = data.agent;
    });
  });
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => window.panelFixture.agent?.subscription?.status)).toBe('inactive');
});
test.afterEach(async ({page}) => {
  await waitForMapFrames(page);

});

test('Scores, Inventory/Profile and Passcode panels use their real request workflows', {tag: '@smoke'}, async ({page}) => {
  await page.evaluate(() => {
    const original = window.fetch;
    window.panelFixture.requests = [];
    window.fetch = (url, init) => {
      const endpoint = String(url).split('/').pop();
      const responses = {
        getGameScore: {result: ['300', '100']},
        getRegionScoreDetails: {result: {regionName: 'Fixture region', gameScore: ['30', '10'],
          scoreHistory: [['1', 1, 2]], topAgents: [{nick: 'FixtureAgent', team: 'RESISTANCE'}]}},
        getHasActiveSubscription: {result: true},
        getInventory: {result: [['key', 1, {resource: {resourceType: 'PORTAL_LINK_KEY'},
          portalCoupler: {portalGuid: 'fixture-portal', portalTitle: 'Fixture portal'}}]]},
        redeemReward: {rewards: {ap: '1000', xm: '2000', inventory: [{name: 'XMP Burster', awards: [{count: '3', level: '8'}]}]}},
      };
      if (!(endpoint in responses)) return original(url, init);
      window.panelFixture.requests.push({endpoint, payload: JSON.parse(init.body), csrf: init.headers['X-CSRFToken']});
      return Promise.resolve(Response.json(responses[endpoint]));
    };
  });
  let panel = await openPanel(page, 'Map', 'Regional scores');
  await expect(panel).toContainText('Fixture region');
  await expect(panel).toContainText('FixtureAgent');
  await expect(panel).toContainText('75%');
  panel = await openPanel(page, 'Agent', 'Inventory');
  await expect(panel.getByRole('button', {name: 'Fixture portal'})).toBeVisible();
  await expect(panel).toContainText('C.O.R.E. active');
  await page.evaluate(() => {
    window.postMessage({type: 'IITC_IRIS_RENDER_ENTITIES', entities: {generation: 900, links: [], fields: [], portals: [
      {guid: 'fixture-portal', title: 'Fixture portal', team: 'R', latE6: 52000000, lngE6: 4000000, isPlaceholder: false},
    ]}}, '*');
    window.postMessage({type: 'IITC_IRIS_ZOOM_TO_AND_SHOW_PORTAL', portalGuid: 'fixture-portal',
      portalLat: 52, portalLng: 4, zoom: 16}, '*');
  });
  await expect.poll(() => page.evaluate(() => window.panelFixture.inventory?.portalKeysForSelectedPortal?.total)).toBe(1);
  panel = await openPanel(page, 'Agent', 'Profile');
  await expect(panel.getByLabel('C.O.R.E. active', {exact: true})).toBeVisible();
  const customize = await openPanel(page, 'System', 'Customize');
  const agentPins = customize.getByRole('group', {name: 'Pin default shortcuts'}).getByRole('group', {name: 'Agent', exact: true});
  await agentPins.getByRole('checkbox', {name: 'Passcode', exact: true}).uncheck();
  await openPanel(page, 'Agent', 'Profile');
  const shortcuts = page.locator('.iitc-iris-sheet-tabbar-secondary');
  await expect(shortcuts.getByRole('button', {name: 'Passcode', exact: true})).toHaveCount(0);
  panel = await openPanel(page, 'Agent', 'Passcode');
  await expect(shortcuts.getByRole('button', {name: 'More tools', exact: true})).toHaveClass(/is-active/);
  const passcode = panel.getByPlaceholder('passcode', {exact: true});
  await expect(passcode).toHaveAttribute('enterkeyhint', 'go');
  await passcode.fill(' test\u200bcode ');
  await passcode.press('Enter');
  await expect(panel).toContainText('XMP Burster L8');
  await expect(panel).toContainText('1,000');
  const requests = await page.evaluate(() => window.panelFixture.requests);
  const center = requests.find(request => request.endpoint === 'getRegionScoreDetails').payload;
  expect(center.latE6 / 1e6).toBeCloseTo(52, 4);
  expect(center.lngE6 / 1e6).toBeCloseTo(4, 4);
  expect(requests.find(request => request.endpoint === 'getInventory').payload.lastQueryTimestamp).toBe(0);
  expect(requests.find(request => request.endpoint === 'redeemReward').payload.passcode).toBe('testcode');
  expect(requests.every(request => request.csrf === 'smoke-test' && request.payload.v === 'smoke-test')).toBe(true);
});

test('switching from Passcode to Profile cancels redemption and allows a deliberate retry', async ({page}) => {
  await page.evaluate(() => {
    window.panelFixture.redemptions = [];
    window.__irisRpcHandlers.redeemReward = init => new Promise(resolve => {
      window.panelFixture.redemptions.push({signal: init.signal, finish: ap => resolve(Response.json({rewards: {ap}}))});
    });
  });
  let panel = await openPanel(page, 'Agent', 'Passcode');
  await panel.getByRole('textbox', {name: 'Passcode', exact: true}).fill('example');
  await panel.getByRole('button', {name: 'Redeem', exact: true}).click();
  await expect.poll(() => page.evaluate(() => window.panelFixture.redemptions.length)).toBe(1);
  await openPanel(page, 'Agent', 'Profile');
  await expect.poll(() => page.evaluate(() => window.panelFixture.redemptions[0].signal.aborted)).toBe(true);
  await page.evaluate(() => window.panelFixture.redemptions[0].finish(9999));
  panel = await openPanel(page, 'Agent', 'Passcode');
  await expect(panel.getByRole('alert')).toContainText('Intel may have accepted');
  await expect(panel.getByRole('textbox', {name: 'Passcode', exact: true})).toHaveValue('example');
  expect(await page.evaluate(() => window.panelFixture.redemptions.length)).toBe(1);
  await panel.getByRole('button', {name: 'Redeem', exact: true}).click();
  await expect.poll(() => page.evaluate(() => window.panelFixture.redemptions.length)).toBe(2);
  await page.evaluate(() => window.panelFixture.redemptions[1].finish(42));
  await expect(panel.getByLabel('Passcode rewards')).toContainText('42');
});

test('closing Inventory cancels its response while the shared subscription still updates Profile', async ({page}) => {
  await page.evaluate(() => {
    const original = window.fetch;
    window.panelFixture.held = {};
    window.fetch = (url, init) => {
      const endpoint = String(url).split('/').pop();
      if (!['getHasActiveSubscription', 'getInventory'].includes(endpoint)) return original(url, init);
      if (endpoint === 'getHasActiveSubscription' && window.panelFixture.held[endpoint]) return Promise.resolve(Response.json({result: true}));
      return new Promise(resolve => {
        window.panelFixture.held[endpoint] = {signal: init.signal, finish: value => resolve(Response.json(value))};
      });
    };
  });
  await openPanel(page, 'Agent', 'Inventory');
  await expect.poll(() => page.evaluate(() => Object.keys(window.panelFixture.held))).toEqual(['getHasActiveSubscription']);
  await page.getByRole('button', {name: 'Close Inventory', exact: true}).click();
  await expect.poll(() => page.evaluate(() => ({inventory: Boolean(window.panelFixture.held.getInventory),
    subscription: window.panelFixture.held.getHasActiveSubscription.signal.aborted}))).toEqual({inventory: false, subscription: false});
  await page.evaluate(() => {
    window.panelFixture.held.getHasActiveSubscription.finish({result: true});
  });
  await expect.poll(() => page.evaluate(() => window.panelFixture.agent?.subscription?.status)).toBe('active');
  expect(await page.evaluate(() => window.panelFixture.inventory.status)).toBe('idle');
  let panel = await openPanel(page, 'Agent', 'Profile');
  await expect(panel.getByLabel('C.O.R.E. active', {exact: true})).toBeVisible();
  await openPanel(page, 'Agent', 'Inventory');
  await expect.poll(() => page.evaluate(() => Boolean(window.panelFixture.held.getInventory))).toBe(true);
  await page.getByRole('button', {name: 'Close Inventory', exact: true}).click();
  await expect.poll(() => page.evaluate(() => window.panelFixture.held.getInventory.signal.aborted)).toBe(true);
  await page.evaluate(() => {
    window.panelFixture.held.getInventory.finish({result: []});
    delete window.panelFixture.held.getInventory;
  });
  panel = await openPanel(page, 'Agent', 'Inventory');
  await expect.poll(() => page.evaluate(() => Boolean(window.panelFixture.held.getInventory))).toBe(true);
  await page.evaluate(() => window.panelFixture.held.getInventory.finish({result: [['key', 1,
    {resource: {resourceType: 'PORTAL_LINK_KEY'}, portalCoupler: {portalGuid: 'reopened', portalTitle: 'Reopened portal'}}]]}));
  await expect(panel.getByRole('button', {name: 'Reopened portal'})).toBeVisible();
  await expect(panel.getByRole('button', {name: 'Refresh', exact: true})).toBeEnabled();
});

test('Inventory retries unexpected results, then preserves loaded items without retrying an empty response', async ({page}) => {
  await page.evaluate(() => {
    const original = window.fetch;
    window.panelFixture.calls = 0;
    window.panelFixture.mode = 'recover';
    window.fetch = (url, init) => {
      const endpoint = String(url).split('/').pop();
      if (endpoint === 'getHasActiveSubscription') return Promise.resolve(Response.json({result: true}));
      if (endpoint !== 'getInventory') return original(url, init);
      window.panelFixture.calls++;
      if (window.panelFixture.mode === 'http') return Promise.resolve(Response.json({result: []}, {status: 503}));
      if (window.panelFixture.mode === 'empty') return Promise.resolve(Response.json({result: []}));
      if (window.panelFixture.calls === 1) return Promise.resolve(Response.json({result: false}));
      if (window.panelFixture.calls === 2) return Promise.resolve(Response.json({}));
      return Promise.resolve(Response.json({result: [['key', 1, {resource: {resourceType: 'PORTAL_LINK_KEY'},
        portalCoupler: {portalGuid: 'retained', portalTitle: 'Retained portal'}}]]}));
    };
  });
  const panel = await openPanel(page, 'Agent', 'Inventory');
  await expect(panel).toContainText('Retrying');
  await expect(panel.getByRole('button', {name: 'Retained portal'})).toBeVisible();
  expect(await page.evaluate(() => window.panelFixture.calls)).toBe(3);
  await page.evaluate(() => {window.panelFixture.mode = 'http';});
  await panel.getByRole('button', {name: 'Refresh', exact: true}).click();
  await expect(panel.getByRole('alert')).toContainText('HTTP 503');
  await expect(panel.getByRole('alert')).toContainText('Showing previously loaded inventory');
  await expect(panel.getByRole('button', {name: 'Retained portal'})).toBeVisible();
  await page.evaluate(() => {window.panelFixture.mode = 'empty';});
  await panel.getByRole('button', {name: 'Refresh', exact: true}).click();
  await expect(panel.getByRole('alert')).toContainText('Wait a few minutes');
  await expect(panel.getByRole('button', {name: 'Retained portal'})).toBeVisible();
  await expect(panel.getByRole('button', {name: 'Refresh', exact: true})).toBeEnabled();
  await page.waitForTimeout(1100);
  expect(await page.evaluate(() => window.panelFixture.calls)).toBe(5);
});

test('Inventory distinguishes malformed responses from an empty response on first load', async ({page}) => {
  await page.evaluate(() => {
    const original = window.fetch;
    window.panelFixture.mode = 'invalid';
    window.panelFixture.calls = 0;
    window.fetch = (url, init) => {
      if (String(url).endsWith('/getInventory')) {
        window.panelFixture.calls++;
        return Promise.resolve(Response.json(window.panelFixture.mode === 'invalid' ? {} : {result: []}));
      }
      if (String(url).endsWith('/getHasActiveSubscription')) return Promise.resolve(Response.json({result: true}));
      return original(url, init);
    };
  });
  const panel = await openPanel(page, 'Agent', 'Inventory');
  await expect(panel.getByRole('alert')).toContainText('unexpected inventory response');
  expect(await page.evaluate(() => window.panelFixture.inventory.status)).toBe('error');
  await page.evaluate(() => {window.panelFixture.mode = 'empty';});
  await panel.getByRole('button', {name: 'Refresh', exact: true}).click();
  await expect(panel).toContainText('Wait a few minutes');
  await expect(panel).toContainText('C.O.R.E. active');
  expect(await page.evaluate(() => window.panelFixture.inventory.status)).toBe('empty');
  expect(await page.evaluate(() => window.panelFixture.calls)).toBe(4);
});

test('COMM channels, older history and sending use the shared authenticated runtime', async ({page}) => {
  await page.evaluate(() => {
    const original = window.fetch;
    window.panelFixture.commRequests = [];
    window.fetch = (url, init) => {
      const endpoint = String(url).split('/').pop();
      if (!['getPlexts', 'sendPlext'].includes(endpoint)) return original(url, init);
      const payload = JSON.parse(init.body);
      window.panelFixture.commRequests.push({endpoint, payload});
      if (endpoint === 'sendPlext') return Promise.resolve(Response.json({result: true}));
      const older = payload.maxTimestampMs > 0;
      return Promise.resolve(Response.json({result: [[`${payload.tab}-${older ? 'old' : 'new'}`, older ? 1000 : 2000,
        {plext: {text: `${payload.tab} ${older ? 'older' : 'current'} message`, categories: 1,
          team: 'RESISTANCE', plextType: 'PLAYER_GENERATED', markup: [
            ['SENDER', {plain: 'FixtureAgent: ', team: 'RESISTANCE'}],
            ['TEXT', {plain: `${payload.tab} ${older ? 'older' : 'current'} message`}],
          ]}}]]}));
    };
  });
  await page.locator('.iitc-iris-sheet-tabbar-primary').getByRole('button', {name: 'COMM', exact: true}).click();
  const panel = page.locator('aside:visible');
  await expect(panel).toContainText('all current message');
  await panel.getByRole('button', {name: 'Older', exact: true}).click();
  await expect(panel).toContainText('all older message');
  await panel.getByRole('tab', {name: 'Faction', exact: true}).click();
  await expect(panel).toContainText('faction current message');
  await panel.getByPlaceholder('tell faction:').fill('fixture send');
  await panel.getByRole('button', {name: 'Send', exact: true}).click();
  await expect(panel.getByPlaceholder('tell faction:')).toBeEnabled();
  await expect(panel.getByPlaceholder('tell faction:')).toHaveValue('');
  await expect.poll(() => page.evaluate(() => window.panelFixture.commRequests.filter(r => r.endpoint === 'getPlexts' && r.payload.tab === 'faction').length)).toBeGreaterThanOrEqual(2);
  await expect.poll(() => page.evaluate(() => window.panelFixture.commRequests.filter(r => r.endpoint === 'sendPlext').length)).toBe(1);
  await panel.getByRole('tab', {name: 'Alerts', exact: true}).click();
  await expect(panel.getByPlaceholder("can't send to alerts")).toBeDisabled();
  await expect(panel).toContainText('alerts current message');
  const requests = await page.evaluate(() => window.panelFixture.commRequests);
  expect(requests.find(r => r.payload.maxTimestampMs > 0).payload).toMatchObject({tab: 'all', maxTimestampMs: 2000,
    plextContinuationGuid: 'all-new'});
  expect(requests.find(r => r.endpoint === 'sendPlext').payload).toMatchObject({tab: 'faction', message: 'fixture send', v: 'smoke-test'});
});
