/// <reference lib="dom" />
import { test as base, type Page, type Route } from '@playwright/test';
import { toLocalISODate, todayLocal } from '../src/utils/format.ts';

/**
 * In-memory stand-in for Supabase, so signed-in (live) mode can be tested without the real database.
 * It covers the parts of the API the app uses. The app is built with this address (playwright.config.ts).
 */
const ADDRESS = 'http://127.0.0.1:54321';
const PUBLIC_KEY = 'e2e-placeholder-key';
/** Where the auth client keeps its session: derived from ADDRESS. */
const SESSION_KEY = 'sb-127-auth-token';

const HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': '*',
};

export type Row = Record<string, unknown>;
type ServerState = 'ok' | 'rejected' | 'unreachable';

const USER = {
  id: '00000000-0000-0000-0000-000000000001',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'farmer@example.com',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
};

function createSession(expiresIn: number) {
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const expiresAt = Math.floor(Date.now() / 1000) + expiresIn;
  const token = [part({ alg: 'HS256', typ: 'JWT' }), part({ sub: USER.id, exp: expiresAt, role: 'authenticated' }), 'c2ln'].join('.');
  return { access_token: token, refresh_token: 'refresh', token_type: 'bearer', expires_in: expiresIn, expires_at: expiresAt, user: USER };
}

export const daysAgo = (n: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toLocalISODate(d);
};

const NO_EGGS = {
  eggs_chocolate: 0, eggs_brown: 0, eggs_beige: 0, eggs_white: 0, eggs_olive: 0, eggs_blue: 0, eggs_nato: 0, eggs_perlhuhn: 0,
};

/** A daily log row with `brown` brown eggs. */
export const logRow = (id: number, date: string, brown: number): Row => ({
  id, date, created_at: `${date}T18:00:00Z`, ...NO_EGGS, eggs_brown: brown, boxes_for_sale: 0, boxes_personal: 0, notes: null,
});

const sampleTables = (): Record<string, Row[]> => ({
  customers: [
    { id: 1, name: 'Anna', is_active: true },
    { id: 2, name: 'Walk-in Customer', is_active: true },
  ],
  sales: [{ id: 1, customer_name: 'Anna', amount_boxes: 1.2, price: 6, status: 'Paid', date: todayLocal() }],
  transactions: [
    { id: 1, date: todayLocal(), type: 'income', category: 'Egg Sales', description: 'Sold 12 eggs to Anna', amount: 6, sale_id: null },
  ],
  pantry_inventory: [{ id: 1, boxes_for_sale: 5, boxes_personal: 1, loose_eggs: 7, last_updated: '2026-01-01T00:00:00Z' }],
  daily_log: [logRow(1, daysAgo(1), 9)],
  transaction_categories: [
    { id: 1, name: 'Feed', type: 'expense' },
    { id: 2, name: 'Egg Sales', type: 'income' },
  ],
  breeds: [{ id: 1, name: 'Marans' }],
  flock_members: [
    {
      id: 1, breed: 'Marans', sex: 'Hen', name: 'Bertha', status: 'Active', birth_year: 2024, hatch_date: null, color: null,
      band_number: null, notes: null, archive_date: null, archive_reason: null, created_at: '2026-01-01T00:00:00Z',
    },
  ],
  flock_logs: [],
  legacy_yearly_ledger: [{ id: 1, year: 2020, eggs_collected: 100, eggs_sold: 50, revenue: 25 }],
});

/** Query parameters that aren't column filters. */
const NOT_FILTERS = new Set(['select', 'order', 'limit', 'offset', 'columns', 'on_conflict']);

export class FakeSupabase {
  tables = sampleTables();
  /** Requests to refuse, e.g. "POST sales", "GET *". */
  failing = new Set<string>();
  /** Fails a read of this table that starts at this row. */
  failingPage: { table: string; offset: number } | null = null;
  /** Updates and deletes "succeed" without changing anything, as when access rules hide the row. */
  changesNothing = false;
  /** Most rows per request. */
  maxRows = 1000;
  /** Wait before answering (ms), e.g. to leave time for a second tap. */
  delay = 0;
  signIn: ServerState = 'ok';
  refresh: ServerState = 'ok';
  signOut: ServerState = 'ok';

