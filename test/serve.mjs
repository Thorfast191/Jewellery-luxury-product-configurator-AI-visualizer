// Zero-dependency static file server for the local preview harness — serves
// the repo root so test/preview.html can load the real, shipped
// extensions/facet-configurator/assets/*.js|css via relative paths (i.e.
// this tests the actual files, not a copy). Not part of the shipped
// extension; dev tool only.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8080);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function dirname(p) {
  return p.replace(/[\/\\][^\/\\]*$/, '');
}

createServer(async (req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  const safePath = normalize(join(ROOT, urlPath === '/' ? '/test/preview.html' : urlPath));
  if (!safePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  try {
    const info = await stat(safePath);
    if (info.isDirectory()) throw new Error('is a directory');
    const body = await readFile(safePath);
    res.writeHead(200, { 'Content-Type': MIME[extname(safePath)] || 'application/octet-stream' });
    res.end(body);
  } catch (err) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found: ' + urlPath);
  }
}).listen(PORT, () => {
  console.log(`[facet] preview harness at http://localhost:${PORT}/`);
});
