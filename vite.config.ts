import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite';

/**
 * Serves the serverless functions in /api during `vite dev` and `vite preview`,
 * so local development behaves like the Vercel deployment.
 */
function resolveApiFile(root: string, pathname: string): string | null {
  const segments = pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  let dir = path.join(root, 'api');
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.startsWith('_') || seg.includes('..')) return null;
    const isLast = i === segments.length - 1;
    if (isLast) {
      const direct = path.join(dir, `${seg}.ts`);
      if (fs.existsSync(direct)) return direct;
    } else if (fs.existsSync(path.join(dir, seg)) && fs.statSync(path.join(dir, seg)).isDirectory()) {
      dir = path.join(dir, seg);
      continue;
    }
    // Dynamic segment: [param] directory or [param].ts file
    const entries = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
    const dynamic = entries.find(e => /^\[[^\]]+\](\.ts)?$/.test(e) && (isLast ? e.endsWith('.ts') : !e.endsWith('.ts')));
    if (!dynamic) return null;
    if (isLast) return path.join(dir, dynamic);
    dir = path.join(dir, dynamic);
  }
  return null;
}

function apiRoutes(): Plugin {
  const attach = (server: Pick<ViteDevServer, 'middlewares'>, load: (file: string) => Promise<Record<string, unknown>>) => {
    server.middlewares.use(async (req, res, next) => {
      if (!req.url || !req.url.startsWith('/api/')) return next();
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const file = resolveApiFile(process.cwd(), url.pathname);
      if (!file) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'not_found', message: `No API route for ${url.pathname}` }));
        return;
      }
      try {
        const mod = await load(file);
        const method = (req.method || 'GET').toUpperCase();
        const handler = mod[method] as ((r: Request) => Promise<Response> | Response) | undefined;
        if (typeof handler !== 'function') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'method_not_allowed', message: `${method} is not supported here.` }));
          return;
        }
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) {
          if (typeof v === 'string') headers.set(k, v);
        }
        const request = new Request(url, {
          method,
          headers,
          body: method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks)
        });
        const response = await handler(request);
        res.statusCode = response.status;
        response.headers.forEach((value, key) => res.setHeader(key, value));
        res.end(Buffer.from(await response.arrayBuffer()));
      } catch (e) {
        console.error('[api] handler error', e);
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'internal_error', message: 'API handler failed.' }));
      }
    });
  };

  return {
    name: 'caresync-api-routes',
    configureServer(server) {
      attach(server, file => server.ssrLoadModule(file));
    },
    async configurePreviewServer(server) {
      const { createServer } = await import('vite');
      const loader = await createServer({ server: { middlewareMode: true }, appType: 'custom', configFile: false });
      attach(server, file => loader.ssrLoadModule(file));
    }
  };
}

export default defineConfig(({ mode }) => {
  // Make server-side secrets from .env files available to the /api handlers in dev.
  const env = loadEnv(mode, process.cwd(), '');
  for (const [k, v] of Object.entries(env)) {
    if (process.env[k] === undefined) process.env[k] = v;
  }

  return {
    plugins: [react(), tailwindcss(), apiRoutes()],
    build: {
      rollupOptions: {
        output: {
          // Split stable third-party code into cacheable vendor chunks.
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'vendor-react';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (/node_modules\/(react-markdown|remark-|rehype-|mdast-|micromark|unified|unist-|hast-|vfile|property-information|space-separated|comma-separated|decode-named|character-|ccount|devlop|estree|html-url|longest-streak|markdown-table|trim-lines|zwitch|bail|trough|is-plain-obj|extend|style-to|inline-style)/.test(id)) return 'vendor-markdown';
            return 'vendor';
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR can be disabled with DISABLE_HMR=true (used by AI Studio to avoid flicker during edits).
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
