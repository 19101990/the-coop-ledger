import type { Page } from '@playwright/test';
import { answerDialogs, button, expect, shown, test } from './fakeSupabase.ts';

// Losing the session must never drop the admin into the demo.

const pantry = (page: Page) => shown(page, 'For sale');
const signedOut = (page: Page) => page.getByRole('dialog', { name: 'You’ve been signed out' });
const offline = (page: Page) => page.getByRole('dialog', { name: 'Can’t confirm your sign-in' });

async function signIn(page: Page) {
  await page.getByPlaceholder('Email').fill('farmer@example.com');
  await page.getByPlaceholder('Password').fill('secret');
  await button(page, 'Sign in').click();
}

test('a visitor gets the demo at once, without data requests', async ({ page, farm }) => {
  await page.goto('/');
  await expect(pantry(page)).toBeVisible();
  expect(farm.reads).toBe(0);
});

test('starting offline with an expired session asks to try again', async ({ page, farm }) => {
  farm.refresh = 'unreachable';
  await farm.open(page, { expiresIn: -600 });
  await expect(offline(page)).toBeVisible({ timeout: 10_000 });
  await expect(pantry(page)).toHaveCount(0);

  farm.refresh = 'ok';
  await button(page, 'Try again').click();
  await expect(shown(page, /Sold 12 eggs/)).toBeVisible();
  await expect(offline(page)).toHaveCount(0);
});

test('a rejected session asks to sign in, also after a reload', async ({ page, farm }) => {
  farm.refresh = 'rejected';
  await farm.open(page, { expiresIn: -600 });
  await expect(signedOut(page)).toBeVisible();
  await page.reload();
  await expect(signedOut(page)).toBeVisible();
  await expect(pantry(page)).toHaveCount(0);

  farm.signIn = 'rejected';
  await signIn(page);
  await expect(shown(page, 'Invalid credentials.')).toBeVisible();
  farm.signIn = 'unreachable';
  await signIn(page);
  await expect(shown(page, /Could not reach the server/)).toBeVisible();
  farm.signIn = 'ok';
  await signIn(page);
  await expect(shown(page, /Sold 12 eggs/)).toBeVisible();
});

test('a session that ends in the middle of a form keeps what was typed', async ({ page, farm }) => {
  await page.clock.install();
  await farm.open(page, { expiresIn: 400 });
  await expect(shown(page, /Sold 12 eggs/)).toBeVisible();
  await page.getByRole('button', { name: 'Add daily log' }).click();
  await page.getByLabel('Notes').fill('half typed');

  farm.refresh = 'rejected';
  await page.clock.fastForward(460_000);
  await expect(async () => {
    await page.clock.fastForward(31_000);
    await expect(signedOut(page)).toBeVisible({ timeout: 300 });
  }).toPass();
  // Escape must not close the form underneath.
  await page.keyboard.press('Escape');
  expect(farm.writes).toEqual([]);

  await signIn(page);
  await expect(page.getByLabel('Notes')).toHaveValue('half typed');
  await button(page, 'Save daily log').click();
  await expect(page.getByLabel('Notes')).toBeHidden();
  expect(farm.tables.daily_log.at(-1)).toMatchObject({ notes: 'half typed' });
});

test('giving up on a lost session goes to the demo and stays there', async ({ page, farm }) => {
  const dialogs = answerDialogs(page);
  await farm.open(page);
  await expect(shown(page, /Sold 12 eggs/)).toBeVisible();
  await page.getByRole('button', { name: 'Add daily log' }).click();
  await farm.broadcast(page, 'SIGNED_OUT');
  await button(page, 'Continue in demo').click();
  await expect(pantry(page)).toBeVisible();
  expect(dialogs.messages[0]).toContain('Continue in the demo?');
  // The live form is closed, so it can't be saved to the demo.
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.reload();
  await expect(pantry(page)).toBeVisible();
  await expect(signedOut(page)).toHaveCount(0);
});

test('a form opened in the demo is closed by signing in', async ({ page, farm }) => {
  await page.goto('/');
  await expect(pantry(page)).toBeVisible();
  await page.getByRole('button', { name: 'Add daily log' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await farm.broadcast(page, 'SIGNED_IN');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(shown(page, /Sold 12 eggs/)).toBeVisible();
});

test('a failed sign-out says so; a real one goes to the demo', async ({ page, farm }) => {
  farm.signOut = 'unreachable';
  await farm.open(page);
  await page.getByRole('button', { name: 'Open menu' }).click();
  await button(page, 'Sign out').click();
  await expect(shown(page, /Could not sign out/)).toBeVisible();
  await expect(shown(page, 'Live database')).toBeVisible();

  farm.signOut = 'ok';
  await button(page, 'Sign out').click();
  await expect(shown(page, 'Demo sandbox')).toBeVisible();
  await expect(signedOut(page)).toHaveCount(0);
});

test('an expired session while offline refuses to load instead of showing zeros', async ({ page, farm }) => {
  const dialogs = answerDialogs(page);
  await page.clock.install();
  await farm.open(page, { expiresIn: 400 });
  await expect(shown(page, /Sold 12 eggs/)).toBeVisible();
  farm.refresh = 'unreachable';
  await page.clock.fastForward(460_000);
  await button(page, 'Adjust').click();
  await expect(async () => {
    await page.clock.fastForward(4000);
    expect(dialogs.messages.join()).toContain('your sign-in could not be confirmed');
  }).toPass();
  await expect(shown(page, /Sold 12 eggs/)).toBeVisible();
  // That no request was sent without a session is checked after every test (fakeSupabase.ts).
});
