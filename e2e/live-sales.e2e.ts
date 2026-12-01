import type { Page } from '@playwright/test';
import { todayLocal } from '../src/utils/format.ts';
import { answerDialogs, button, expect, shown, test, type FakeSupabase } from './fakeSupabase.ts';
import { goToTab } from './helpers.ts';

// Sales while signed in: every change must end up in the sale, the pantry and the Ledger alike.

const eggs = (page: Page) => page.getByLabel('Eggs sold').first();
const editSheet = (page: Page) => page.getByRole('dialog', { name: 'Edit sale' });

async function openSales(farm: FakeSupabase, page: Page) {
  await farm.open(page);
  await goToTab(page, 'Sales');
  await expect(shown(page, 'Anna').first()).toBeVisible();
}

async function openSale(page: Page) {
  await button(page, /^Anna/).click();
  await expect(editSheet(page)).toBeVisible();
}

const saveEdit = (page: Page) => editSheet(page).getByRole('button', { name: /^Save/ }).click();
const deleteSale = (page: Page) => editSheet(page).getByRole('button', { name: 'Delete sale' }).click();

test('recording a sale saves the sale, the pantry and the income', async ({ page, farm }) => {
  await openSales(farm, page);
  await eggs(page).fill('23');
  await button(page, /^Record sale · €11,50/).click();
  await expect(eggs(page)).toHaveValue('');

  expect(farm.tables.sales.at(-1)).toMatchObject({ customer_name: 'Walk-in Customer', amount_boxes: 2.3, price: 11.5, status: 'Paid', date: todayLocal() });
  expect(farm.pantry).toMatchObject({ forSale: 3, personal: 1, loose: 4 });
  expect(farm.tables.transactions.at(-1)).toMatchObject({
    type: 'income', category: 'Egg Sales', amount: 11.5, description: 'Sold 23 eggs to Walk-in Customer', date: todayLocal(),
  });
});

test('a gift takes eggs but adds no income', async ({ page, farm }) => {
  await openSales(farm, page);
  await eggs(page).fill('10');
  await button(page, 'Gift').click();
  await button(page, 'Record gift').click();
  await expect(eggs(page)).toHaveValue('');

  expect(farm.tables.sales.at(-1)).toMatchObject({ status: 'Gift', price: 0 });
  expect(farm.pantry.saleable).toBe(47);
  expect(farm.tables.transactions).toHaveLength(1);
});

test('a double tap records one sale', async ({ page, farm }) => {
  await openSales(farm, page);
  farm.delay = 200;
  await eggs(page).fill('6');
  await button(page, /^Record sale/).dblclick();
  await expect(eggs(page)).toHaveValue('');

  expect(farm.writes.filter((w) => w === 'POST sales')).toHaveLength(1);
  expect(farm.pantry.saleable).toBe(51);
});

test('a sale that is not saved changes nothing and keeps the form', async ({ page, farm }) => {
  const dialogs = answerDialogs(page);
  await openSales(farm, page);
  farm.failing.add('POST sales');
  await eggs(page).fill('6');
  await button(page, /^Record sale/).click();
  await expect.poll(() => dialogs.messages).toEqual(['Transaction Failed: simulated sales failure']);

  await expect(eggs(page)).toHaveValue('6');
  expect(farm.writes).toEqual(['POST sales']);
});

test('a sale is not started when the pantry cannot be read', async ({ page, farm }) => {
  const dialogs = answerDialogs(page);
  await openSales(farm, page);
  farm.failing.add('GET pantry_inventory');
  await eggs(page).fill('6');
  await button(page, /^Record sale/).click();
  await expect.poll(() => dialogs.messages).toEqual(['Transaction Failed: simulated pantry_inventory failure']);

  expect(farm.writes).toEqual([]);
});

for (const { table, problem } of [
  { table: 'pantry_inventory', problem: 'The pantry was not updated' },
  { table: 'transactions', problem: 'income was not added to the Ledger' },
]) {
  test(`a half-saved sale says what is missing and is not offered again (${table})`, async ({ page, farm }) => {
    const dialogs = answerDialogs(page);
    await openSales(farm, page);
    farm.failing.add(`POST ${table}`);
    await eggs(page).fill('6');
    await button(page, /^Record sale/).click();
    await expect.poll(() => dialogs.messages.length).toBe(1);

    expect(dialogs.messages[0]).toContain("please don't record it again");
    expect(dialogs.messages[0]).toContain(problem);
    await expect(eggs(page)).toHaveValue('');
    expect(farm.tables.sales).toHaveLength(2);
    // The other step is still done.
    expect(farm.writes).toEqual(['POST sales', 'POST pantry_inventory', 'POST transactions']);
  });
}

test('editing a sale moves the pantry and the income along', async ({ page, farm }) => {
  await openSales(farm, page);
  await openSale(page);
  await editSheet(page).getByLabel('Eggs sold').fill('20');
  await editSheet(page).getByLabel('Price').fill('9,50');
  await saveEdit(page);
  await expect(editSheet(page)).toBeHidden();

  expect(farm.tables.sales).toEqual([expect.objectContaining({ id: 1, amount_boxes: 2, price: 9.5 })]);
  expect(farm.pantry).toMatchObject({ saleable: 49, personal: 1 });
  expect(farm.tables.transactions).toEqual([expect.objectContaining({ id: 1, amount: 9.5, description: 'Sold 20 eggs to Anna' })]);
});

