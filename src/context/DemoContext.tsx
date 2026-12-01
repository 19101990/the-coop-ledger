import React, { createContext, useContext, useState, useEffect } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../supabaseClient';
import { setSignedIn, wasSignedIn } from '../utils/signedInMarker';

/** How long startup waits for the sign-in check before saying the server can't be reached. */
const SIGN_IN_CHECK_TIMEOUT_MS = 6000;

/**
 * - checking: startup, not known yet
 * - demo: a visitor, or signed out on purpose
 * - live: signed in
 * - ended: the session was lost; sign in again
 * - offline: signed in on this device, but the server couldn't confirm it at startup
 */
interface AuthState {
  status: 'checking' | 'demo' | 'live' | 'ended' | 'offline';
  /** Kept when the session ends, so the same person can carry on. */
  user: User | null;
}

interface DemoContextType {
  /** True for visitors and after signing out. A lost session is not demo mode (see `sessionLost`). */
  isDemo: boolean;
  /** True once the screens can be shown: in the demo, or with a known user. */
  authReady: boolean;
  /** True while signed in with a working session. */
  isLive: boolean;
  /** Set while the admin's session is lost; SessionGate then covers the app. */
  sessionLost: 'ended' | 'offline' | null;
  /** Sign out on purpose. Returns an error message if it failed. */
  signOut: () => Promise<string | null>;
  /** Give up on a lost session and switch to the demo. */
  continueInDemo: () => void;
  user: User | null;
  demoMessage: string | null;
  triggerDemoToast: (msg?: string) => void;
}

const DemoContext = createContext<DemoContextType | undefined>(undefined);

export const DemoProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [{ status, user }, setAuth] = useState<AuthState>({ status: 'checking', user: null });
  const [demoMessage, setDemoMessage] = useState<string | null>(null);

  useEffect(() => {
    const signedIn = (sessionUser: User) => {
      setSignedIn(true);
      setAuth({ status: 'live', user: sessionUser });
    };
    const noSession = (prev: AuthState): AuthState =>
      wasSignedIn() ? { status: 'ended', user: prev.user } : { status: 'demo', user: null };
    // The startup check must not undo something that happened while it was running.
    const ifUndecided = (next: (prev: AuthState) => AuthState) =>
      setAuth((prev) => (prev.status === 'checking' || prev.status === 'offline' ? next(prev) : prev));

    supabase.auth
      .getSession()
      .then(({ data: { session }, error }) => {
        if (session) signedIn(session.user);
        // Couldn't be refreshed (no connection, server down): the session is still stored on the device.
        else if (error) ifUndecided((prev) => ({ ...prev, status: 'offline' }));
        else ifUndecided(noSession);
      })
      .catch((err) => {
        console.error('Sign-in check failed:', err);
        ifUndecided((prev) => (wasSignedIn() ? { ...prev, status: 'offline' } : noSession(prev)));
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) signedIn(session.user);
      // An empty INITIAL_SESSION also covers "couldn't be refreshed"; getSession above tells them apart.
      else if (event === 'SIGNED_OUT') setAuth(noSession);
    });

    // Offline, the auth client keeps retrying for about 30 seconds before it gives an answer.
    const timer = window.setTimeout(() => {
      if (wasSignedIn()) setAuth((prev) => (prev.status === 'checking' ? { ...prev, status: 'offline' } : prev));
    }, SIGN_IN_CHECK_TIMEOUT_MS);

    return () => {
      subscription.unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  const isDemo = status === 'demo';
  const authReady = isDemo || user !== null;
  const isLive = status === 'live';
  const sessionLost = status === 'ended' || status === 'offline' ? status : null;

  const signOut = async () => {
    // Cleared first: SIGNED_OUT (here and in other tabs) then reads as signing out on purpose.
    setSignedIn(false);
    try {
      const { error } = await supabase.auth.signOut();
      if (!error) return null;
      console.error('Sign out failed:', error);
    } catch (err) {
      console.error('Sign out failed:', err);
    }
    setSignedIn(true);
    return 'Could not sign out. Check your connection and try again.';
  };

  const continueInDemo = () => {
    setSignedIn(false);
    setAuth({ status: 'demo', user: null });
  };

  const triggerDemoToast = (msg = "Demo Mode: Transaction simulated locally.") => {
    setDemoMessage(msg);
    setTimeout(() => setDemoMessage(null), 3500);
  };

  return (
    <DemoContext.Provider value={{ isDemo, authReady, isLive, sessionLost, user, signOut, continueInDemo, demoMessage, triggerDemoToast }}>
      {children}
      {demoMessage && (
        <div
          role="status"
          className="fixed bottom-[88px] left-1/2 z-50 w-max max-w-[calc(100%-40px)] -translate-x-1/2 rounded-lg bg-ink px-4 py-2.5 text-[13px] text-app shadow-lg"
        >
          {demoMessage}
        </div>
      )}
    </DemoContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useDemo = () => {
  const context = useContext(DemoContext);
  if (!context) {
    throw new Error('useDemo must be used within a DemoProvider');
  }
  return context;
};
