import { useState } from 'react';
import { config } from '../config';
import { LOCALES, useI18n } from '../i18n';
import { relativeTime } from '../lib/format';
import { useNow } from '../lib/hooks';
import { useSyncStatus } from '../state/DataContext';
import { useUserName } from '../state/userName';
import { Icon } from './Icon';
import { NameDialog } from './NameDialog';

function SyncButton() {
  const { t } = useI18n();
  const { syncing, error, lastSynced, refresh } = useSyncStatus();
  const now = useNow(15_000);
  const label = error
    ? t.header.syncFailed
    : lastSynced
      ? t.header.synced(relativeTime(lastSynced, now))
      : t.header.loading;
  return (
    <button
      type="button"
      className={`sync-btn ${error ? 'is-error' : ''}`}
      onClick={() => void refresh()}
      title={error ?? t.header.refreshNow}
      aria-label={t.header.refreshLabel(label)}
    >
      <Icon name="refresh" size={16} className={syncing ? 'spin' : ''} />
      <span className="hide-sm">{label}</span>
    </button>
  );
}

/** VI | EN switch. The choice is remembered in this browser. */
function LanguageSwitch() {
  const { t, locale, setLocale } = useI18n();
  return (
    <div className="lang-switch" role="group" aria-label={t.header.language}>
      {LOCALES.map((l) => (
        <button
          key={l.id}
          type="button"
          lang={l.id}
          className={l.id === locale ? 'is-active' : ''}
          aria-pressed={l.id === locale}
          title={l.name}
          onClick={() => setLocale(l.id)}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}

export function Header() {
  const { t } = useI18n();
  const [name] = useUserName();
  const [editingName, setEditingName] = useState(false);

  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <a href="#/" className="brand">
          <span className="brand-logo" aria-hidden="true">
            🌲
          </span>
          <span className="brand-name">{config.appTitle || t.appTitle}</span>
        </a>
        <div className="topbar-actions">
          <SyncButton />
          <LanguageSwitch />
          <button type="button" className="name-chip" onClick={() => setEditingName(true)} title={t.header.changeName}>
            <Icon name="user" size={16} />
            <span>{name || t.common.yourName}</span>
          </button>
        </div>
      </div>
      {editingName && <NameDialog onClose={() => setEditingName(false)} />}
    </header>
  );
}
