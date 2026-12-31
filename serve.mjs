// node serve.mjs  ->  http://localhost:8080
// Serves index.html and passes /3dbag/* on to api.3dbag.nl (used only if the browser may not call it directly).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
const page = new URL('./index.html', import.meta.url), port = process.env.PORT || 8080;
http.createServer(async (q, r) => {
  try {
    if (q.url.startsWith('/3dbag/latest/features/')) {
      const u = await fetch('https://api.3dbag.nl' + q.url.slice(6));
      r.writeHead(u.status, { 'content-type': 'application/json', 'cache-control': 'max-age=86400' });
      return r.end(Buffer.from(await u.arrayBuffer()));
    }
    if (q.url.split('?')[0] != '/') { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    r.end(await readFile(page));
  } catch (e) { r.writeHead(502); r.end(String(e.message)); }
}).listen(port, '127.0.0.1', () => console.log(`Utrecht on foot: http://localhost:${port}`));
