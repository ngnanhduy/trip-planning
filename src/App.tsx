import { useEffect } from 'react';
import { backendMode, config } from './config';
import { Header } from './components/Header';
import { TripList } from './components/TripList';
import { TripView } from './components/TripView';
import { useI18n } from './i18n';
import { useHashRoute } from './lib/hooks';
import { ConfirmProvider } from './state/confirm';
import { DataProvider, useData } from './state/DataContext';
import { ToastProvider } from './state/toast';

function SetupHint() {
  const { t } = useI18n();
  if (backendMode !== 'api') return null;
  return <p className="muted small">{t.app.setupHint}</p>;
}

function Content() {
  const { t } = useI18n();
  const route = useHashRoute();
  const { loaded, error, refresh } = useData();

  if (!loaded && error) {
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

  if (!loaded) {
    return (
      <div className="loading">
        <div className="spinner" aria-hidden="true" />
        <span className="muted">{t.app.loading}</span>
      </div>
    );
  }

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
