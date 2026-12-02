import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Modal } from '../components/Modal';
import { useI18n } from '../i18n';

export interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  /** Text on the confirm button. */
  confirmLabel?: string;
  /** A red button, and Cancel has the focus: for deleting things. */
  danger?: boolean;
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Confirm | null>(null);

/** In-app "Are you sure?" dialogs, instead of the browser's window.confirm(). */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [request, setRequest] = useState<ConfirmOptions | null>(null);
  const resolveRef = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback<Confirm>((options) => {
    resolveRef.current?.(false); // a newer question replaces one still open
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
      setRequest(options);
    });
  }, []);

  function answer(ok: boolean) {
    resolveRef.current?.(ok);
    resolveRef.current = null;
    setRequest(null);
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && (
        <Modal title={request.title} size="sm" onClose={() => answer(false)}>
          <div className="form">
            {request.message && <p className="confirm-message">{request.message}</p>}
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => answer(false)} autoFocus={request.danger}>
                {t.common.cancel}
              </button>
              <button
                type="button"
                className={`btn ${request.danger ? 'danger' : 'primary'}`}
                onClick={() => answer(true)}
                autoFocus={!request.danger}
              >
                {request.confirmLabel ?? t.pickers.ok}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): Confirm {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used inside <ConfirmProvider>');
  return ctx;
}
