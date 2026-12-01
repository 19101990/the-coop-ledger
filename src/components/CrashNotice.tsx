import { reloadApp } from '../pwa';
import { Button, PrimaryButton } from './ui';

interface CrashNoticeProps {
  /** What went wrong, for the user. */
  message: string;
  /** Render the crashed part again without reloading the app. */
  onRetry?: () => void;
}

/** Shown by an ErrorBoundary in place of the part that crashed. */
export default function CrashNotice({ message, onRetry }: CrashNoticeProps) {
  return (
    <div role="alert" className="flex flex-col gap-4">
      <p className="m-0 text-sm text-muted">{message}</p>
      <div className="flex flex-col gap-2">
        {onRetry && (
          <PrimaryButton type="button" size="md" onClick={onRetry}>
            Try again
          </PrimaryButton>
        )}
        <Button onClick={reloadApp}>Reload app</Button>
      </div>
    </div>
  );
}

/** Whole-page version, when nothing else can be shown. */
export function CrashScreen({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-[440px] flex-col justify-center gap-4 bg-app p-5">
      <h1 className="m-0 text-2xl font-semibold tracking-[-.02em]">{title}</h1>
      {children}
    </div>
  );
}
