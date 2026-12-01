import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

/**
 * App updates. A new version is downloaded in the background and waits: reloading by itself could
 * throw away a half-filled form. It is used once the user agrees, or after the app was fully closed.
 *
 * - waiting: downloaded, not in use yet
 * - active: another tab switched to it; this tab only needs to reload
 */
type UpdateState = 'none' | 'waiting' | 'active';

/** Reload anyway if a waiting version doesn't take over in this time. */
const ACTIVATE_TIMEOUT_MS = 3000;

let state: UpdateState = 'none';
let reloadRequested = false;
const listeners = new Set<() => void>();

const setState = (next: UpdateState) => {
  state = next;
  listeners.forEach((listener) => listener());
};

const activateWaiting = registerSW({
  immediate: true,
  onNeedRefresh: () => setState('waiting'),
  // The new version took over. Only reload the tab where that was asked for.
  onNeedReload: () => {
    if (reloadRequested) window.location.reload();
    else setState('active');
  },
  // Not an error: the app works without it, e.g. where the browser blocks service workers.
  onRegisterError: (err) => console.warn('Could not register for updates:', err),
});

/** Reload the app, switching to a new version if one is ready. */
export function reloadApp() {
  if (state !== 'waiting') {
    window.location.reload();
    return;
  }
  reloadRequested = true;
  void activateWaiting();
  window.setTimeout(() => window.location.reload(), ACTIVATE_TIMEOUT_MS);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** True while a new version is ready to use. */
export const useUpdateReady = () => useSyncExternalStore(subscribe, () => state !== 'none');
