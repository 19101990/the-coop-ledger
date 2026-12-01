import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { todayLocal } from '../src/utils/format.ts';
import { answerDialogs, button, expect, openFromMenu, shown, test, type FakeSupabase, type Row } from './fakeSupabase.ts';
import { goToTab } from './helpers.ts';

// Daily logs, pantry, Ledger, flock and the backup while signed in.

// ---------- Daily log ----------

const logSheet = (page: Page) => page.getByRole('dialog', { name: /daily (egg )?log/i });

async function fillLog(page: Page) {
  await page.getByRole('button', { name: 'Add daily log' }).click();
  for (let i = 0; i < 12; i++) await logSheet(page).getByRole('button', { name: 'More Brown' }).click();
  await logSheet(page).getByRole('button', { name: 'More Boxes for sale' }).click();
}

test('a daily log is saved and its eggs go into the pantry', async ({ page, farm }) => {
  await farm.open(page);
  farm.delay = 150;
  await fillLog(page);
  await logSheet(page).getByRole('button', { name: 'Save daily log' }).dblclick();
  await expect(logSheet(page)).toBeHidden();

  // Once, although it was tapped twice.
  expect(farm.writes).toEqual(['POST daily_log', 'POST pantry_inventory']);
  expect(farm.tables.daily_log.at(-1)).toMatchObject({ date: todayLocal(), eggs_brown: 12, boxes_for_sale: 1 });
  // 12 collected, 10 of them packed.
  expect(farm.pantry).toMatchObject({ forSale: 6, personal: 1, loose: 9 });
});

test('a log that is not saved keeps the form and leaves the pantry alone', async ({ page, farm }) => {
  const dialogs = answerDialogs(page);
  await farm.open(page);
  farm.failing.add('POST daily_log');
  await fillLog(page);
  await logSheet(page).getByRole('button', { name: 'Save daily log' }).click();
  await expect.poll(() => dialogs.messages).toEqual(['Saving failed: simulated daily_log failure']);

  await expect(logSheet(page)).toContainText('12 eggs');
  expect(farm.writes).toEqual(['POST daily_log']);
});

test('a log without its pantry update says so and is not offered again', async ({ page, farm }) => {
  const dialogs = answerDialogs(page);
  await farm.open(page);
  farm.failing.add('POST pantry_inventory');
  await fillLog(page);
  await logSheet(page).getByRole('button', { name: 'Save daily log' }).click();
  await expect(logSheet(page)).toBeHidden();

  expect(dialogs.messages[0]).toContain("Please don't save the log again");
  expect(farm.tables.daily_log).toHaveLength(2);
});

test('a daily log can be edited and deleted', async ({ page, farm }) => {
  const dialogs = answerDialogs(page);
  await farm.open(page);
  await goToTab(page, 'Eggs');
  await page.locator('summary').filter({ hasText: '9 eggs' }).click();
  await button(page, 'Edit').click();
  await logSheet(page).getByRole('button', { name: 'More Blue' }).click();
  await logSheet(page).getByRole('button', { name: 'Update daily log' }).click();
  await expect(logSheet(page)).toBeHidden();
  expect(farm.tables.daily_log[0]).toMatchObject({ id: 1, eggs_brown: 9, eggs_blue: 1 });

  const row = page.locator('details').filter({ hasText: '10 eggs' });
  await expect(row).toBeVisible();
  if (!(await button(page, 'Delete').isVisible())) await row.locator('summary').click();

  farm.changesNothing = true;
  await button(page, 'Delete').click();
  await expect.poll(() => dialogs.messages.at(-1)).toContain('Deletion failed: nothing was changed');
  expect(farm.tables.daily_log).toHaveLength(1);

  farm.changesNothing = false;
  await button(page, 'Delete').click();
  await expect(shown(page, /No logs yet/)).toBeVisible();
  expect(farm.tables.daily_log).toEqual([]);
});

// ---------- Pantry ----------

test('Adjust starts from the current counts, not the ones on screen', async ({ page, farm }) => {
  await farm.open(page);
  await expect(shown(page, 'For sale')).toBeVisible();
  // Changed on another device since.
  farm.tables.pantry_inventory.push({ id: 2, boxes_for_sale: 8, boxes_personal: 2, loose_eggs: 3, last_updated: '2030-01-01T00:00:00Z' });
  await button(page, 'Adjust').click();
  const sheet = page.getByRole('dialog', { name: 'Adjust pantry' });
  await expect(sheet.getByLabel('Boxes for sale')).toHaveValue('8');
  await sheet.getByLabel('Loose eggs').fill('5');
  await sheet.getByRole('button', { name: 'Save counts' }).click();
  await expect(sheet).toBeHidden();
  expect(farm.pantry).toMatchObject({ forSale: 8, personal: 2, loose: 5 });
});

test('Adjust does not open when the counts cannot be read', async ({ page, farm }) => {
  const dialogs = answerDialogs(page);
  await farm.open(page);
  await expect(shown(page, 'For sale')).toBeVisible();
  farm.failing.add('GET pantry_inventory');
  await button(page, 'Adjust').click();
  await expect.poll(() => dialogs.messages.at(-1)).toContain("can't be adjusted right now");
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(farm.writes).toEqual([]);
});

