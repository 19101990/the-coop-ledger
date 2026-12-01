import { useEffect } from 'react';
import { useDemo } from '../context/DemoContext';
import SignInForm from './SignInForm';

/**
 * Covers the app while the admin's session is lost. The screens stay mounted underneath, so
 * anything typed is still there after signing in again, and nothing is saved to the demo by mistake.
 */
export default function SessionGate() {
  const { sessionLost, user, continueInDemo } = useDemo();

  useEffect(() => {
    if (!sessionLost) return;
    // Escape would close a sheet underneath and lose what was typed in it.
    const stopEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', stopEscape, true);
    return () => window.removeEventListener('keydown', stopEscape, true);
  }, [sessionLost]);

  if (!sessionLost) return null;

  const offline = sessionLost === 'offline';
  const title = offline ? 'Can’t confirm your sign-in' : 'You’ve been signed out';

  const handleContinueInDemo = () => {
    if (user && !window.confirm('Continue in the demo? Anything you typed but didn’t save will be lost.')) return;
    continueInDemo();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-40 overflow-y-auto bg-app">
      <div className="mx-auto flex min-h-full max-w-[440px] flex-col justify-center gap-4 p-5">
        <div className="flex flex-col gap-1.5">
          <h2 className="m-0 text-2xl font-semibold tracking-[-.02em]">{title}</h2>
          <p className="m-0 text-sm text-muted">
            {offline
              ? 'The server can’t be reached. Check your connection and try again. You are still signed in on this device.'
              : user
                ? 'Your session ended. Sign in again to carry on. Anything you were typing is still there.'
                : 'Your session ended. Sign in again to see the farm records.'}
          </p>
        </div>
        {offline ? (
          // A full reload, because the auth client waits a minute before retrying a failed refresh.
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-11 cursor-pointer rounded-lg bg-ink text-sm font-medium text-app active:bg-ink-pressed"
          >
            Try again
          </button>
        ) : (
          <SignInForm initialEmail={user?.email} cancelLabel="Continue in demo" onCancel={handleContinueInDemo} />
        )}
      </div>
    </div>
  );
}
