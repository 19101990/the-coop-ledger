import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Self-hosted Geist (Fontsource): same files Google Fonts served, but from our own domain and
// preloaded (see vite.config.ts), so text doesn't wait on a third-party stylesheet.
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './index.css'
// Registers for app updates. Before App, so updates still arrive if App can't start.
import './pwa'
import App from './App.tsx'
import CrashNotice, { CrashScreen } from './components/CrashNotice'
import ErrorBoundary from './components/ErrorBoundary'
import { configProblem } from './supabaseClient'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {configProblem ? (
      <CrashScreen title="The app isn’t set up">
        <CrashNotice message={`${configProblem} Add it to the app’s environment settings and deploy again.`} />
      </CrashScreen>
    ) : (
      <ErrorBoundary
        fallback={() => (
          <CrashScreen title="Something went wrong">
            <CrashNotice message="The app ran into a problem. Records you already saved are not affected, but anything you were typing is lost." />
          </CrashScreen>
        )}
      >
        <App />
      </ErrorBoundary>
    )}
  </StrictMode>,
)
