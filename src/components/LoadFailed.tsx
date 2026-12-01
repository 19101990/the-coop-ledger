import { useRefresh } from '../context/RefreshContext';
import { TextButton } from './ui';

interface LoadFailedProps {
  /** What couldn't be loaded, e.g. "the ledger". */
  what: string;
  /** The `refreshKey` whose load failed. A newer key means a retry is running. */
  failedAt: number;
  /** True when earlier data is still on screen. */
  stale?: boolean;
  /** True outside a list card: lines up with the surrounding content instead of card padding. */
  inline?: boolean;
}

/** Notice for a failed load, so it never looks like there is simply no data. Retry reloads every screen. */
export default function LoadFailed({ what, failedAt, stale = false, inline = false }: LoadFailedProps) {
  const { refreshKey, notifyDataChanged } = useRefresh();
  const retrying = failedAt !== refreshKey;

  return (
    <div role="alert" className={`flex items-center justify-between gap-3 text-[13px] text-muted ${inline ? 'px-0.5' : 'px-3.5 py-2'}`}>
      <span>{stale ? `Could not refresh ${what}. Showing older data.` : `Could not load ${what}.`}</span>
      <TextButton tone="ink" className="flex-none" disabled={retrying} onClick={notifyDataChanged}>
        {retrying ? 'Retrying…' : 'Retry'}
      </TextButton>
    </div>
  );
}
