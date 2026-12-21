import { defineConfig, loadEnv } from 'vite';

// In development, serve the Vercel functions in /api from the Vite server,
// so `npm run dev` runs the whole game (frontend + AI) on one port.
function vercelApi() {
  return {
    name: 'vercel-api-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/')) return next();
        const name = req.url.split('?')[0].slice(5).replace(/[^a-z0-9-]/gi, '');
        let mod;
        try {
          mod = await server.ssrLoadModule(`/api/${name}.js`);
        } catch {
          res.statusCode = 404;
          return res.end('{"error":"not found"}');
        }
        let raw = '';
        for await (const chunk of req) raw += chunk;
        try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }
        res.status = (code) => { res.statusCode = code; return res; };
        res.json = (obj) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); return res; };
        try {
          await mod.default(req, res);
        } catch (e) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: String(e.message || e) }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'OPENROUTER_');
  Object.assign(process.env, env);
  return {
    plugins: [vercelApi()],
    server: { host: true, port: 5173 },
  };
});
