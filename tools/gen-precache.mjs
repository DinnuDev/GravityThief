// Regenerates the service worker precache list + content-hash version. Run after changing any file.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const ROOT = new URL('..', import.meta.url).pathname;
const INCLUDE = ['index.html', 'manifest.json', 'src', 'data', 'styles', 'vendor', 'assets'];
const files = [];
const walk = (p) => { const s = statSync(join(ROOT, p)); if (s.isDirectory()) for (const f of readdirSync(join(ROOT, p))) walk(join(p, f)); else if (!/LICENSE|\.md$/.test(p)) files.push(p); };
INCLUDE.forEach(walk);
files.sort();
const h = createHash('sha256');
for (const f of files) h.update(f).update(readFileSync(join(ROOT, f)));
const version = h.digest('hex').slice(0, 10);
const list = ['./', ...files.map((f) => './' + f)];
const sw = readFileSync(join(ROOT, 'service-worker.js'), 'utf8').replace(/\/\* PRECACHE-START \*\/[\s\S]*\/\* PRECACHE-END \*\//,
  `/* PRECACHE-START */\nconst VERSION = '${version}';\nconst PRECACHE = ${JSON.stringify(list, null, 2)};\n/* PRECACHE-END */`);
writeFileSync(join(ROOT, 'service-worker.js'), sw);
console.log(`precache: ${list.length} files, version ${version}`);
