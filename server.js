/*
 * Switchboard static server.
 * Author: HAMAILI Ahmed-Imad
 *
 * The application is entirely client-side. This server only serves the files in
 * public/ during local development, while the protocol engines run in the
 * browser and in Node tests.
 */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, relative, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = resolve(__dirname, 'public');
const PORT = Number(process.env.PORT) || 8080;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function isInsidePublicDirectory(filePath) {
  const rel = relative(PUBLIC_DIR, filePath);
  return rel === '' || (!rel.startsWith('..') && !rel.startsWith('/')); 
}

function requestedFilePath(req) {
  const { pathname } = new URL(req.url, `http://${req.headers.host}`);
  const route = pathname === '/' ? '/index.html' : pathname;
  return resolve(join(PUBLIC_DIR, decodeURIComponent(route)));
}

const server = createServer(async (req, res) => {
  const filePath = requestedFilePath(req);

  // Prevent paths such as /../server.js from escaping public/.
  if (!isInsidePublicDirectory(filePath)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('forbidden');
    return;
  }

  try {
    const data = await readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('not found');
  }
});

server.listen(PORT, () => {
  console.log(`Switchboard running at http://localhost:${PORT}`);
});
