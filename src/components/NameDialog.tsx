import { useState, type FormEvent } from 'react';
import { useUserName } from '../state/userName';
import { Modal } from './Modal';

export function NameDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useUserName();
  const [value, setValue] = useState(name);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    setName(value);
    onClose();
  }

  return (
    <Modal title="What's your name?" onClose={onClose} size="sm">
      <form onSubmit={submit} className="form">
        <p className="muted">Shown next to the plans you add, so your friends know who suggested what.</p>
        <label className="field">
          <span>Your name</span>
          <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. Duy" maxLength={40} />
        </label>
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!value.trim()}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
