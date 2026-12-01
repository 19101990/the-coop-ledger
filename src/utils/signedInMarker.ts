/**
 * Remembers on this device that someone signed in and hasn't signed out. Supabase reports "no session"
 * both for visitors and for an admin whose session was lost; this tells the two apart, so a lost
 * session never drops the admin into the demo. Holds no personal data.
 */
const KEY = 'coop-signed-in';

// Used when browser storage is blocked.
let fallback = false;

export const wasSignedIn = (): boolean => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return fallback;
  }
};

export const setSignedIn = (signedIn: boolean): void => {
  fallback = signedIn;
  try {
    if (signedIn) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the fallback above lasts until the page is reloaded.
  }
};
