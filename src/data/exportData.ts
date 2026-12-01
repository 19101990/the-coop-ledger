/** Builds a complete copy of the farm records, to keep as a backup file. Live data only. */
import { supabase } from '../supabaseClient';

/** Every table, with what it's called in the app and a column that keeps the pages in a fixed order. */
const TABLES = [
  { name: 'sales', label: 'Sales', orderBy: 'id' },
  { name: 'transactions', label: 'Ledger entries', orderBy: 'id' },
  { name: 'daily_log', label: 'Daily logs', orderBy: 'id' },
  { name: 'pantry_inventory', label: 'Pantry history', orderBy: 'id' },
  { name: 'customers', label: 'Customers', orderBy: 'id' },
  { name: 'flock_members', label: 'Birds', orderBy: 'id' },
  { name: 'flock_logs', label: 'Old flock counts', orderBy: 'created_at' },
  { name: 'breeds', label: 'Breeds', orderBy: 'id' },
  { name: 'transaction_categories', label: 'Categories', orderBy: 'id' },
  { name: 'legacy_yearly_ledger', label: 'Earlier years', orderBy: 'id' },
] as const;

/** Left over from an early version of the app; may hold an old password, so it stays out of the file. */
const SECRET_COLUMN = 'secret_pass';

const PAGE = 1000;

type Row = Record<string, unknown>;

export interface Backup {
  app: 'the-coop-ledger';
  /** Raise when the file's structure changes. */
  format: 1;
  exportedAt: string;
  tables: Record<string, Row[]>;
}

export interface BackupResult {
  backup: Backup;
  /** Rows per table, for checking that nothing is missing. */
  counts: { label: string; rows: number }[];
}

async function readTable(name: string, orderBy: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (;;) {
    const { data, count, error } = await supabase
      .from(name)
      .select('*', { count: 'exact' })
      .order(orderBy, { ascending: true })
      .range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    if (count === null) throw new Error(`the number of rows in ${name} could not be checked.`);
    rows.push(...(data as Row[]));
    if (rows.length === count) return rows;
    // Never save a partial table: the server returned too few rows, or they changed while reading.
    if (data.length === 0 || rows.length > count) throw new Error(`${name} changed or was incomplete. Please try again.`);
  }
}

const withoutSecret = (row: Row): Row => Object.fromEntries(Object.entries(row).filter(([column]) => column !== SECRET_COLUMN));

/** Read every table in full. Throws if any of them can't be read completely. */
export async function createBackup(): Promise<BackupResult> {
  const tables = await Promise.all(TABLES.map(({ name, orderBy }) => readTable(name, orderBy)));
  return {
    backup: {
      app: 'the-coop-ledger',
      format: 1,
      exportedAt: new Date().toISOString(),
      tables: Object.fromEntries(TABLES.map(({ name }, i) => [name, tables[i].map(withoutSecret)])),
    },
    counts: TABLES.map(({ label }, i) => ({ label, rows: tables[i].length })),
  };
}
