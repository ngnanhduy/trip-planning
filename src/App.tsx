import { backendMode } from './config';
import { Header } from './components/Header';
import { TripList } from './components/TripList';
import { TripView } from './components/TripView';
import { useHashRoute } from './lib/hooks';
import { DataProvider, useData } from './state/DataContext';
import { ToastProvider } from './state/toast';

function SetupHint() {
  if (backendMode !== 'api') return null;
  return (
    <p className="muted small">
      On Vercel: open your project → <b>Storage</b> → connect a <b>Supabase</b> database, then redeploy. Running locally:
      put <code>DATABASE_URL</code> in <code>.env.local</code> and restart <code>npm run dev</code>.
    </p>
  );
}

function Content() {
  const route = useHashRoute();
  const { loaded, error, refresh } = useData();

  if (!loaded && error) {
    return (
      <div className="empty">
        <div className="empty-emoji" aria-hidden="true">
          ⚠️
        </div>
        <h2>Couldn't load trips</h2>
        <p className="error-text">{error}</p>
        <SetupHint />
        <button type="button" className="btn primary" onClick={() => void refresh()}>
          Try again
        </button>
      </div>
    );
  }

  if (!loaded) {
    return (
      <div className="loading">
        <div className="spinner" aria-hidden="true" />
        <span className="muted">Loading trips…</span>
      </div>
    );
  }

  return route.name === 'trip' ? <TripView key={route.id} id={route.id} tab={route.tab} /> : <TripList />;
}

export default function App() {
  return (
    <ToastProvider>
      <DataProvider>
        <Header />
        {backendMode === 'local' && (
          <div className="banner">
            <div className="container">
              <b>Demo mode:</b> trips are saved only in this browser. To use the shared database, add{' '}
              <code>DATABASE_URL</code> to <code>.env.local</code> (see README.md).
            </div>
          </div>
        )}
        <main className="container main">
          <Content />
        </main>
      </DataProvider>
    </ToastProvider>
  );
}
