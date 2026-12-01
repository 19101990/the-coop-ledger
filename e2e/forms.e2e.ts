import { answerDialogs, button, expect, shown, test } from './fakeSupabase.ts';
import { goToTab } from './helpers.ts';

// Amounts, dates and swipes. (Signed in, so the saved values can be checked.)

test.describe('amounts', () => {
  test('a missing, negative or unclear price cannot be saved', async ({ page, farm }) => {
    await farm.open(page);
    await goToTab(page, 'Sales');
    await page.getByLabel('Eggs sold').first().fill('12');
    const price = page.getByLabel('Price').first();
    await expect(price).toHaveValue('6,00');
    for (const bad of ['', '-5', '1.234', '1.234,50']) {
      await price.fill(bad);
      await expect(button(page, 'Enter a price')).toBeDisabled();
    }
  });

  test('a comma and a point both work, and a typed 0 is allowed', async ({ page, farm }) => {
    await farm.open(page);
    await goToTab(page, 'Sales');
    const eggs = page.getByLabel('Eggs sold').first();
    for (const [typed, saved] of [['7,25', 7.25], ['4.5', 4.5], ['0', 0]] as const) {
      await eggs.fill('6');
      await page.getByLabel('Price').first().fill(typed);
      await button(page, /^Record sale/).click();
      await expect(eggs).toHaveValue('');
      expect(farm.tables.sales.at(-1)).toMatchObject({ price: saved, status: 'Paid' });
    }
    // A sale for nothing adds no income.
    expect(farm.tables.transactions.map((t) => t.amount)).toEqual([6, 7.25, 4.5]);
  });

  test('the ledger refuses amounts that are missing, zero, negative or unclear', async ({ page, farm }) => {
    const dialogs = answerDialogs(page);
    await farm.open(page);
    await goToTab(page, 'Ledger');
    await page.getByRole('combobox').filter({ visible: true }).first().selectOption('Feed');
    for (const bad of ['', '0', '-3', '1.234,50']) {
      const before = dialogs.messages.length;
      await page.getByLabel('Amount', { exact: true }).fill(bad);
      await button(page, 'Save expense').click();
      await expect.poll(() => dialogs.messages.length).toBe(before + 1);
    }
    expect(farm.writes).toEqual([]);
  });
});

test.describe('around midnight', () => {
  // 23:50 in Amsterdam (UTC+1 in winter).
  test.use({ timezoneId: 'Europe/Amsterdam' });
  test.beforeEach(({ page }) => page.clock.install({ time: new Date('2026-12-01T22:50:00Z') }));

  test('an untouched form moves on to the new day', async ({ page, farm }) => {
    // A session that lasts, seen from the page's clock.
    await farm.open(page, { expiresIn: 10 * 365 * 86_400 });
    await goToTab(page, 'Sales');
    // The form must be there before midnight, or it would just start on the new day.
    await expect(shown(page, 'Today')).toBeVisible();
    await page.clock.fastForward('20:00');
    await page.clock.runFor(31_000);
    await page.getByLabel('Eggs sold').first().fill('6');
    await button(page, /^Record sale/).click();
    await expect(page.getByLabel('Eggs sold').first()).toHaveValue('');
    expect(farm.tables.sales.at(-1)).toMatchObject({ date: '2026-12-02' });
  });

  test('a form that was started keeps its day', async ({ page, farm }) => {
    await farm.open(page, { expiresIn: 10 * 365 * 86_400 });
    await goToTab(page, 'Sales');
    await page.getByLabel('Eggs sold').first().fill('6');
    await page.clock.fastForward('20:00');
    await page.clock.runFor(31_000);
    await expect(shown(page, 'Yesterday')).toBeVisible();
    await button(page, /^Record sale/).click();
    await expect(page.getByLabel('Eggs sold').first()).toHaveValue('');
    expect(farm.tables.sales.at(-1)).toMatchObject({ date: '2026-12-01' });
  });
});

test('a swipe inside a sheet does not switch the screen behind it', async ({ page, farm }) => {
  await farm.open(page);
  await goToTab(page, 'Sales');
  const touch = await page.context().newCDPSession(page);
  const swipeLeft = async (y: number) => {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 320, y }] });
    for (const x of [260, 200, 140, 80]) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const heading = page.getByRole('heading', { level: 1 });

  await button(page, /^Anna/).click();
  const sheet = page.getByRole('dialog', { name: 'Edit sale' });
  await expect(sheet).toBeVisible();
  await swipeLeft(700);
  await expect(sheet).toBeVisible();
  await expect(heading).toHaveText('Sales');

  // The same swipe on the page itself still works.
  await sheet.getByRole('button', { name: 'Close' }).click();
  await swipeLeft(120);
  await expect(heading).not.toHaveText('Sales');
});
