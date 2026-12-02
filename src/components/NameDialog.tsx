import { useState, type FormEvent } from 'react';
import { useI18n } from '../i18n';
import { useUserName } from '../state/userName';
import { Icon } from './Icon';
import { Modal } from './Modal';

export function NameDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [name, setName] = useUserName();
  const [value, setValue] = useState(name);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    setName(value);
    onClose();
  }

  return (
    <Modal title={t.nameDialog.title} onClose={onClose} size="sm">
      <form onSubmit={submit} className="form">
        <p className="muted">{t.nameDialog.hint}</p>
        <label className="field">
          <span>{t.common.yourName}</span>
          <span className="input-wrap has-icon">
            <Icon name="user" size={16} className="input-icon" />
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={t.common.namePlaceholder}
              maxLength={40}
            />
          </span>
        </label>
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="submit" className="btn primary" disabled={!value.trim()}>
            {t.common.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}
