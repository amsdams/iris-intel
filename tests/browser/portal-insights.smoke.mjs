import {test, expect, entities, render, counts} from './entity-fixture.mjs';

test('portal insight badges and filters follow loaded links without hiding links or fields @smoke', async ({page}) => {
  const withEndpoints = {...entities, generation: 901,
    links: [{...entities.links[0], oGuid: 'res', dGuid: 'enl'}]};
  await render(page, withEndpoints);
  const insights = page.locator('summary').filter({hasText: /^Portal insights$/});
  if (!await insights.isVisible()) {
    await page.locator('.iitc-iris-sheet-tabbar-secondary').getByRole('button', {name: 'Layers', exact: true}).click();
  }
  await expect.poll(() => insights.evaluate(summary => summary.parentElement.previousElementSibling.querySelector('summary').textContent))
    .toBe('Detail overlays');
  await insights.click();
  const badge = page.getByLabel('Map badge');
  await expect(badge).toHaveValue('off');
  await badge.selectOption('links');
  await page.getByLabel('Count links').selectOption('incoming');
  await page.getByLabel('Minimum links').selectOption('1');
  const insightBadges = () => page.evaluate(() => window.__iitcIrisLayers.labels
    .map(layer => layer.options.keyCountLabel).filter(label => typeof label === 'string'));
  const visiblePortalGuids = () => page.evaluate(() => {
    const layers = window.__iitcIrisLayers;
    return [...layers.entityLayerIndex.portals]
      .filter(([, markers]) => markers.some(marker => layers.coreLayerGroups.portals.hasLayer(marker)))
      .map(([guid]) => guid);
  });
  await expect.poll(insightBadges).toEqual(['1↓']);
  await expect.poll(() => counts(page)).toEqual([1, 1, 1]);
  await expect.poll(visiblePortalGuids).toEqual(['enl']);

  await render(page, {...withEndpoints, generation: 902,
    links: [{...withEndpoints.links[0], oGuid: 'enl', dGuid: 'res',
      oLatE6: 52001000, oLngE6: 4001000, dLatE6: 52000000, dLngE6: 4000000}]});
  await expect.poll(visiblePortalGuids).toEqual(['res']);
  await expect.poll(insightBadges).toEqual(['1↓']);

  await page.getByRole('button', {name: 'Close Layers', exact: true}).click();
  const filters = page.getByRole('group', {name: 'Active map filters'});
  await filters.getByRole('button', {name: 'Show all map data'}).click();
  await expect(filters).toHaveCount(0);
  await expect.poll(() => counts(page)).toEqual([3, 1, 1]);
  await expect.poll(insightBadges).toEqual(['1↓']);

  await page.evaluate(() => Object.assign(window.PLAYER ??= {}, {nickname: 'Tester', team: 'RESISTANCE'}));
  await render(page, {...withEndpoints, generation: 903,
    fields: [{...entities.fields[0], points: entities.fields[0].points.map((point, index) =>
      ({...point, guid: ['res', 'enl', 'neutral'][index]}))}],
    portals: withEndpoints.portals.map(portal => ({...portal, resCount: 6}))});
  await page.locator('.iitc-iris-sheet-tabbar-secondary').getByRole('button', {name: 'Layers', exact: true}).click();
  await insights.click();
  await badge.selectOption({label: 'Friendly deploy AP'});
  await expect.poll(insightBadges).toEqual(['500 AP']);
  await expect.poll(() => counts(page)).toEqual([3, 1, 1]);

  await badge.selectOption({label: 'Attack + capture AP'});
  const targets = page.getByRole('combobox', {name: 'Portal faction', exact: true});
  await expect(targets).toHaveValue('all');
  await expect.poll(insightBadges).toHaveLength(2);
  await targets.selectOption({label: 'Opposing faction and Machina'});
  await expect.poll(visiblePortalGuids).toEqual(['enl']);
  await expect.poll(insightBadges).toHaveLength(1);
  await badge.selectOption({label: 'Anchored field count'});
  await expect.poll(insightBadges).toEqual(['1F']);
  await badge.selectOption({label: 'Link count'});
  await page.getByLabel('Count links').selectOption('all');
  await expect.poll(insightBadges).toEqual(['1L']);
  await badge.selectOption({label: 'Friendly deploy AP'});
  await expect.poll(insightBadges).toEqual([]);
  await targets.selectOption({label: 'My faction'});
  await expect.poll(insightBadges).toEqual(['500 AP']);
  await badge.selectOption({label: 'Attack + capture AP'});
  await page.getByLabel('Minimum attack + capture AP').selectOption('2500');
  await expect.poll(visiblePortalGuids).toEqual(['res']);
  await expect.poll(insightBadges).toHaveLength(1);
  await targets.selectOption({label: 'All portals'});
  await expect.poll(async () => (await visiblePortalGuids()).sort()).toEqual(['enl', 'res']);
  await expect.poll(insightBadges).toHaveLength(2);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('iitc-iris:layer-settings')).portalInsights)).toBeUndefined();
});
