import { useState } from 'react';
import { reloadApp, useUpdateReady } from '../pwa';
import { TextButton } from './ui';

/** Offers a new version of the app. Sits below sheets, so it never covers a form opened in one. */
export default function UpdatePrompt() {
  const ready = useUpdateReady();
  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);

  if (!ready || dismissed) return null;

  const handleUpdate = () => {
    setUpdating(true);
    reloadApp();
  };

  return (
    <div
      role="status"
      className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] left-1/2 z-[15] flex w-[calc(100%-40px)] max-w-[400px] -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-edge bg-surface px-3.5 py-2 shadow-lg"
    >
      <span className="flex flex-col text-[13px]">
        <span className="font-medium">New version ready</span>
        <span className="text-muted">Save your entries before updating.</span>
      </span>
      <span className="flex flex-none gap-3">
        <TextButton disabled={updating} onClick={() => setDismissed(true)}>
          Later
        </TextButton>
        <TextButton tone="ink" disabled={updating} onClick={handleUpdate}>
          {updating ? 'Updating…' : 'Update'}
        </TextButton>
      </span>
    </div>
  );
}
