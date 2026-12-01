// Vercel Function served at /api/upload (photo uploads). `npm run dev` serves it too.
import { handleUploadRequest } from '../server/uploadApi.js';

export default {
  fetch: handleUploadRequest,
};
