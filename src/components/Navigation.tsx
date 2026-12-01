import type { Tab } from '../types/types';
import { useState } from 'react';
import { useDemo } from '../context/DemoContext';
import { demoStore } from '../demo/demoStore';
import Sheet from './Sheet';
import SignInForm from './SignInForm';
import ExportData from './ExportData';
import { Chevron } from './ui';
import { TAB_TITLES, NAV_LABELS, BOTTOM_TABS_LEFT, BOTTOM_TABS_RIGHT, MENU_TABS } from './navigationConfig';

// ---------- Header ----------

interface MonthSwitcherProps {
  label: string;
  onPrev: () => void;
  onNext: () => void;
  nextDisabled: boolean;
}

interface HeaderProps {
  title: string;
  onOpenMenu: () => void;
  /** Month switcher shown on month-scoped screens (Overview). */
  month?: MonthSwitcherProps;
}

function MonthSwitcher({ label, onPrev, onNext, nextDisabled }: MonthSwitcherProps) {
  const arrow =
    'grid h-8 w-8 cursor-pointer place-items-center rounded-md bg-transparent text-muted hover:bg-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent';
  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-edge bg-surface p-0.5">
      <button type="button" onClick={onPrev} aria-label="Previous month" className={arrow}>
        <Chevron className="rotate-90" />
      </button>
      <span className="min-w-16 text-center font-mono text-xs">{label}</span>
      <button type="button" onClick={onNext} disabled={nextDisabled} aria-label="Next month" className={arrow}>
        <Chevron className="-rotate-90" />
      </button>
    </div>
  );
}

/** Demo / Admin badge, shown in the menu's Data section. */
function ModeBadge() {
  const { isDemo, authReady } = useDemo();
  if (!authReady) return null;
  return (
    <span
      className={`rounded-md px-2 py-1 font-mono text-[10px] leading-none font-medium tracking-[.1em] uppercase ${
        isDemo ? 'bg-gift-bg text-gift' : 'bg-income-bg text-income'
      }`}
    >
      {isDemo ? 'Demo' : 'Admin'}
    </span>
  );
}

export function Header({ title, onOpenMenu, month }: HeaderProps) {
  return (
    <header className="sticky top-0 z-[5] flex items-center justify-between gap-3 border-b border-line bg-app px-5 py-3.5">
      <h1 className="m-0 min-w-0 truncate text-2xl font-semibold tracking-[-.02em]">{title}</h1>

      <div className="flex flex-none items-center gap-2">
        {month && <MonthSwitcher {...month} />}
        <button
          onClick={onOpenMenu}
          aria-label="Open menu"
          className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg border border-edge bg-surface text-ink hover:bg-subtle"
        >
          {/* Menu icon (three lines) — reads as "more pages & settings" better than "⋯". */}
          <svg className="h-[18px] w-[18px]" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" aria-hidden="true">
            <path d="M3 5h12M3 9h12M3 13h12" />
          </svg>
        </button>
      </div>
    </header>
  );
}

// ---------- Bottom tab bar ----------

interface BottomNavProps {
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
  /** Opens the daily log sheet. */
  onAdd: () => void;
}

function NavTab({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`relative grid h-[52px] cursor-pointer place-items-center bg-transparent ${active ? 'text-ink' : 'text-muted'}`}
    >
      {/* Active marker pinned to the top edge, outside the layout, so the label stays centred. */}
      {active && <span className="absolute top-1 left-1/2 h-[3px] w-[18px] -translate-x-1/2 rounded-sm bg-ink" aria-hidden="true" />}
      <span className={`text-xs ${active ? 'font-semibold' : 'font-normal'}`}>{label}</span>
    </button>
  );
}

