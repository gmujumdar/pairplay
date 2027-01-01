import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });

async function addPlayers(page: Page, names: string[]) {
  for (const n of names) {
    await page.getByLabel('New player name').fill(n);
    await button(page, 'Add').click();
  }
}

async function noSidewaysScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

/** What is saved on the device right now. Saving takes a few milliseconds after a tap. */
const savedText = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string>((resolve, reject) => {
        const open = indexedDB.open('pairplay');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const read = open.result.transaction('data').objectStore('data').get('phone');
          read.onsuccess = () => {
            open.result.close();
            resolve(JSON.stringify(read.result ?? null));
          };
        };
      }),
  );

test('two groups stay separate, and one can be backed up and restored alone', async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: `test-results/${info.project.name}-${name}.png` });
  await page.goto('./');
  await addPlayers(page, ['Asha', 'Ben']);

  // Rename the first group, then add a second with copied names.
  await button(page, 'Settings').click();
  await page.getByLabel('Group name').fill('Tuesday badminton');
  await button(page, 'Save').click();
  await expect(button(page, /^Group: Tuesday badminton/)).toBeVisible();
  await shot('group-settings');
  await button(page, /^Group: /).click();
  await button(page, '+ New group').click();
  await page.getByLabel('Group name').fill('Pickleball');
  await page.getByLabel('Sport').selectOption('pickleball');
  await page.getByLabel(/Copy names from Tuesday badminton/).check();
  await shot('new-group');
  await noSidewaysScroll(page);
  await button(page, 'Create group').click();
  await addPlayers(page, ['Chen']);

  // Locked during a session.
  await page.getByLabel('Chen is here').check();
  await button(page, /^Group: Pickleball. Locked/).click();
  await expect(page.getByRole('alert')).toContainText('End this session first to change group.');
  await shot('locked');
  page.once('dialog', (d) => d.accept());
  await button(page, 'End session').click();

  // Back up Pickleball only.
  await button(page, 'Settings').click();
  await button(page, 'Save backup').click();
  await shot('save-backup');
  const waiting = page.waitForEvent('download');
  await button(page, 'Save backup file').click();
  const download = await waiting;
  expect(download.suggestedFilename()).toMatch(/^pairplay-pickleball-/);
  const file = info.outputPath('backup.json');
  await download.saveAs(file);
  await button(page, 'Cancel').click();

  // Change both groups, then restore Pickleball: Tuesday keeps its change.
  await button(page, 'Tonight').click();
  await addPlayers(page, ['Extra']);
  await button(page, /^Group: /).click();
  await shot('groups');
  await button(page, /^Tuesday badminton/).click();
  await addPlayers(page, ['Divya']);
  await expect.poll(() => savedText(page)).toContain('Divya');
  await page.reload();
  await expect(page.getByText('Divya')).toBeVisible();
  await button(page, 'Settings').click();
  await page.getByLabel('Restore', { exact: true }).setInputFiles(file);
  await expect(page.getByText(/Pickleball on this phone will be replaced/)).toBeVisible();
  await shot('restore');
  await noSidewaysScroll(page);
  await button(page, 'Restore 1 group').click();
  await expect(button(page, /^Group: Pickleball/)).toBeVisible();
  await expect(page.getByText('Chen')).toBeVisible();
  await expect(page.getByText('Extra')).toHaveCount(0);
  await button(page, /^Group: /).click();
  await button(page, /^Tuesday badminton/).click();
  await expect(page.getByText('Divya')).toBeVisible();
});

/** Reads or writes the app's saved data directly. */
const store = (page: Page, action: 'keys' | 'old-version') =>
  page.evaluate(
    (action) =>
      new Promise<string[]>((resolve, reject) => {
        const open = indexedDB.open('pairplay');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('data', 'readwrite');
          const data = tx.objectStore('data');
          if (action === 'old-version') {
            // What versions before groups saved.
            data.clear();
            data.put({ format: 1, players: [{ id: 'p1', name: 'Asha', hidden: false }], sessions: [], currentSessionId: null, settings: { sport: 'tennis' }, lastBackupAt: null }, 'state');
          }
          const keys = data.getAllKeys();
          tx.oncomplete = () => {
            open.result.close();
            resolve(keys.result as string[]);
          };
        };
      }),
    action,
  );

test('data from before groups becomes the first group', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByLabel('New player name')).toBeVisible();
  await store(page, 'old-version');
  await page.reload();
  await expect(button(page, /^Group: My group/)).toBeVisible();
  await expect(page.getByText('Asha')).toBeVisible();
  await button(page, 'Settings').click();
  await expect(page.getByLabel(/^Sport/)).toHaveValue('tennis');
  await page.reload();
  await expect(page.getByText('Asha')).toBeVisible();
  // The old copy is kept as a safety net.
  expect(await store(page, 'keys')).toEqual(['phone', 'state']);
});

