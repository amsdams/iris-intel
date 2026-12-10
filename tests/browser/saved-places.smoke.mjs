import {openPanel} from './navigation-fixture.mjs';
import {installPortalFixture, selectPortal, setupPortalMap} from './portal-fixture.mjs';
import {test, expect, setFixtureSource} from './smoke-fixtures.mjs';

test('saved views and portal bookmarks survive reload and can be opened and removed', async ({page, context}) => {
  await installPortalFixture({page, context});
  await setupPortalMap(page);
  await selectPortal(page, 'alpha');
  const panel = await openPanel(page, 'Map', 'Controls');
  await panel.getByText('Saved places', {exact: true}).click();
  await panel.getByRole('button', {name: 'Bookmark selected portal', exact: true}).click();
  await expect(panel.getByRole('button', {name: 'Portal bookmarked', exact: true})).toBeDisabled();
  await panel.getByRole('textbox', {name: 'Map view name'}).fill('Home view');
  await panel.getByRole('button', {name: 'Save view', exact: true}).click();
  await panel.getByRole('textbox', {name: 'Map view name'}).fill('Home view');
  await panel.getByRole('button', {name: 'Replace view', exact: true}).click();
  await expect(panel.getByRole('button', {name: 'Home view', exact: true})).toHaveCount(1);
  await page.reload();
  await setFixtureSource(page, {id: 'portal', label: 'portal features', url: '/portal-feature-map.json'});
  await panel.getByText('Saved places', {exact: true}).click();
  await expect(panel.getByRole('button', {name: 'Home view', exact: true})).toBeVisible();
  await setFixturePosition(page);
  await panel.getByRole('button', {name: 'Home view', exact: true}).click();
  await expect.poll(() => page.evaluate(() => Math.round(window.__iitcIrisMap.getCenter().lat))).toBe(52);
  await setFixturePosition(page);
  await panel.getByRole('button', {name: 'Alpha', exact: true}).click();
  await expect.poll(() => page.evaluate(() => window.portalFixture.entity?.selectedPortal?.guid)).toBe('alpha');
  await panel.getByRole('button', {name: 'Remove Home view', exact: true}).click();
  await expect(panel.getByRole('button', {name: 'Home view', exact: true})).toHaveCount(0);
});

async function setFixturePosition(page) {
  await page.evaluate(() => window.__iitcIrisMap.setView([51, 5], 14, {animate: false}));
  await expect.poll(() => page.evaluate(() => Math.round(window.__iitcIrisMap.getCenter().lat))).toBe(51);
}
