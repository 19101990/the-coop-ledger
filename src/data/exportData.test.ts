import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
interface Reply {
  data: Row[] | null;
  count: number | null;
  error: { message: string } | null;
}

// Stand-in for the Supabase query chain: from().select().order().range()
const db = vi.hoisted(() => ({ reply: (() => ({})) as unknown as (table: string, from: number, to: number) => Reply }));
vi.mock('../supabaseClient', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({ order: () => ({ range: async (from: number, to: number) => db.reply(table, from, to) }) }),
    }),
  },
}));

const { createBackup } = await import('./exportData');

let tables: Record<string, Row[]>;
/** Most rows the server gives per request. */
let serverLimit: number;

beforeEach(() => {
  tables = {};
  serverLimit = 1000;
  db.reply = (table, from, to) => {
    const rows = tables[table] ?? [];
    return { data: rows.slice(from, Math.min(to + 1, from + serverLimit)), count: rows.length, error: null };
  };
});

const ids = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));

describe('createBackup', () => {
  it('includes every table, also empty ones', async () => {
    tables.sales = [{ id: 1, customer_name: 'Anna', price: 6 }];
    const { backup, counts } = await createBackup();
    expect(Object.keys(backup.tables)).toHaveLength(10);
    expect(backup.tables.sales).toEqual([{ id: 1, customer_name: 'Anna', price: 6 }]);
    expect(backup.tables.breeds).toEqual([]);
    expect(counts).toContainEqual({ label: 'Sales', rows: 1 });
  });

  it('reads past the first 1000 rows', async () => {
    tables.transactions = ids(2500);
    expect((await createBackup()).backup.tables.transactions).toEqual(ids(2500));
  });

  it('gets every row when the server gives fewer per request', async () => {
    serverLimit = 100;
    tables.daily_log = ids(350);
    expect((await createBackup()).backup.tables.daily_log).toEqual(ids(350));
  });

  it('leaves out old passwords', async () => {
    tables.customers = [{ id: 1, name: 'Anna', secret_pass: 'old' }];
    const { backup } = await createBackup();
    expect(backup.tables.customers).toEqual([{ id: 1, name: 'Anna' }]);
    expect(JSON.stringify(backup)).not.toContain('secret_pass');
  });

  it('fails rather than leaving rows out', async () => {
    db.reply = (table) => ({ data: [], count: table === 'sales' ? 3 : 0, error: null });
    await expect(createBackup()).rejects.toThrow('sales changed or was incomplete');
    db.reply = () => ({ data: [], count: null, error: null });
    await expect(createBackup()).rejects.toThrow('could not be checked');
  });

  it('fails when a table cannot be read', async () => {
    db.reply = (table) =>
      table === 'breeds' ? { data: null, count: null, error: { message: 'no access' } } : { data: [], count: 0, error: null };
    await expect(createBackup()).rejects.toMatchObject({ message: 'no access' });
  });
});
