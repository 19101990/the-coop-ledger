import { useState } from 'react';
import { createBackup, type BackupResult } from '../data/exportData';
import { todayLocal } from '../utils/format';
import { errorMessage } from '../utils/errors';

function saveFile(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Not right away: some browsers still read it after the click.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Downloads all farm records as one backup file. Shown in the menu while signed in. */
export default function ExportData() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ file: string; counts: BackupResult['counts'] } | null>(null);

  const handleExport = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const { backup, counts } = await createBackup();
      const file = `coop-backup-${todayLocal()}.json`;
      saveFile(file, JSON.stringify(backup, null, 2));
      setDone({ file, counts });
    } catch (err) {
      console.error('Backup failed:', err);
      setError(`No backup was made: ${errorMessage(err)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5 border-t border-divider pt-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sm font-medium">Backup</span>
          <span className="text-xs text-muted">All records in one file. Contains customer names, so keep it private.</span>
        </div>
        <button
          type="button"
          onClick={handleExport}
          disabled={busy}
          className="shrink-0 cursor-pointer text-[13px] font-medium underline underline-offset-[3px] disabled:opacity-50"
        >
          {busy ? 'Preparing…' : 'Download'}
        </button>
      </div>

      {error && <p role="alert" className="m-0 text-xs text-expense">{error}</p>}

      {done && (
        <div role="status" className="flex flex-col gap-1.5 text-xs text-muted">
          <span className="[overflow-wrap:anywhere]">Download started: {done.file}</span>
          <ul className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-1 p-0">
            {done.counts.map(({ label, rows }) => (
              <li key={label} className="flex justify-between gap-2">
                <span>{label}</span>
                <span className="font-mono tabular-nums">{rows}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
