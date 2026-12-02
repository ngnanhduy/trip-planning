export type BackendMode = 'api' | 'local';

const env = import.meta.env;
const clean = (value: string | undefined) => (value ?? '').trim();

export const config = {
  /** Empty = the translated default title (`appTitle` in src/i18n). */
  appTitle: clean(env.VITE_APP_TITLE),
  currency: clean(env.VITE_CURRENCY).toUpperCase() || 'VND',
  apiUrl: clean(env.VITE_API_URL) || '/api/data',
  uploadUrl: clean(env.VITE_UPLOAD_URL) || '/api/upload',
  refreshSeconds: Math.max(5, Number(clean(env.VITE_REFRESH_SECONDS)) || 30),
};

function detectMode(): BackendMode {
  const forced = clean(env.VITE_BACKEND);
  if (forced === 'api' || forced === 'local') return forced;
  // The app's own database API. `npm run dev` without DATABASE_URL uses demo mode instead (see vite.config.ts).
  return __DEFAULT_BACKEND__;
}

export const backendMode: BackendMode = detectMode();