test('making a sale a gift removes its income, and back adds it again', async ({ page, farm }) => {
  await openSales(farm, page);
  await openSale(page);
  await editSheet(page).getByRole('button', { name: 'Gift', exact: true }).click();
  await saveEdit(page);
  await expect(editSheet(page)).toBeHidden();
  expect(farm.tables.sales[0]).toMatchObject({ status: 'Gift', price: 0 });
  expect(farm.tables.transactions).toEqual([]);

  await expect(button(page, /^Anna.*gift/i)).toBeVisible();
  await openSale(page);
  await editSheet(page).getByRole('button', { name: 'Paid', exact: true }).click();
  await saveEdit(page);
  await expect(editSheet(page)).toBeHidden();
  expect(farm.tables.transactions).toEqual([expect.objectContaining({ type: 'income', amount: 6 })]);
  // Same number of eggs all along.
  expect(farm.pantry.saleable).toBe(57);
});

test('deleting a sale puts the eggs back and removes the income', async ({ page, farm }) => {
  answerDialogs(page);
  await openSales(farm, page);
  await openSale(page);
  await deleteSale(page);
  await expect(editSheet(page)).toBeHidden();

  expect(farm.tables.sales).toEqual([]);
  expect(farm.tables.transactions).toEqual([]);
  expect(farm.pantry).toMatchObject({ saleable: 69, personal: 1 });
});

test('an edited ledger entry is left alone, and the app says so', async ({ page, farm }) => {
  const dialogs = answerDialogs(page);
  farm.tables.transactions[0].description = 'Changed by hand';
  await openSales(farm, page);
  await openSale(page);
  await deleteSale(page);
  await expect(editSheet(page)).toBeHidden();

  expect(dialogs.messages.at(-1)).toContain('the Ledger was left unchanged');
  expect(farm.tables.transactions).toHaveLength(1);
});

test('editing or deleting a sale that changes nothing fails and leaves the pantry alone', async ({ page, farm }) => {
  const dialogs = answerDialogs(page);
  await openSales(farm, page);
  farm.changesNothing = true;
  await openSale(page);
  await editSheet(page).getByLabel('Eggs sold').fill('20');
  await saveEdit(page);
  await expect.poll(() => dialogs.messages.at(-1)).toContain('Saving failed: nothing was changed');
  await deleteSale(page);
  await expect.poll(() => dialogs.messages.at(-1)).toContain('Deletion failed: nothing was changed');

  expect(farm.pantry.saleable).toBe(57);
  expect(farm.writes).toEqual(['PATCH sales', 'DELETE sales']);
});

test('selling more than the pantry has asks first and stops at zero', async ({ page, farm }) => {
  const dialogs = answerDialogs(page, false);
  await openSales(farm, page);
  await eggs(page).fill('60');
  await button(page, /^Record sale/).click();
  await expect.poll(() => dialogs.messages.length).toBe(1);
  expect(dialogs.messages[0]).toContain('The pantry has 57 eggs for sale, but this takes 60 eggs. The pantry will go to 0.');
  await expect(button(page, /^Record sale/)).toBeEnabled();
  expect(farm.writes).toEqual([]);

  dialogs.accept = true;
  await button(page, /^Record sale/).click();
  await expect(eggs(page)).toHaveValue('');
  expect(farm.pantry).toMatchObject({ forSale: 0, loose: 0, personal: 1 });
  expect(farm.tables.sales.at(-1)).toMatchObject({ amount_boxes: 6, price: 30 });
});

test('an edit only warns about the extra eggs', async ({ page, farm }) => {
  const dialogs = answerDialogs(page, false);
  await openSales(farm, page);
  await openSale(page);
  // 12 were sold already and 57 are left, so 69 fits and 70 does not.
  await editSheet(page).getByLabel('Eggs sold').fill('70');
  await saveEdit(page);
  await expect.poll(() => dialogs.messages.length).toBe(1);
  expect(dialogs.messages[0]).toContain('but this takes 58 eggs');
  expect(farm.writes).toEqual([]);

  await editSheet(page).getByLabel('Eggs sold').fill('69');
  await saveEdit(page);
  await expect(editSheet(page)).toBeHidden();
  expect(dialogs.messages).toHaveLength(1);
  expect(farm.pantry.saleable).toBe(0);
});

test('an edit that needs more eggs is not started when the pantry cannot be read', async ({ page, farm }) => {
  const dialogs = answerDialogs(page);
  await openSales(farm, page);
  await openSale(page);
  farm.failing.add('GET pantry_inventory');
  await editSheet(page).getByLabel('Eggs sold').fill('20');
  await saveEdit(page);
  await expect.poll(() => dialogs.messages).toEqual(['Saving failed: simulated pantry_inventory failure']);
  expect(farm.writes).toEqual([]);
});