  /** Every change that was asked for, e.g. "POST sales". */
  writes: string[] = [];
  reads = 0;
  /** Data requests made without a session; the app should never do this. */
  withoutSession = 0;

  private nextId = 1000;

  async attach(page: Page) {
    await page.route(`${ADDRESS}/**`, (route) => this.answer(route));
  }

  /** Open the app signed in. A negative `expiresIn` (seconds) is a session that has run out. */
  async open(page: Page, { expiresIn = 86_400, remembered = true } = {}) {
    await page.addInitScript(
      ([key, session, marker]) => {
        // Only on the first load, so later loads keep what the app did with it.
        if (sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem(key, session);
        if (marker) localStorage.setItem('coop-signed-in', '1');
      },
      [SESSION_KEY, JSON.stringify(createSession(expiresIn)), remembered ? '1' : ''] as const,
    );
    await page.goto('/');
  }

  /** Send a sign-in event, as another tab of the app would. */
  async broadcast(page: Page, event: 'SIGNED_IN' | 'SIGNED_OUT') {
    await page.evaluate(
      ([key, name, session]) => {
        if (session) localStorage.setItem(key, session);
        else localStorage.removeItem(key);
        new BroadcastChannel(key).postMessage({ event: name, session: session ? JSON.parse(session) : null });
      },
      [SESSION_KEY, event, event === 'SIGNED_IN' ? JSON.stringify(createSession(86_400)) : ''] as const,
    );
  }

  /** The pantry as the app reads it: the newest row. */
  get pantry() {
    const rows = [...this.tables.pantry_inventory].sort((a, b) => String(b.last_updated).localeCompare(String(a.last_updated)));
    const { boxes_for_sale, boxes_personal, loose_eggs } = rows[0] as Record<string, number>;
    return { forSale: boxes_for_sale, personal: boxes_personal, loose: loose_eggs, saleable: boxes_for_sale * 10 + loose_eggs };
  }

  private isFailing(method: string, table: string) {
    return this.failing.has(`${method} ${table}`) || this.failing.has(`${method} *`);
  }

  private async answer(route: Route) {
    const request = route.request();
    const url = new URL(request.url());
    const send = (status: number, body?: unknown, headers: Record<string, string> = {}) =>
      route.fulfill({
        status,
        headers: { ...HEADERS, ...headers },
        contentType: 'application/json',
        body: body === undefined ? '' : JSON.stringify(body),
      });

    if (request.method() === 'OPTIONS') return send(200);
    if (url.pathname.startsWith('/auth/')) return this.answerAuth(route, url, send);

    const table = url.pathname.split('/').pop() ?? '';
    const isRead = request.method() === 'GET' || request.method() === 'HEAD';
    const method = isRead ? 'GET' : request.method();
    if (isRead) this.reads++;
    else this.writes.push(`${method} ${table}`);

    if (this.delay) await new Promise((done) => setTimeout(done, this.delay));
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const pageFails = isRead && this.failingPage?.table === table && this.failingPage.offset === offset;
    if (this.isFailing(method, table) || pageFails) return send(400, { message: `simulated ${table} failure`, code: 'TEST' });
    if (!(table in this.tables)) return send(404, { message: `no table ${table}`, code: 'PGRST205' });

    const wantsRows = (request.headers().prefer ?? '').includes('return=representation');
    const all = this.tables[table];

    if (request.headers().authorization === `Bearer ${PUBLIC_KEY}`) {
      // Like row-level security: no rows, and no error.
      this.withoutSession++;
      return isRead ? send(200, []) : send(401, { message: 'new row violates row-level security policy', code: '42501' });
    }

    if (method === 'POST') {
      const sent = JSON.parse(request.postData() ?? '[]') as Row | Row[];
      const added = (Array.isArray(sent) ? sent : [sent]).map((row) => {
        const id = this.nextId++;
        // Later than the sample row, and in order.
        const now = new Date(Date.UTC(2030, 0, 1) + id).toISOString();
        return { id, created_at: now, ...(table === 'pantry_inventory' ? { last_updated: now } : {}), ...row };
      });
      all.push(...added);
      return send(201, wantsRows ? added : undefined);
    }

    const matching = all.filter((row) =>
      [...url.searchParams].every(([column, condition]) => {
        if (NOT_FILTERS.has(column)) return true;
        const [, operator, value] = /^(\w+)\.(.*)$/.exec(condition) ?? [];
        const actual = String(row[column]);
        if (operator === 'eq') return actual === value;
        if (operator === 'gte') return actual >= value;
        if (operator === 'lt') return actual < value;
        throw new Error(`FakeSupabase doesn't know the filter ${column}=${condition}`);
      }),
    );

    if (method === 'PATCH' || method === 'DELETE') {
      const changed = this.changesNothing ? [] : matching;
      if (method === 'PATCH') changed.forEach((row) => Object.assign(row, JSON.parse(request.postData() ?? '{}')));
      else this.tables[table] = all.filter((row) => !changed.includes(row));
      return wantsRows ? send(200, changed) : send(204);
    }

    const order = (url.searchParams.get('order') ?? '').split(',').filter(Boolean).map((o) => o.split('.'));
    const sorted = [...matching].sort((a, b) => {
      for (const [column, direction] of order) {
        const [x, y] = [a[column], b[column]];
        const difference = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
        if (difference) return direction === 'desc' ? -difference : difference;
      }
      return 0;
    });
    const limit = Math.min(Number(url.searchParams.get('limit') ?? this.maxRows), this.maxRows);
    const rows = sorted.slice(offset, offset + limit);
    const range = `${rows.length ? `${offset}-${offset + rows.length - 1}` : '*'}/${sorted.length}`;
    if (request.method() === 'HEAD') return send(200, undefined, { 'content-range': range });
    if ((request.headers().accept ?? '').includes('vnd.pgrst.object')) {
      return rows.length === 1 ? send(200, rows[0]) : send(406, { message: 'not a single row', code: 'PGRST116', details: `The result contains ${rows.length} rows` });
    }
    return send(200, rows, { 'content-range': range });
  }

  private answerAuth(route: Route, url: URL, send: (status: number, body?: unknown) => Promise<void>) {
    const isSignOut = url.pathname.endsWith('/logout');
    const isSignIn = url.searchParams.get('grant_type') === 'password';
    const state = isSignOut ? this.signOut : isSignIn ? this.signIn : this.refresh;
    if (state === 'unreachable') return route.abort('internetdisconnected');
    if (state === 'rejected') {
      const code = isSignIn ? 'invalid_credentials' : 'refresh_token_not_found';
      return send(400, { code, error_code: code, msg: 'rejected' });
    }
    return isSignOut ? send(204) : send(200, createSession(86_400));
  }
}

/** Playwright's `test` with a fake Supabase, not signed in until `farm.open(page)`. */
export const test = base.extend<{ farm: FakeSupabase }>({
  farm: async ({ page }, run) => {
    const farm = new FakeSupabase();
    await farm.attach(page);
    await run(farm);
    // Holds for every test: without a session the server would answer with convincing zeros.
    base.expect(farm.withoutSession, 'data requests without a session').toBe(0);
  },
});

/** Answer every confirm/alert, and collect the messages. */
export function answerDialogs(page: Page, accept = true) {
  const dialogs = { accept, messages: [] as string[] };
  page.on('dialog', (dialog) => {
    dialogs.messages.push(dialog.message());
    void (dialogs.accept ? dialog.accept() : dialog.dismiss());
  });
  return dialogs;
}

/** Text on the screen being shown (hidden screens stay mounted). */
export const shown = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true });

/** Button on the screen being shown. */
export const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name }).filter({ visible: true });

/** Open a screen from the header menu. */
export async function openFromMenu(page: Page, screen: 'Flock' | 'Reports') {
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('dialog', { name: 'More' }).getByRole('button', { name: screen, exact: true }).click();
}

export { expect } from '@playwright/test';
