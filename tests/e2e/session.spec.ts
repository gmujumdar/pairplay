import { expect, test } from '@playwright/test';

const names = ['Asha', 'Ben', 'Chen', 'Divya', 'Eli', 'Farah', 'Gopal', 'Hana', 'Ivan'];

test('run a short session and keep it after reloading', async ({ page }, info) => {
  await page.goto('./');
  for (const n of names) {
    await page.getByLabel('New player name').fill(n);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
  }
  for (const n of names) await page.getByLabel(`${n} is here`).check();
  await expect(page.getByText(/9 here/)).toBeVisible();
  await page.screenshot({ path: `test-results/${info.project.name}-players.png`, fullPage: true });

  await page.getByRole('button', { name: /Make round 1/ }).click();
  await expect(page.getByRole('heading', { name: 'Round 1' })).toBeVisible();
  await expect(page.getByLabel('Sitting out')).toBeVisible();
  await page.getByRole('region', { name: 'Court 1' }).locator('button.pair').first().click();
  await expect(page.getByRole('region', { name: 'Court 1' })).toContainText('Won +50');
  await page.screenshot({ path: `test-results/${info.project.name}-round.png`, fullPage: true });

  // Data is saved on the device and survives a reload.
  await page.reload();
  await page.getByRole('button', { name: 'Round', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Court 1' })).toContainText('Won +50');

  // Nothing spills off a small screen.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('swap a player, see points, and use settings', async ({ page }, info) => {
  await page.goto('./');
  for (const n of names) {
    await page.getByLabel('New player name').fill(n);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
  }
  for (const n of names) await page.getByLabel(`${n} is here`).check();
  await page.getByRole('button', { name: /Make round 1/ }).click();

  // Swap: court 2 has no result yet, and one player is sitting out.
  const court2 = page.getByRole('region', { name: 'Court 2' });
  await court2.getByLabel('More for Court 2').click();
  await court2.getByRole('button', { name: 'Swap players' }).click();
  await expect(page.getByRole('heading', { name: 'Swap players' })).toBeVisible();
  await page.getByRole('group', { name: '1. Who moves?' }).getByRole('radio').first().check();
  // The last option is the player sitting out.
  await page.getByRole('group', { name: '2. Swap with' }).getByRole('radio').last().check();
  await page.screenshot({ path: `test-results/${info.project.name}-swap.png`, fullPage: true });
  await page.getByRole('button', { name: /^Swap .+ for .+/ }).click();
  await expect(court2).toContainText('came in for');

  // Two players on the same court trade places.
  await court2.getByLabel('More for Court 2').click();
  await court2.getByRole('button', { name: 'Swap players' }).click();
  await page.getByRole('group', { name: '1. Who moves?' }).getByRole('radio').first().check();
  await page.getByRole('group', { name: '2. Swap with' }).getByRole('radio').first().check();
  await page.getByRole('button', { name: /^Swap .+ and .+/ }).click();
  await expect(court2).toContainText('swapped places');

  // A result, then the points table.
  await page.getByRole('region', { name: 'Court 1' }).locator('button.pair').first().click();
  await page.getByRole('button', { name: 'Points', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Points' })).toBeVisible();
  await expect(page.locator('table.points')).toContainText('50');
  await page.screenshot({ path: `test-results/${info.project.name}-points.png`, fullPage: true });

  // Tap a heading to sort; nothing in the table is cut off.
  for (const column of ['Player', 'Played', 'Tonight', 'Days', 'Total']) {
    await page.locator('table.points').getByRole('columnheader', { name: column, exact: true }).getByRole('button').click();
    const cut = await page.locator('table.points').evaluate((t) => t.scrollWidth - t.parentElement!.clientWidth);
    expect(cut).toBeLessThanOrEqual(0);
  }
  await page.locator('table.points').getByRole('columnheader', { name: 'Player' }).getByRole('button').click();
  await expect(page.locator('table.points tbody td.left')).toHaveText([...names].sort());
  await page.screenshot({ path: `test-results/${info.project.name}-points-sorted.png`, fullPage: true });

  // The names in the Partners grid pass behind the tab bar when scrolling, not over it.
  const tab = (await page.locator('.tabs button').first().boundingBox())!;
  const name = page.locator('table.grid tbody th').last();
  await name.evaluate((th, y) => window.scrollBy(0, th.getBoundingClientRect().top - y), tab.y + 10);
  const over = (await name.boundingBox())!;
  expect(Math.abs(over.y - (tab.y + 10))).toBeLessThan(2);
  const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('nav, table')?.tagName, [over.x + 20, over.y + 15]);
  expect(top).toBe('NAV');

  // Settings: change win points, and it is kept.
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Points for a win').fill('100');
  await page.getByLabel('Points for a win').blur();
  await page.screenshot({ path: `test-results/${info.project.name}-settings.png`, fullPage: true });
  await page.reload();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByLabel('Points for a win')).toHaveValue('100');

  // Backup downloads a file.
  await page.getByRole('button', { name: 'Save backup', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save backup file' }).click();
  expect((await download).suggestedFilename()).toMatch(/^pairplay-my-group-\d{4}-\d{2}-\d{2}\.json$/);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('players are listed in the order they were ticked in, and the last ones sit out round 1', async ({ page }) => {
  await page.goto('./');
  for (const n of names) {
    await page.getByLabel('New player name').fill(n);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
  }
  const ticked = ['Ivan', 'Ben', 'Hana', 'Asha', 'Gopal', 'Chen', 'Farah', 'Divya'];
  for (const n of ticked) await page.getByRole('checkbox', { name: `${n} is here` }).check();
  const shown = (await page.locator('main li .name').allInnerTexts()).map((t) => t.trim());
  expect(shown).toEqual([...ticked, 'Eli']);

  await page.getByRole('checkbox', { name: 'Eli is here' }).check();
  await page.getByRole('button', { name: /Make round 1/ }).click();
  await expect(page.getByLabel('Sitting out')).toHaveText('Sitting out: Eli');
});
