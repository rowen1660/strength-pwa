// Generates sw.js with a precache list of every app file and a content hash as the cache version.
// Run: node tools/build-sw.mjs
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const include = ['index.html', 'manifest.json', 'css', 'js', 'vendor', 'icons', 'img'];
const files = [];
const walk = (p) => {
  const st = statSync(p);
  if (st.isDirectory()) readdirSync(p).sort().forEach((f) => walk(join(p, f)));
  else if (!/LICENSE|\.map$/.test(p)) files.push(relative(root, p));
};
include.forEach((p) => walk(join(root, p)));
const hash = createHash('sha256');
files.forEach((f) => hash.update(f).update(readFileSync(join(root, f))));
const version = hash.digest('hex').slice(0, 10);
const tpl = readFileSync(join(root, 'tools/sw.template.js'), 'utf8');
writeFileSync(join(root, 'sw.js'), tpl.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(['./', ...files], null, 0)));
console.log(`sw.js: ${files.length} files, version ${version}`);
