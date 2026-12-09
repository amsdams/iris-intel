import {expect} from '@playwright/test';

export async function openPanel(page, menu, name) {
  const primary = page.locator('.iitc-iris-sheet-tabbar-primary').getByRole('button', {name: menu, exact: true});
  if (await primary.getAttribute('aria-pressed') !== 'true') await primary.click();
  if (name) {
    const row = page.locator('.iitc-iris-sheet-tabbar-secondary');
    let tab = row.getByRole('button', {name, exact: true});
    if (await tab.count() === 0) {
      const more = row.getByRole('button', {name: 'More tools', exact: true});
      if (await more.getAttribute('aria-expanded') !== 'true') await more.click();
      const group = page.getByRole('group', {name: `More ${menu} tools`, exact: true});
      await expect(group).toBeVisible();
      tab = group.getByRole('button', {name, exact: true});
    }
    if (await tab.getAttribute('aria-pressed') !== 'true') await tab.click();
  }
  return page.locator('aside:visible');
}

export const waitForMapFrames = page => page.evaluate(() =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
