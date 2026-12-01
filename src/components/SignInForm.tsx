import { useState } from 'react';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { supabase } from '../supabaseClient';

interface SignInFormProps {
  initialEmail?: string;
  cancelLabel: string;
  onCancel: () => void;
  onSignedIn?: () => void;
}

/** Email and password form. DemoContext notices the new session by itself. */
export default function SignInForm({ initialEmail = '', cancelLabel, onCancel, onSignedIn }: SignInFormProps) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErrorMsg('');
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (!error) onSignedIn?.();
      else if (isAuthRetryableFetchError(error)) setErrorMsg('Could not reach the server. Check your connection and try again.');
      else if (error.code === 'invalid_credentials') setErrorMsg('Invalid credentials.');
      else setErrorMsg(`Sign in failed: ${error.message}`);
    } catch (err) {
      console.error('Sign in failed:', err);
      setErrorMsg('Sign in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    'h-11 w-full rounded-lg border border-edge bg-surface px-3 text-[15px] text-ink outline-none focus:border-ink';

  return (
    <form onSubmit={handleLogin} className="flex flex-col gap-2">
      {errorMsg && <p role="alert" className="m-0 text-xs text-expense">{errorMsg}</p>}
      <input type="email" placeholder="Email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} required />
      <input type="password" placeholder="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} required />
      <div className="flex gap-2 pt-1">
        <button type="button" onClick={onCancel} className="h-11 flex-1 cursor-pointer rounded-lg text-sm text-muted hover:bg-subtle">
          {cancelLabel}
        </button>
        <button type="submit" disabled={busy} className="h-11 flex-1 cursor-pointer rounded-lg bg-ink text-sm font-medium text-app active:bg-ink-pressed disabled:opacity-50">
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </div>
    </form>
  );
}
