import { existsSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { join } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

type Handler = (request: Request) => Response | Promise<Response>;

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/**
 * Serves the functions in /api during `npm run dev`, the way Vercel does in production,
 * so local development needs no Vercel CLI.
 */
function devApi(): Plugin {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const name = /^\/api\/([\w-]+)\/?$/.exec(url.pathname)?.[1];
        if (!name || !existsSync(join(server.config.root, 'api', `${name}.ts`))) return next();
        try {
          const mod = (await server.ssrLoadModule(`/api/${name}.ts`)) as {
            default?: { fetch?: Handler };
            [method: string]: unknown;
          };
          const method = req.method ?? 'GET';
          const handler = (mod.default?.fetch ?? mod[method]) as Handler | undefined;
          if (typeof handler !== 'function') {
            res.statusCode = 405;
            res.end();
            return;
          }
          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (typeof value === 'string') headers.set(key, value);
          }
          const body = method === 'GET' || method === 'HEAD' ? undefined : new Uint8Array(await readBody(req));
          const response = await handler(new Request(url, { method, headers, body }));
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          if (err instanceof Error) server.ssrFixStacktrace(err);
          next(err);
        }
      });
    },
  };
}

/**
 * Starts reading the data from a small script at the top of the page, so the request runs while the
 * browser is still downloading the app's code instead of after it. The app picks up the response
 * (see `readAll` in src/data/apiBackend.ts).
 */
function prefetchData(apiUrl: string): Plugin {
  // `<` escaped so the URL can't close the script tag.
  const url = JSON.stringify(apiUrl).replace(/</g, '\\u003c');
  return {
    name: 'prefetch-data',
    transformIndexHtml: () => [
      {
        tag: 'script',
        // First in <head>: a script after the stylesheet <link> would wait for the stylesheet to load.
        injectTo: 'head-prepend',
        children: `window.__initialData=fetch(${url},{cache:'no-store'}).catch(function(){return null})`,
      },
    ],
  };
}

export default defineConfig(({ command, mode }) => {
  // Make server-side settings from .env.local (e.g. DATABASE_URL) visible to the /api routes in `npm run dev`.
  for (const [key, value] of Object.entries(loadEnv(mode, process.cwd(), ''))) process.env[key] ??= value;
  const hasDatabase = Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);
  // Production builds use the /api database. Local dev without DATABASE_URL falls back to demo mode.
  const defaultBackend = command === 'serve' && !hasDatabase ? 'local' : 'api';
  // The same choice and URL as src/config.ts makes.
  const forced = (process.env.VITE_BACKEND ?? '').trim();
  const usesApi = (forced === 'api' || forced === 'local' ? forced : defaultBackend) === 'api';
  const apiUrl = (process.env.VITE_API_URL ?? '').trim() || '/api/data';

  return {
    plugins: [react(), devApi(), usesApi && prefetchData(apiUrl)],
    // Relative asset paths: the build also works from a sub-folder on any static host.
    base: './',
    define: {
      __DEFAULT_BACKEND__: JSON.stringify(defaultBackend),
    },
  };
});
