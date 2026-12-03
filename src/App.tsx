import { useEffect } from 'react';
import { backendMode, config } from './config';
import { Header } from './components/Header';
import { Loading } from './components/Loading';
import { TripList } from './components/TripList';
import { TripView } from './components/TripView';
import { useI18n } from './i18n';
import { useHashRoute } from './lib/hooks';
import { ConfirmProvider } from './state/confirm';
import { DataProvider, useData, useSyncStatus } from './state/DataContext';
import { ToastProvider } from './state/toast';

function SetupHint() {
  const { t } = useI18n();
  if (backendMode !== 'api') return null;
  return <p className="muted small">{t.app.setupHint}</p>;
}

/** Before any data: a spinner, or why the first sync failed. */
function FirstLoad() {
  const { t } = useI18n();
  const { error, refresh } = useSyncStatus();

  if (error) {
    return (
      <div className="empty">
        <div className="empty-emoji" aria-hidden="true">
          ⚠️
        </div>
        <h2>{t.app.loadFailed}</h2>
        <p className="error-text">{error}</p>
        <SetupHint />
        <button type="button" className="btn primary" onClick={() => void refresh()}>
          {t.common.tryAgain}
        </button>
      </div>
    );
  }

  return <Loading />;
}

function Content() {
  const route = useHashRoute();
  const { loaded } = useData();
  if (!loaded) return <FirstLoad />;
  return route.name === 'trip' ? <TripView key={route.id} id={route.id} tab={route.tab} /> : <TripList />;
}

export default function App() {
  // Reading the language here re-renders the whole app when it changes, including dates and amounts.
  const { t } = useI18n();
  const title = config.appTitle || t.appTitle;
  useEffect(() => {
    document.title = title;
  }, [title]);

  return (
    <ToastProvider>
      <ConfirmProvider>
        <DataProvider>
          <Header />
          {backendMode === 'local' && (
            <div className="banner">
              <div className="container">{t.app.demoBanner}</div>
            </div>
          )}
          <main className="container main">
            <Content />
          </main>
        </DataProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}
