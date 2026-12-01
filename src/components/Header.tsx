import { useState } from 'react';
import { config } from '../config';
import { relativeTime } from '../lib/format';
import { useNow } from '../lib/hooks';
import { useData } from '../state/DataContext';
import { useUserName } from '../state/userName';
import { Icon } from './Icon';
import { NameDialog } from './NameDialog';

function SyncButton() {
  const { syncing, error, lastSynced, refresh } = useData();
  const now = useNow(15_000);
  const label = error ? 'Sync failed' : lastSynced ? `Synced ${relativeTime(lastSynced, now)}` : 'Loading…';
  return (
    <button
      type="button"
      className={`sync-btn ${error ? 'is-error' : ''}`}
      onClick={() => void refresh()}
      title={error ?? 'Refresh now'}
      aria-label={`Refresh. ${label}`}
    >
      <Icon name="refresh" size={16} className={syncing ? 'spin' : ''} />
      <span className="hide-sm">{label}</span>
    </button>
  );
}

export function Header() {
  const [name] = useUserName();
  const [editingName, setEditingName] = useState(false);

  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <a href="#/" className="brand">
          <span className="brand-logo" aria-hidden="true">
            🌲
          </span>
          <span className="brand-name">{config.appTitle}</span>
        </a>
        <div className="topbar-actions">
          <SyncButton />
          <button type="button" className="name-chip" onClick={() => setEditingName(true)} title="Change your name">
            <Icon name="user" size={16} />
            <span>{name || 'Your name'}</span>
          </button>
        </div>
      </div>
      {editingName && <NameDialog onClose={() => setEditingName(false)} />}
    </header>
  );
}
