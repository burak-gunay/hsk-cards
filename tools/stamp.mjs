// Writes the list of app files and a version hash into app/sw.js, so phones pick up changes.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';

const app = new URL('../app/', import.meta.url);

export function stampedWorker() {
  const files = readdirSync(app, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !f.name.startsWith('.') && f.name !== 'sw.js')
    .map((f) => `${f.parentPath}/${f.name}`.replaceAll('//', '/').slice(decodeURIComponent(app.pathname).length))
    .sort();
  const hash = createHash('sha256');
  for (const f of files) hash.update(f).update(readFileSync(new URL(encodeURI(f), app)));
  const version = hash.digest('hex').slice(0, 10);
  const src = readFileSync(new URL('sw.js', app), 'utf8')
    .replace(/^const VERSION = .*$/m, `const VERSION = '${version}';`)
    .replace(/^const FILES = .*$/m, `const FILES = ${JSON.stringify(['./', ...files])};`);
  return { version, src };
}

export function stamp() {
  if (!existsSync(new URL('sw.js', app))) return 'no sw.js yet';
  const { version, src } = stampedWorker();
  writeFileSync(new URL('sw.js', app), src);
  return version;
}
