import { answerDialogs, button, daysAgo, expect, logRow, openFromMenu, shown, test } from './fakeSupabase.ts';
import { goToTab } from './helpers.ts';

// A failed load must never look like there is simply no data.

test('every screen says it could not load, and one Retry recovers them all', async ({ page, farm }) => {
  farm.failing.add('GET *');
  await farm.open(page);
  await expect(shown(page, /^Could not load/)).toBeVisible();
  await expect(shown(page, '€0,00')).toHaveCount(0);

  await goToTab(page, 'Sales');
  await expect(shown(page, 'Could not load recent sales.')).toBeVisible();
  await expect(shown(page, 'Could not load the customers.')).toBeVisible();
  await expect(shown(page, 'No sales yet.')).toHaveCount(0);
  // Adding a customer needs the list, to avoid duplicates.
  await expect(button(page, '+ Add customer')).toBeDisabled();

  await goToTab(page, 'Eggs');
  await expect(shown(page, 'Could not load the egg history.')).toBeVisible();
  await expect(shown(page, /No logs yet/)).toHaveCount(0);

  await goToTab(page, 'Ledger');
  await expect(shown(page, 'Could not load the ledger.')).toBeVisible();
  await expect(shown(page, '€0,00')).toHaveCount(0);

  await openFromMenu(page, 'Flock');
  await expect(shown(page, 'Could not load the flock.')).toBeVisible();

  await openFromMenu(page, 'Reports');
  await expect(shown(page, 'Could not load the yearly ledger.')).toBeVisible();

  // Still failing: Retry is offered again.
  await button(page, 'Retry').click();
  await expect(button(page, 'Retry')).toBeEnabled();

  farm.failing.clear();
  await button(page, 'Retry').click();
  await expect(shown(page, '2020').first()).toBeVisible();
  await openFromMenu(page, 'Flock');
  await expect(shown(page, 'Bertha')).toBeVisible();
  await goToTab(page, 'Sales');
  await expect(button(page, /^Anna/)).toBeVisible();
  await goToTab(page, 'Eggs');
  await expect(page.locator('summary').filter({ hasText: '9 eggs' })).toBeVisible();
  await goToTab(page, 'Ledger');
  await expect(shown(page, /Sold 12 eggs/)).toBeVisible();
  await goToTab(page, 'Overview');
  await expect(shown(page, 'For sale')).toBeVisible();
  await expect(page.getByText(/Could not/)).toHaveCount(0);
});

test('a pantry that could not be loaded shows no counts', async ({ page, farm }) => {
  farm.failing.add('GET pantry_inventory');
  await farm.open(page);
  await expect(shown(page, 'Could not load the pantry.')).toBeVisible();
  await expect(page.locator('div[aria-busy]').filter({ hasText: 'For sale' })).toHaveText(/^For sale–boxesPersonal–boxesLoose–eggs$/);

  farm.failing.clear();
  await button(page, 'Retry').click();
  await expect(shown(page, /Could not/)).toHaveCount(0);
  await expect(page.locator('div[aria-busy]').filter({ hasText: 'For sale' })).toHaveText(/^For sale5boxesPersonal1boxesLoose7eggs$/);
});

test('a failed refresh keeps the older data and says so', async ({ page, farm }) => {
  answerDialogs(page);
  await farm.open(page);
  await goToTab(page, 'Sales');
  const customer = page.getByRole('combobox').filter({ visible: true }).first();
  await customer.selectOption('Anna');

  await goToTab(page, 'Ledger');
  await expect(shown(page, /Sold 12 eggs/)).toBeVisible();
  farm.failing.add('GET *');
  await page.getByRole('combobox').filter({ visible: true }).first().selectOption('Feed');
  await page.getByLabel('Amount', { exact: true }).fill('5');
  await button(page, 'Save expense').click();
  await expect(shown(page, 'Could not refresh the ledger. Showing older data.')).toBeVisible();
  await expect(shown(page, /Sold 12 eggs/)).toBeVisible();

  await goToTab(page, 'Sales');
  await expect(shown(page, 'Could not refresh recent sales. Showing older data.')).toBeVisible();
  await expect(customer).toHaveValue('Anna');
});

test('a failed page of the egg history is retried without skipping logs', async ({ page, farm }) => {
  // Every log has its own number of eggs, so each row can be told apart.
  farm.tables.daily_log = Array.from({ length: 25 }, (_, i) => logRow(100 - i, daysAgo(i), 101 + i));
  await farm.open(page);
  await goToTab(page, 'Eggs');
  const rows = page.locator('summary').filter({ hasText: / eggs/ });
  await expect(rows.first()).toBeVisible();
  const perPage = await rows.count();
  farm.failingPage = { table: 'daily_log', offset: perPage };
  await rows.last().scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 5000);
  await expect(shown(page, 'Could not refresh the egg history. Showing older data.')).toBeVisible();

  farm.failingPage = null;
  await button(page, 'Retry').click();
  await expect(shown(page, /Could not/)).toHaveCount(0);
  await expect(async () => {
    await page.mouse.wheel(0, 5000);
    await expect(rows).toHaveCount(25, { timeout: 500 });
  }).toPass();
  const totals = (await rows.allInnerTexts()).map((text) => Number(/(\d+)\s*eggs/.exec(text)?.[1]));
  expect(totals).toEqual(Array.from({ length: 25 }, (_, i) => 101 + i));
});

test('a screen whose code cannot be downloaded leaves the others working', async ({ page, farm }) => {
  await page.route(/Reports-.*\.js/, (route) => route.abort());
  await farm.open(page);
  await openFromMenu(page, 'Reports');
  await expect(shown(page, /Reports ran into a problem/)).toBeVisible();
  await goToTab(page, 'Sales');
  await expect(button(page, /^Anna/)).toBeVisible();

  await page.unroute(/Reports-.*\.js/);
  await openFromMenu(page, 'Reports');
  await button(page, 'Reload app').click();
  await openFromMenu(page, 'Reports');
  await expect(shown(page, '2020').first()).toBeVisible();
});
