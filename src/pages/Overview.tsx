import { useEffect, useState } from 'react';
import type { TransactionEntry } from '../types/types';
import { supabase } from '../supabaseClient';
import { useDemo } from '../context/DemoContext';
import { useRefresh } from '../context/RefreshContext';
import { demoStore } from '../demo/demoStore';
import PageContainer from '../components/PageContainer';
import LoadingSpinner from '../components/LoadingSpinner';
import LoadFailed from '../components/LoadFailed';
import NetResultCard from '../components/NetResultCard';
import PantrySection from '../components/PantrySection';
import { Card, EmptyState, ScopeToggle, Section } from '../components/ui';
import { rowDivider } from '../components/uiStyles';
import TransactionRow from '../components/TransactionRow';
import {
  formatDayMonthMaybeYear,
  formatEUR,
  formatMonthLong,
  monthRange,
  type YearMonth,
} from '../utils/format';
import { compareNewestFirst } from '../utils/transactions';
import { fetchAllPages } from '../utils/supabasePaging';

interface OverviewProps {
  month: YearMonth;
  /** Switch to the Ledger tab. */
  onViewLedger: () => void;
}

interface OverviewSale {
  customer_name: string;
  amount_boxes: number | string;
  price: number | string;
  status: 'Paid' | 'Gift';
  date: string;
}

interface OverviewData {
  transactions: TransactionEntry[];
  sales: OverviewSale[];
}

async function loadOverview(isDemo: boolean, month: YearMonth): Promise<OverviewData> {
  const { from, to } = monthRange(month);

  // 🛑 DEMO MODE — sample data only
  if (isDemo) {
    return {
      transactions: demoStore.getTransactions().filter((t) => t.date >= from && t.date < to),
      sales: demoStore.getSalesBetween(from, to),
    };
  }

  // 🟢 LIVE MODE
  const [txRes, salesRes] = await Promise.all([
    supabase
      .from('transactions')
      .select('id, date, type, category, description, amount')
      .gte('date', from)
      .lt('date', to)
      .order('date', { ascending: false })
      .order('id', { ascending: false }),
    supabase.from('sales').select('customer_name, amount_boxes, price, status, date').gte('date', from).lt('date', to),
  ]);

  if (txRes.error) throw txRes.error;
  if (salesRes.error) throw salesRes.error;

  return {
    transactions: (txRes.data ?? []).map((t) => ({ ...t, amount: Number(t.amount) })),
    sales: salesRes.data ?? [],
  };
}

const CUSTOMERS_COLLAPSED = 5;

