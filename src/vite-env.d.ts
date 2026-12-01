/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BACKEND?: string;
  readonly VITE_API_URL?: string;
  readonly VITE_UPLOAD_URL?: string;
  readonly VITE_APP_TITLE?: string;
  readonly VITE_CURRENCY?: string;
  readonly VITE_REFRESH_SECONDS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Set in vite.config.ts: 'api' normally, 'local' (demo) for `npm run dev` without a DATABASE_URL. */
declare const __DEFAULT_BACKEND__: 'api' | 'local';
