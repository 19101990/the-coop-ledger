import { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import { useDemo } from '../context/DemoContext';
import { useRefresh } from '../context/RefreshContext';
import { demoStore } from '../demo/demoStore';
import FormInput from './FormInput';
import LoadFailed from './LoadFailed';
import Sheet from './Sheet';
import { PrimaryButton, Section } from './ui';
import { errorMessage } from '../utils/errors';

interface PantryCounts {
  boxes_for_sale: number;
  boxes_personal: number;
  loose_eggs: number;
}

/** Latest pantry counts. Throws if they can't be read, so a failure never looks like an empty pantry. */
async function loadPantry(isDemo: boolean): Promise<PantryCounts> {
  // 🛑 DEMO MODE — sample inventory only
  if (isDemo) return demoStore.getPantry();

  const { data, error } = await supabase
    .from('pantry_inventory')
    .select('*')
    .order('last_updated', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ?? { boxes_for_sale: 0, boxes_personal: 0, loose_eggs: 0 };
}

/** Pantry stock strip with an Adjust sheet (shown on the Overview tab). */
export default function PantrySection() {
  const { isDemo } = useDemo();
  const { refreshKey } = useRefresh();

  // Null until loaded: unknown counts show as dashes, never as 0.
  const [counts, setCounts] = useState<PantryCounts | null>(null);
  const [failedAt, setFailedAt] = useState<number | null>(null);

  const [editForSale, setEditForSale] = useState(0);
  const [editPersonal, setEditPersonal] = useState(0);
  const [editLoose, setEditLoose] = useState(0);

  const [isOpen, setIsOpen] = useState(false);
  const [opening, setOpening] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadPantry(isDemo)
      .then((latest) => {
        if (cancelled) return;
        setCounts(latest);
        setFailedAt(null);
      })
      .catch((error) => {
        console.error('Error fetching pantry inventory:', error);
        if (!cancelled) setFailedAt(refreshKey);
      });
    return () => {
      cancelled = true;
    };
  }, [isDemo, refreshKey]);

  // Read the stock again each time the Adjust form opens: saving replaces all three counts, so it
  // must not start from numbers that failed to load or are out of date.
  const openAdjust = async () => {
    if (opening) return;
    setOpening(true);
    try {
      const latest = await loadPantry(isDemo);
      setCounts(latest);
      setFailedAt(null);
      setEditForSale(latest.boxes_for_sale);
      setEditPersonal(latest.boxes_personal);
      setEditLoose(latest.loose_eggs);
      setIsOpen(true);
    } catch (error) {
      console.error('Error reading pantry before adjusting:', error);
      alert(`The current pantry counts could not be read, so they can't be adjusted right now: ${errorMessage(error)}`);
    } finally {
      setOpening(false);
    }
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const adjusted: PantryCounts = {
      boxes_for_sale: Number(editForSale),
      boxes_personal: Number(editPersonal),
      loose_eggs: Number(editLoose)
    };

    // 🛑 DEMO MODE
    if (isDemo) {
      demoStore.setPantry(adjusted);
      setCounts(adjusted);
      setIsOpen(false);
      setSaving(false);
      return;
    }

    // 🟢 LIVE MODE
    try {
      const { error } = await supabase
        .from('pantry_inventory')
        .insert([adjusted]);

      if (error) throw error;

      setCounts(adjusted);
      setIsOpen(false);
    } catch (error) {
      console.error('Error saving adjustment:', error);
      alert(`Failed to update inventory: ${errorMessage(error)}`);
    } finally {
      setSaving(false);
    }
  };

  const loading = counts === null && failedAt === null;
  const looseEggs = counts?.loose_eggs ?? 0;
  const potentialNewBoxes = Math.floor(looseEggs / 10);
  const remainingLoose = looseEggs % 10;

  const numericChange = (setter: (n: number) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (val === '' || /^\d+$/.test(val)) setter(val === '' ? 0 : Number(val));
  };

  const cells = [
    { label: 'For sale', n: counts?.boxes_for_sale, unit: 'boxes' },
    { label: 'Personal', n: counts?.boxes_personal, unit: 'boxes' },
    { label: 'Loose', n: counts?.loose_eggs, unit: 'eggs' },
  ];

  return (
    <>
      {/* While loading or after a failed load, the same card shows dashes instead of a spinner, so the page below doesn't jump. */}
      <Section title="Pantry" action={{ label: opening ? 'Loading…' : 'Adjust', onClick: openAdjust, underline: true }}>
        <div className="grid grid-cols-3 rounded-xl border border-line bg-surface" aria-busy={loading}>
          {cells.map((c, i) => (
            <div key={c.label} className={`flex flex-col gap-1 p-3.5 ${i ? 'border-l border-line' : ''}`}>
              <span className="text-[11px] text-muted">{c.label}</span>
              <span className="flex items-baseline gap-1">
                <span className="font-mono text-2xl font-medium tracking-[-.02em] tabular-nums">{c.n ?? '–'}</span>
                <span className="text-[11px] text-muted">{c.unit}</span>
              </span>
            </div>
          ))}
        </div>
        {failedAt !== null && <LoadFailed inline what="the pantry" failedAt={failedAt} stale={counts !== null} />}
        {potentialNewBoxes > 0 && (
          <p className="m-0 px-0.5 text-right text-xs text-muted">
            Enough loose to pack {potentialNewBoxes} box{potentialNewBoxes > 1 ? 'es' : ''}
            {remainingLoose > 0 ? `, ${remainingLoose} left over` : ''}
          </p>
        )}
      </Section>

      <Sheet open={isOpen} title="Adjust pantry" onClose={() => setIsOpen(false)}>
        <form onSubmit={handleSaveAdjustment} className="flex flex-col gap-4">
          <p className="m-0 text-[13px] text-pretty text-muted">
            Correct the counts for breakage, kitchen use or a stock check. Logs and sales update the pantry automatically.
            {isDemo && ' In demo mode this only changes the sandbox.'}
          </p>

          <div className="flex flex-col gap-3">
            <FormInput onPage label="Boxes for sale" type="text" inputMode="numeric" pattern="[0-9]*" value={editForSale} onChange={numericChange(setEditForSale)} className="font-mono" />
            <FormInput onPage label="Boxes for personal use" type="text" inputMode="numeric" pattern="[0-9]*" value={editPersonal} onChange={numericChange(setEditPersonal)} className="font-mono" />
            <FormInput onPage label="Loose eggs" type="text" inputMode="numeric" pattern="[0-9]*" value={editLoose} onChange={numericChange(setEditLoose)} className="font-mono" />
          </div>

          <PrimaryButton type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save counts'}
          </PrimaryButton>
        </form>
      </Sheet>
    </>
  );
}