export default function Overview({ month, onViewLedger }: OverviewProps) {
  const { isDemo } = useDemo();
  const { refreshKey } = useRefresh();
  const monthKey = `${month.year}-${month.month}`;

  // Data is tagged with the month it belongs to, so a stale response never shows under a new month.
  const [loaded, setLoaded] = useState<{ key: string; data: OverviewData } | null>(null);
  const [failed, setFailed] = useState<{ key: string; at: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadOverview(isDemo, month)
      .then((data) => {
        if (!cancelled) {
          setLoaded({ key: monthKey, data });
          setFailed(null);
        }
      })
      .catch((err) => {
        console.error('Failed to load overview:', err);
        if (!cancelled) setFailed({ key: monthKey, at: refreshKey });
      });
    return () => {
      cancelled = true;
    };
    // `month` is fully described by monthKey. A refresh keeps the current month's data on screen meanwhile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo, monthKey, refreshKey]);

  const data = loaded?.key === monthKey ? loaded.data : null;
  const failedAt = failed?.key === monthKey ? failed.at : null;
  const monthName = formatMonthLong(month);

  return (
    <PageContainer>
      {failedAt !== null && (
        <Card padded={false}>
          <LoadFailed what={monthName} failedAt={failedAt} stale={data !== null} />
        </Card>
      )}
      {!data ? (
        failedAt === null && <LoadingSpinner message="Loading overview…" size="md" />
      ) : (
        <OverviewContent data={data} monthName={monthName} onViewLedger={onViewLedger} />
      )}

      {/* Outside the month-loading branch so they stay mounted across month switches:
          each keeps its month / all-time choice and loads all-time data only once.
          Hidden until the first month has loaded: otherwise they show first and then get pushed
          ~600px down when the cards above appear (the main layout shift on mobile PageSpeed). */}
      <div hidden={!loaded} className="flex flex-col gap-6">
        <CategoriesSection monthTransactions={data?.transactions ?? null} monthFailedAt={failedAt} monthName={monthName} />
        <CustomersSection monthSales={data?.sales ?? null} monthFailedAt={failedAt} monthName={monthName} />
      </div>
    </PageContainer>
  );
}

function OverviewContent({
  data,
  monthName,
  onViewLedger,
}: {
  data: OverviewData;
  monthName: string;
  onViewLedger: () => void;
}) {
  const { transactions } = data;

  const income = transactions.filter((t) => t.type === 'income').reduce((sum, t) => sum + t.amount, 0);
  const expense = transactions.filter((t) => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);

  return (
    <>
      <NetResultCard periodLabel={monthName} totals={{ income, expense }} />

      <PantrySection />

      <Section title="Recent entries" action={{ label: 'View ledger →', onClick: onViewLedger }}>
        <Card padded={false}>
          {transactions.length === 0 ? (
            <EmptyState>No entries this month.</EmptyState>
          ) : (
            // Same order and row style as the Ledger list.
            [...transactions].sort(compareNewestFirst).slice(0, 5).map((t) => <TransactionRow key={t.id} tx={t} />)
          )}
        </Card>
      </Section>

    </>
  );
}

// ---------- Month / all-time sections ----------

/** Period shown by a section with its own switch: the header month, or everything. */
type Scope = 'month' | 'all';

const scopeOptions = (monthName: string) => [
  { value: 'month' as const, label: monthName },
  { value: 'all' as const, label: 'All time' },
];

/**
 * Data that doesn't depend on the month, loaded once per mode.
 * Lives in sections rendered outside the month-loading branch, so it survives month switches.
 */
function useAllTime<T>(load: (isDemo: boolean) => Promise<T[]>, what: string) {
  const { isDemo } = useDemo();
  const { refreshKey } = useRefresh();
  const [rows, setRows] = useState<T[] | null>(null);
  const [failedAt, setFailedAt] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    load(isDemo)
      .then((r) => {
        if (cancelled) return;
        setRows(r);
        setFailedAt(null);
      })
      .catch((err) => {
        console.error(`Failed to load all-time ${what}:`, err);
        if (!cancelled) setFailedAt(refreshKey);
      });
    return () => {
      cancelled = true;
    };
    // `load` is a module-level function; only the mode and refreshes matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo, refreshKey]);

  return { rows, failedAt };
}

// ---------- Categories ----------

type CategoryTx = Pick<TransactionEntry, 'type' | 'category' | 'amount'>;

async function loadAllTransactions(isDemo: boolean): Promise<CategoryTx[]> {
  if (isDemo) return demoStore.getTransactions();
  const rows = await fetchAllPages<CategoryTx>((from, to) =>
    supabase.from('transactions').select('type, category, amount').order('id', { ascending: true }).range(from, to)
  );
  return rows.map((t) => ({ ...t, amount: Number(t.amount) }));
}

interface CategoriesSectionProps {
  monthTransactions: CategoryTx[] | null;
  monthFailedAt: number | null;
  monthName: string;
}

function CategoriesSection({ monthTransactions, monthFailedAt, monthName }: CategoriesSectionProps) {
  // Starts on the month, matching the net result card above.
  const [scope, setScope] = useState<Scope>('month');
  const allTime = useAllTime(loadAllTransactions, 'transactions');

  const transactions = scope === 'all' ? allTime.rows : monthTransactions;
  const failedAt = scope === 'all' ? allTime.failedAt : monthFailedAt;

  // Categories that had entries in the period, grouped by type, largest first.
  const group = (type: CategoryTx['type'], label: string) => {
    const totals: Record<string, number> = {};
    (transactions ?? []).filter((t) => t.type === type).forEach((t) => (totals[t.category] = (totals[t.category] || 0) + t.amount));
    const rows = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    return { type, label, rows, total: rows.reduce((sum, [, v]) => sum + v, 0) };
  };
  const groups = [group('income', 'Income'), group('expense', 'Expenses')].filter((g) => g.rows.length > 0);
  // One scale for every bar, so income and expense categories can be compared directly.
  const max = Math.max(1, ...groups.flatMap((g) => g.rows.map(([, v]) => v)));

  return (
    <Section
      title="Categories"
      control={<ScopeToggle label="Categories period" options={scopeOptions(monthName)} value={scope} onChange={setScope} />}
    >
      <Card padded={false}>
        {!transactions ? (
          failedAt !== null ? (
            <LoadFailed what="categories" failedAt={failedAt} />
          ) : (
            <LoadingSpinner message="Loading categories…" size="sm" />
          )
        ) : groups.length === 0 ? (
          <EmptyState>{scope === 'all' ? 'No entries yet.' : `No entries in ${monthName}.`}</EmptyState>
        ) : (
          groups.map((g) => (
            <div key={g.type} className={`flex flex-col gap-3 p-3.5 ${rowDivider}`}>
              <div className="flex items-baseline justify-between text-xs text-muted">
                <span className="flex items-center gap-1.5">
                  <span className={`h-2 w-2 rounded-xs ${g.type === 'income' ? 'bg-income' : 'bg-expense'}`} />
                  {g.label}
                </span>
                <span className={`font-mono tabular-nums ${g.type === 'income' ? 'text-income' : 'text-expense'}`}>
                  {formatEUR(g.type === 'income' ? g.total : -g.total)}
                </span>
              </div>
              {g.rows.map(([name, value]) => (
                <div key={name} className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-[13px]">
                    <span>{name}</span>
                    <span className="font-mono tabular-nums">{formatEUR(value)}</span>
                  </div>
                  <div className="h-1 rounded-sm bg-subtle">
                    <div
                      className={`h-1 rounded-sm ${g.type === 'income' ? 'bg-income' : 'bg-expense'}`}
                      style={{ width: `${(value / max) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ))
        )}
      </Card>
    </Section>
  );
}

// ---------- Customers ----------

async function loadAllPaidSales(isDemo: boolean): Promise<OverviewSale[]> {
  if (isDemo) return demoStore.getAllSales().filter((s) => s.status === 'Paid');
  return fetchAllPages<OverviewSale>((from, to) =>
    supabase
      .from('sales')
      .select('customer_name, amount_boxes, price, status, date')
      .eq('status', 'Paid')
      .order('id', { ascending: true })
      .range(from, to)
  );
}

/** Customers ranked by spend: paid sales only (gifts excluded). */
function summariseCustomers(sales: OverviewSale[]) {
  const map: Record<string, { name: string; spent: number; eggs: number; last: string }> = {};
  sales
    .filter((s) => s.status === 'Paid')
    .forEach((s) => {
      const c = (map[s.customer_name] ??= { name: s.customer_name, spent: 0, eggs: 0, last: '' });
      c.spent += Number(s.price) || 0;
      c.eggs += Math.round((Number(s.amount_boxes) || 0) * 10);
      if (s.date > c.last) c.last = s.date;
    });
  return Object.values(map).sort((a, b) => b.spent - a.spent || b.eggs - a.eggs);
}

interface CustomersSectionProps {
  monthSales: OverviewSale[] | null;
  monthFailedAt: number | null;
  monthName: string;
}

function CustomersSection({ monthSales, monthFailedAt, monthName }: CustomersSectionProps) {
  // Starts on all time.
  const [scope, setScope] = useState<Scope>('all');
  const [showAll, setShowAll] = useState(false);
  const allTime = useAllTime(loadAllPaidSales, 'sales');

  const sales = scope === 'all' ? allTime.rows : monthSales;
  const failedAt = scope === 'all' ? allTime.failedAt : monthFailedAt;
  const customers = sales ? summariseCustomers(sales) : [];
  const topSpend = customers[0]?.spent || 1;
  const visible = showAll ? customers : customers.slice(0, CUSTOMERS_COLLAPSED);

  return (
    <Section
      title="Customers"
      control={<ScopeToggle label="Customers period" options={scopeOptions(monthName)} value={scope} onChange={setScope} />}
    >
      <Card padded={false}>
        {!sales ? (
          failedAt !== null ? (
            <LoadFailed what="customers" failedAt={failedAt} />
          ) : (
            <LoadingSpinner message="Loading customers…" size="sm" />
          )
        ) : customers.length === 0 ? (
          <EmptyState>{scope === 'all' ? 'No paid sales yet.' : `No paid sales in ${monthName}.`}</EmptyState>
        ) : (
          <>
            {visible.map((c) => (
              <div key={c.name} className={`grid grid-cols-[minmax(0,1fr)_64px_68px] items-center gap-3 px-3.5 py-2 ${rowDivider}`}>
                <div className="flex min-w-0 flex-col gap-px">
                  <span className="truncate text-[13px] font-medium">{c.name}</span>
                  <span className="truncate text-[11px] text-muted">
                    Last {formatDayMonthMaybeYear(c.last)} · {c.eggs} eggs
                  </span>
                </div>
                <div className="h-1 overflow-hidden rounded-sm bg-subtle">
                  <div className="h-1 rounded-sm bg-income" style={{ width: `${(c.spent / topSpend) * 100}%` }} />
                </div>
                <span className="text-right font-mono text-[13px] text-income tabular-nums">{formatEUR(c.spent)}</span>
              </div>
            ))}
            {customers.length > CUSTOMERS_COLLAPSED && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="h-10 w-full cursor-pointer border-t border-divider bg-transparent text-[13px] text-muted hover:bg-app hover:text-ink"
              >
                {showAll ? `Show top ${CUSTOMERS_COLLAPSED}` : `Show all ${customers.length}`}
              </button>
            )}
          </>
        )}
      </Card>
    </Section>
  );
}
