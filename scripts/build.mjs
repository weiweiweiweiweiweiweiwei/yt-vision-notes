// Copies /shared into both targets. Icons come from assets/logo.svg via scripts/icons.mjs.
// Usage: node scripts/build.mjs
import { cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
for (const target of ['extension/shared', 'docs/shared']) {
  cpSync(join(root, 'shared'), join(root, target), { recursive: true });
  console.log('synced shared →', target);
}