// ---------- Ledger ----------

test('a ledger entry can be added, edited and deleted', async ({ page, farm }) => {
  const dialogs = answerDialogs(page);
  await farm.open(page);
  await goToTab(page, 'Ledger');
  await expect(shown(page, /Sold 12 eggs/)).toBeVisible();
  await page.getByRole('combobox').filter({ visible: true }).first().selectOption('Feed');
  await page.getByLabel('Amount', { exact: true }).fill('12,95');
  await page.getByPlaceholder('e.g. Layer pellets 25kg').fill('Pellets');
  await button(page, 'Save expense').click();
  await button(page, /Pellets/).click();
  expect(farm.tables.transactions.at(-1)).toMatchObject({ type: 'expense', category: 'Feed', amount: 12.95, description: 'Pellets', date: todayLocal() });

  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Edit entry' }).click();
  await sheet.getByLabel('Amount', { exact: true }).fill('13.05');
  farm.changesNothing = true;
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect.poll(() => dialogs.messages.at(-1)).toContain('Saving failed: nothing was changed');
  farm.changesNothing = false;
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toBeHidden();
  expect(farm.tables.transactions.at(-1)).toMatchObject({ amount: 13.05 });

  await button(page, /Pellets.*/).click();
  await sheet.getByRole('button', { name: 'Delete entry' }).click();
  await expect(sheet).toBeHidden();
  expect(farm.tables.transactions).toEqual([expect.objectContaining({ id: 1 })]);
});

// ---------- Flock ----------

test('a bird is added once, without a hatch date of its own', async ({ page, farm }) => {
  await farm.open(page);
  await openFromMenu(page, 'Flock');
  await expect(shown(page, 'Bertha')).toBeVisible();
  await page.getByRole('combobox').filter({ visible: true }).first().selectOption('Marans');
  farm.delay = 150;
  await button(page, 'Save to flock').dblclick();
  await expect(shown(page, '2 total')).toBeVisible();
  expect(farm.writes).toEqual(['POST flock_members']);
  expect(farm.tables.flock_members.at(-1)).toMatchObject({ breed: 'Marans', hatch_date: null, status: 'Active' });
});

test('a bird can be archived', async ({ page, farm }) => {
  const dialogs = answerDialogs(page);
  await farm.open(page);
  await openFromMenu(page, 'Flock');
  await page.locator('summary').filter({ hasText: 'Bertha' }).click();
  await button(page, 'Archive').click();
  await page.getByPlaceholder('e.g. Sold, passed away').fill('Sold');
  farm.changesNothing = true;
  await button(page, 'Confirm archive').click();
  await expect.poll(() => dialogs.messages.at(-1)).toContain('Archive Failed: nothing was changed');
  farm.changesNothing = false;
  await button(page, 'Confirm archive').click();
  await expect(shown(page, 'Archived birds (1)')).toBeVisible();
  expect(farm.tables.flock_members[0]).toMatchObject({ status: 'Archived', archive_reason: 'Sold', archive_date: todayLocal() });
});

// ---------- Backup ----------

async function downloadBackup(page: Page): Promise<Record<string, Row[]>> {
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Download').click()]);
  expect(download.suggestedFilename()).toBe(`coop-backup-${todayLocal()}.json`);
  return JSON.parse(readFileSync(await download.path(), 'utf8')).tables;
}

const manyEntries = (farm: FakeSupabase) => {
  farm.tables.transactions = Array.from({ length: 2345 }, (_, i) => ({
    id: i + 1, date: todayLocal(), type: 'income', category: 'Egg Sales', description: 'Café €', amount: 1.25,
  }));
};

test('the backup has every row of every table, and no old passwords', async ({ page, farm }) => {
  manyEntries(farm);
  farm.tables.customers[0].secret_pass = 'hunter2';
  await farm.open(page);
  await page.getByRole('button', { name: 'Open menu' }).click();
  const tables = await downloadBackup(page);

  expect(Object.keys(tables).sort()).toEqual(Object.keys(farm.tables).sort());
  expect(tables.transactions).toEqual(farm.tables.transactions);
  for (const [name, rows] of Object.entries(farm.tables)) expect(tables[name], name).toHaveLength(rows.length);
  expect(JSON.stringify(tables)).not.toMatch(/secret_pass|hunter2/);
  expect(farm.writes).toEqual([]);

  // Also when the server gives fewer rows per request.
  farm.maxRows = 500;
  expect((await downloadBackup(page)).transactions).toHaveLength(2345);
});

test('no backup file when one table cannot be read', async ({ page, farm }) => {
  let downloads = 0;
  page.on('download', () => downloads++);
  await farm.open(page);
  farm.failing.add('GET breeds');
  await page.getByRole('button', { name: 'Open menu' }).click();
  await button(page, 'Download').click();
  await expect(shown(page, 'No backup was made: simulated breeds failure')).toBeVisible();
  expect(downloads).toBe(0);
});
