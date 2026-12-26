// Runs the whole app on this computer:  ADMIN_PASSWORD=... npm run dev  →  http://localhost:3000
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 3000);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const API = ['chat', 'health', 'image', 'search', 'session'];

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const api = /^\/api\/([a-z]+)$/.exec(url.pathname);
  try {
    if (api && API.includes(api[1])) {
      const { default: handler } = await import(`../api/${api[1]}.js`);
      const chunks = []; for await (const c of req) chunks.push(c);
      const out = await handler(new Request(url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
      res.writeHead(out.status, Object.fromEntries(out.headers));
      if (out.body) for await (const c of out.body) res.write(c);
      res.end(); return;
    }
    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).slice(1);
    const file = path.resolve(root, rel);
    if (rel !== 'index.html' && !file.startsWith(path.join(root, 'assets') + path.sep)) throw new Error('not found');
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data);
  } catch { if (!res.headersSent) res.writeHead(404); res.end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`Cerevik Pro is running at http://localhost:${port}`));
