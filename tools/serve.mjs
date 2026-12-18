// Local web server for trying the app on this Mac: npm start
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize } from 'node:path';
import { stampedWorker } from './stamp.mjs';

const app = new URL('../app/', import.meta.url);
// Word recordings kept only on this computer, never published (see README). The app falls back to the device voice without them.
const recordings = new URL('../local-audio/', import.meta.url);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg' };
const port = Number(process.env.PORT) || 4173;

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const file = path.endsWith('/') ? `${path}index.html` : path;
  try {
    // The worker is stamped on the fly, so edits show up without a build.
    const local = file === '/audio/index.json' ? 'index.json' : /^\/audio\/[0-9a-f]{16}\.mp3$/.test(file) ? `files/${file.slice(7)}` : null;
    const body = file === '/sw.js' ? stampedWorker().src
      : local ? await readFile(new URL(local, recordings))
      : await readFile(new URL(`.${encodeURI(file)}`, app));
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`HSK Cards: http://localhost:${port}`));
