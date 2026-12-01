// Vercel Function: every file in /api becomes an endpoint, so this is served at /api/data.
// `npm run dev` serves it too (see server/devApi.ts).
import { handleDataRequest } from '../server/dataApi.js';

export default {
  fetch: handleDataRequest,
};