export function BottomNav({ activeTab, setActiveTab, onAdd }: BottomNavProps) {
  const tab = (id: Tab) => (
    <NavTab key={id} label={NAV_LABELS[id] ?? TAB_TITLES[id]} active={activeTab === id} onClick={() => setActiveTab(id)} />
  );

  return (
    <nav className="fixed bottom-0 left-1/2 z-10 grid w-full max-w-[440px] -translate-x-1/2 grid-cols-5 items-center border-t border-line bg-surface px-2 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom))]">
      {BOTTOM_TABS_LEFT.map(tab)}
      <div className="grid place-items-center">
        <button
          type="button"
          onClick={onAdd}
          aria-label="Add daily log"
          className="grid h-[52px] w-[52px] cursor-pointer place-items-center rounded-[14px] bg-ink text-app active:bg-ink-pressed"
        >
          {/* Drawn plus (not a text "+") so it sits exactly in the centre. */}
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2.75} strokeLinecap="round" aria-hidden="true">
            <path d="M12 4.5v15M4.5 12h15" />
          </svg>
        </button>
      </div>
      {BOTTOM_TABS_RIGHT.map(tab)}
    </nav>
  );
}

// ---------- "More" menu (header) ----------

interface MoreMenuProps {
  open: boolean;
  onClose: () => void;
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
}

function AccountSection() {
  // Mode is derived from the Supabase session in DemoContext; signing in/out updates it automatically.
  const { isDemo, isLive, authReady, user, signOut } = useDemo();
  const [showLogin, setShowLogin] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    setSignOutError(null);
    setSignOutError(await signOut());
    setSigningOut(false);
  };

  const handleResetDemo = () => {
    if (!window.confirm('Reset the demo sandbox back to its sample data?')) return;
    demoStore.reset();
    // Reload so every page re-reads the fresh sample data.
    window.location.reload();
  };

  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-xs text-muted">Data</span>
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="flex items-center gap-2 text-sm font-medium">
              <ModeBadge />
              {!authReady ? 'Checking sign-in…' : isDemo ? 'Demo sandbox' : 'Live database'}
            </span>
            {/* Wrap rather than cut off; overflow-wrap:anywhere also breaks long email addresses. */}
            <span className="text-xs text-muted [overflow-wrap:anywhere]">
              {!authReady ? '' : isDemo ? 'Sample data only — nothing is saved to the farm records.' : `Signed in as ${user?.email ?? 'admin'}`}
            </span>
          </div>
          {authReady && !(showLogin && isDemo) && (
            <button
              onClick={() => (isDemo ? setShowLogin(true) : handleSignOut())}
              disabled={signingOut}
              className="shrink-0 cursor-pointer text-[13px] font-medium underline underline-offset-[3px] disabled:opacity-50"
            >
              {isDemo ? 'Sign in' : signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          )}
        </div>

        {signOutError && !isDemo && <p role="alert" className="m-0 text-xs text-expense">{signOutError}</p>}

        {isLive && <ExportData />}

        {showLogin && isDemo && (
          <SignInForm cancelLabel="Cancel" onCancel={() => setShowLogin(false)} onSignedIn={() => setShowLogin(false)} />
        )}

        {isDemo && !showLogin && (
          <button onClick={handleResetDemo} className="cursor-pointer self-start text-xs text-muted underline underline-offset-[3px] hover:text-ink">
            Reset demo data
          </button>
        )}
      </div>
    </div>
  );
}

export function MoreMenu({ open, onClose, activeTab, setActiveTab }: MoreMenuProps) {
  return (
    <Sheet open={open} title="More" onClose={onClose} fullScreen>
      <div className="flex flex-col gap-2.5">
        <span className="text-xs text-muted">Pages</span>
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          {MENU_TABS.map((id, i) => (
            <button
              key={id}
              onClick={() => {
                setActiveTab(id);
                onClose();
              }}
              className={`flex h-12 w-full cursor-pointer items-center justify-between px-3.5 text-left text-sm hover:bg-app ${i ? 'border-t border-divider' : ''} ${activeTab === id ? 'font-semibold' : ''}`}
            >
              {TAB_TITLES[id]}
              <Chevron size={20} className="-rotate-90 text-muted" />
            </button>
          ))}
        </div>
      </div>

      <AccountSection />
    </Sheet>
  );
}
