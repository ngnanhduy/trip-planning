import { useI18n } from '../i18n';

export function Loading() {
  const { t } = useI18n();
  return (
    <div className="loading">
      <div className="spinner" aria-hidden="true" />
      <span className="muted">{t.app.loading}</span>
    </div>
  );
}
