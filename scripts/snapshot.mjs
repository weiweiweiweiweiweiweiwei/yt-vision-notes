// Builds snapshot/ — a read-only copy of the Claude artifact app whose boards ship inside the page
// (snapshot/snapshot-data.js + snapshot/img/). Usage: node scripts/build.mjs && node scripts/snapshot.mjs
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'artifact'), out = join(root, 'snapshot');
cpSync(join(src, 'shared'), join(out, 'shared'), { recursive: true });
for (const f of ['app.js', 'collab-store.js', 'styles.css']) cpSync(join(src, f), join(out, f));
let html = readFileSync(join(src, 'index.html'), 'utf8');
html = html.replace('<title>米拉諾筆記</title>', '<title>米拉諾筆記（唯讀）</title>')
  .replace('<link rel="stylesheet" href="styles.css">', '<link rel="stylesheet" href="styles.css">\n<style>.mln-snap .yb-tools{display:none}.mln-snap .yb-hbtn[title^="Undo"],.mln-snap .yb-hbtn[title^="Redo"]{display:none}</style>')
  .replace('<script src="collab-store.js"></script>', '<script src="collab-store.js"></script>\n<script src="snapshot-data.js"></script>');
writeFileSync(join(out, 'index.html'), html);
console.log('snapshot built →', out);