test('reset and delete ask for the name, and touch only what was chosen', async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: `test-results/${info.project.name}-${name}.png`, fullPage: true });
  await page.goto('./');
  await expect(page.getByLabel('New player name')).toBeVisible();
  await store(page, 'old-version');
  await page.reload();
  await expect(page.getByText('Asha')).toBeVisible();

  await button(page, /^Group: /).click();
  await button(page, '+ New group').click();
  await page.getByLabel('Group name').fill('Pickleball');
  await button(page, 'Create group').click();
  await addPlayers(page, ['Chen']);

  // Blocked during a session.
  await page.getByLabel('Chen is here').check();
  await button(page, 'Settings').click();
  await button(page, 'Reset…').click();
  await expect(page.getByRole('alert')).toContainText('End this session first to reset.');
  await button(page, 'Delete…').click();
  await expect(page.getByRole('alert')).toContainText('End this session first to delete a group.');
  await button(page, 'Tonight').click();
  page.once('dialog', (d) => d.accept());
  await button(page, 'End session').click();

  // Delete Pickleball: the wrong name does nothing, and a backup is offered.
  await button(page, 'Settings').click();
  await shot('clear-data');
  await button(page, 'Delete…').click();
  await expect(page.getByText('Save a backup first?')).toBeVisible();
  await page.getByLabel('Type Pickleball to confirm').fill('Pickle');
  await expect(button(page, 'Delete Pickleball')).toBeDisabled();
  const waiting = page.waitForEvent('download');
  await button(page, 'Save backup file').click();
  const file = info.outputPath('deleted.json');
  await (await waiting).saveAs(file);
  await page.getByLabel('Type Pickleball to confirm').fill(' pickleball ');
  await shot('delete');
  await noSidewaysScroll(page);
  await button(page, 'Delete Pickleball').click();
  await expect(button(page, /^Group: My group/)).toBeVisible();
  await expect(page.getByText('Asha')).toBeVisible();

  // Its backup brings it back.
  await button(page, 'Settings').click();
  await page.getByLabel('Restore', { exact: true }).setInputFiles(file);
  await button(page, 'Restore 1 group').click();
  await expect(button(page, /^Group: Pickleball/)).toBeVisible();
  await expect(page.getByText('Chen')).toBeVisible();

  // Reset My group only: it stays in the list, empty, and the old safety copy goes too.
  await button(page, /^Group: /).click();
  await button(page, /^My group/).click();
  await button(page, 'Settings').click();
  await button(page, 'Reset…').click();
  await shot('reset');
  await noSidewaysScroll(page);
  await page.getByLabel('Type My group to confirm').fill('My group');
  await button(page, 'Reset My group').click();
  await expect(page.getByText('Asha')).toHaveCount(0);
  await expect.poll(() => store(page, 'keys')).toEqual(['phone']);
  await page.reload();
  await expect(button(page, /^Group: My group/)).toBeVisible();
  await expect(page.getByText('Asha')).toHaveCount(0);
  await button(page, /^Group: /).click();
  await expect(button(page, /^Pickleball.*1 player/)).toBeVisible();
  await button(page, 'Cancel').click();

  // Reset everything.
  await button(page, 'Settings').click();
  await button(page, 'Reset…').click();
  await page.getByLabel(/^Everything/).check();
  await shot('reset-all');
  await page.getByLabel('Type RESET to confirm').fill('reset');
  await button(page, 'Reset everything').click();
  await expect(button(page, /^Group: My group/)).toBeVisible();
  await expect.poll(() => savedText(page)).not.toContain('Chen');
  await page.reload();
  await button(page, /^Group: /).click();
  await expect(button(page, /^Pickleball/)).toHaveCount(0);
});

test('deleting the only group leaves a new empty one, and its backup brings it back', async ({ page }, info) => {
  await page.goto('./');
  await addPlayers(page, ['Asha']);
  await button(page, 'Settings').click();
  await page.getByLabel('Group name').fill('Tuesday');
  await button(page, 'Save').click();
  await button(page, 'Delete…').click();
  await expect(page.getByText(/This is your only group/)).toBeVisible();
  const waiting = page.waitForEvent('download');
  await button(page, 'Save backup file').click();
  const file = info.outputPath('only.json');
  await (await waiting).saveAs(file);
  await page.getByLabel('Type Tuesday to confirm').fill('Tuesday');
  await page.screenshot({ path: `test-results/${info.project.name}-delete-only.png` });
  await button(page, 'Delete Tuesday').click();
  await expect(button(page, /^Group: My group/)).toBeVisible();
  await expect(page.getByText('Asha')).toHaveCount(0);

  await button(page, 'Settings').click();
  await page.getByLabel('Restore', { exact: true }).setInputFiles(file);
  await button(page, 'Restore 1 group').click();
  await expect(button(page, /^Group: Tuesday/)).toBeVisible();
  await expect(page.getByText('Asha')).toBeVisible();
  await button(page, /^Group: /).click();
  await expect(button(page, /^My group/)).toHaveCount(0);
});
