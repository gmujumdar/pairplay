import { expect, test } from '@playwright/test';

const names = ['Asha', 'Ben', 'Chen', 'Divya', 'Eli', 'Farah', 'Gopal', 'Hana', 'Ivan'];

test('run a short session and keep it after reloading', async ({ page }, info) => {
  await page.goto('./');
  await page.getByRole('button', { name: "Start tonight's session" }).click();
  for (const n of names) {
    await page.getByLabel('New player name').fill(n);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
  }
  await expect(page.getByText('9 here')).toBeVisible();
  await page.screenshot({ path: `test-results/${info.project.name}-players.png`, fullPage: true });

  await page.getByRole('button', { name: 'Make round 1' }).click();
  await expect(page.getByRole('heading', { name: 'Round 1' })).toBeVisible();
  await expect(page.getByText('Sitting out (1)')).toBeVisible();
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
