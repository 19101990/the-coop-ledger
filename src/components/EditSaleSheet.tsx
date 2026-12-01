import { useState } from 'react';
import type { SaleEntry } from '../types/types';
import { useDemo } from '../context/DemoContext';
import Sheet from './Sheet';
import DateSelector from './DateSelector';
import MoneyInput from './MoneyInput';
import { Button, Field, PrimaryButton, Segmented, Select } from './ui';
import { formatEUR, todayLocal } from '../utils/format';
import { errorMessage } from '../utils/errors';
import { parseMoney, toMoneyInput } from '../utils/money';
import { deleteSale, loadSaleStock, oversellWarning, updateSale, type SaleChangeResult } from '../data/saleEffects';

const PRICE_PER_EGG = 0.5;

interface EditSaleSheetProps {
  sale: SaleEntry | null;
  customers: string[];
  onClose: () => void;
  /** Called after a successful save or delete so the list can reload. */
  onChanged: () => void;
}

/**
 * Edit or delete a recorded sale. Pantry stock and the sale's ledger income entry are
 * kept in sync (see data/saleEffects). Mount with a fresh `key` per sale.
 */
export default function EditSaleSheet({ sale, customers, onClose, onChanged }: EditSaleSheetProps) {
  const { isDemo, triggerDemoToast } = useDemo();

  const [customer, setCustomer] = useState(sale?.customerName ?? '');
  const [eggs, setEggs] = useState(String(sale?.amountBoxes ?? ''));
  const [status, setStatus] = useState<SaleEntry['status']>(sale?.status ?? 'Paid');
  const [price, setPrice] = useState(sale ? toMoneyInput(sale.price) : '');
  const [date, setDate] = useState(sale?.date || todayLocal());
  const [busy, setBusy] = useState(false);

  if (!sale) return null;

  const eggCount = parseInt(eggs) || 0;
  // Null when the price is missing or unclear; the sale can't be saved then.
  const priceValue = status === 'Gift' ? 0 : parseMoney(price);
  // Keep the sale's own customer selectable even if they're no longer in the active list.
  const customerOptions = customers.includes(sale.customerName) ? customers : [sale.customerName, ...customers];

  const report = (result: SaleChangeResult, done: string) => {
    if (result.ledgerSynced) {
      triggerDemoToast(done);
    } else {
      alert(`${done}\n\nThe matching income entry in the Ledger couldn't be found (it may have been edited there), so the Ledger was left unchanged — please check it.`);
    }
    onChanged();
  };

  const handleSave = async () => {
    if (eggCount <= 0 || !customer || priceValue === null || busy) return;
    setBusy(true);
    try {
      // Only the extra eggs come out of the pantry; the others were taken when the sale was recorded.
      const extraEggs = eggCount - sale.amountBoxes;
      if (extraEggs > 0) {
        const warning = oversellWarning(await loadSaleStock(isDemo), extraEggs);
        if (warning && !window.confirm(warning)) return;
      }
      const result = await updateSale(isDemo, sale, { customerName: customer, eggs: eggCount, price: priceValue, status, date });
      report(result, isDemo ? 'Demo: sale updated in the sandbox' : 'Sale updated');
    } catch (err) {
      console.error('Failed to update sale:', err);
      alert(`Saving failed: ${errorMessage(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (busy || !window.confirm('Delete this sale? Its eggs go back into the pantry and its income entry is removed from the Ledger.')) return;
    setBusy(true);
    try {
      const result = await deleteSale(isDemo, sale);
      report(result, isDemo ? 'Demo: sale deleted from the sandbox' : 'Sale deleted');
    } catch (err) {
      console.error('Failed to delete sale:', err);
      alert(`Deletion failed: ${errorMessage(err)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open title="Edit sale" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <Field label="Customer">
          <Select onPage value={customer} onChange={(e) => setCustomer(e.target.value)}>
            {customerOptions.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </Field>

        <label className="flex items-baseline gap-2 border-b border-ink pb-2">
          <input
            type="text"
            inputMode="numeric"
            aria-label="Eggs sold"
            value={eggs}
            onChange={(e) => setEggs(e.target.value.replace(/\D/g, ''))}
            className="min-w-0 flex-1 border-0 bg-transparent font-mono text-[32px] font-medium tracking-[-.03em] text-ink outline-none"
          />
          <span className="text-[15px] text-muted">eggs</span>
        </label>

        <div className="grid grid-cols-2 items-end gap-2.5">
          <Field label="Payment">
            <Segmented
              options={[{ value: 'Paid', label: 'Paid' }, { value: 'Gift', label: 'Gift' }]}
              value={status}
              onChange={(v) => {
                setStatus(v);
                // Back to paid from a gift: start from the usual price per egg.
                if (v === 'Paid' && !parseMoney(price)) setPrice(toMoneyInput(eggCount * PRICE_PER_EGG));
              }}
            />
          </Field>
          <Field label={status === 'Gift' ? 'Price · gift' : priceValue === null ? 'Price · e.g. 6,50' : 'Price'}>
            <MoneyInput
              onPage
              label="Price"
              disabled={status === 'Gift'}
              value={status === 'Gift' ? '0,00' : price}
              onChange={setPrice}
            />
          </Field>
        </div>

        <DateSelector value={date} onChange={setDate} label="Date of sale" />

        <div className="grid grid-cols-2 gap-2">
          <Button variant="danger" onClick={handleDelete} disabled={busy}>
            Delete sale
          </Button>
          <PrimaryButton size="md" onClick={handleSave} disabled={eggCount <= 0 || priceValue === null || busy}>
            {busy ? 'Saving…' : status === 'Gift' ? 'Save gift' : priceValue === null ? 'Enter a price' : `Save · ${formatEUR(priceValue)}`}
          </PrimaryButton>
        </div>
      </div>
    </Sheet>
  );
}
