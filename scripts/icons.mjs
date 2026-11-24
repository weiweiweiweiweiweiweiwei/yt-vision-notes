// Renders assets/logo.svg to the extension's PNG icons and copies it as the website favicon.
// Uses a headless Chromium browser (Edge or Chrome) already on the machine.
// Usage: node scripts/icons.mjs
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(root, 'assets/logo.svg'), 'utf8');

const candidates = [
  process.env.CHROME,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const browser = candidates.find((p) => existsSync(p));
if (!browser) throw new Error('No Chrome or Edge found. Set CHROME to its path.');

const work = join(tmpdir(), 'yvn-icons');
mkdirSync(work, { recursive: true });
const iconDir = join(root, 'extension/icons');
mkdirSync(iconDir, { recursive: true });

for (const size of [16, 48, 128]) {
  const page = join(work, `icon${size}.html`);
  writeFileSync(page, `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  const out = join(iconDir, `icon${size}.png`);
  execFileSync(browser, [
    '--headless', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--default-background-color=00000000', `--window-size=${size},${size}`,
    `--screenshot=${out}`, pathToFileURL(page).href,
  ], { stdio: 'ignore' });
  console.log('rendered', out);
}
copyFileSync(join(root, 'assets/logo.svg'), join(root, 'docs/favicon.svg'));
console.log('copied favicon.svg');
rmSync(work, { recursive: true, force: true });
