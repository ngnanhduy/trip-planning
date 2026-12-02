import { useState, type FormEvent } from 'react';
import { useI18n } from '../i18n';
import { useUserName } from '../state/userName';
import { Icon } from './Icon';
import { Modal } from './Modal';

interface NameDialogProps {
  onClose: () => void;
  /** Why the name is needed. Defaults to the general hint. */
  hint?: string;
  /** Called with the saved name, before the dialog closes. */
  onSaved?: (name: string) => void;
}

export function NameDialog({ onClose, hint, onSaved }: NameDialogProps) {
  const { t } = useI18n();
  const [name, setName] = useUserName();
  const [value, setValue] = useState(name);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    setName(value);
    onSaved?.(value.trim());
    onClose();
  }

  return (
    <Modal title={t.nameDialog.title} onClose={onClose} size="sm">
      <form onSubmit={submit} className="form">
        <p className="muted">{hint ?? t.nameDialog.hint}</p>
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
