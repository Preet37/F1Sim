// A read-only file server for the bake pages: this repository's three.js and
// tools, and the folder the scans were downloaded into. Loopback only.
import http from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, resolve, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const need = createRequire(import.meta.url);
const three = resolve(dirname(need.resolve('three')), '..');
const meshopt = dirname(need.resolve('meshoptimizer/simplifier'));
const TYPE = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.gltf': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

export function serve(port, downloads) {
  const roots = { '/three/': three, '/meshopt/': meshopt, '/tools/': here, '/dl/': resolve(downloads) };
  return new Promise((ok) => {
    const s = http.createServer((q, r) => {
      const url = decodeURIComponent(q.url.split('?')[0]), at = Object.keys(roots).find((p) => url.startsWith(p));
      const file = at && resolve(roots[at], url.slice(at.length));
      if (!file || !file.startsWith(roots[at])) { r.writeHead(404).end(); return; }
      try {
        const { size } = statSync(file);
        r.writeHead(200, { 'content-type': TYPE[extname(file)] ?? 'application/octet-stream', 'content-length': size });
        createReadStream(file).pipe(r);
      } catch { r.writeHead(404).end(); }
    }).listen(port, '127.0.0.1', () => ok(s));
  });
}
