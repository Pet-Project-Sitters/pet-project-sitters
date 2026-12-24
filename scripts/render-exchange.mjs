// Render the shared group and private match infographic from the Mini App artwork.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EXCHANGE } from '../src/coffee.js';

const file = name => fileURLToPath(new URL('../' + name, import.meta.url));
const cat = readFileSync(file('public/sitter.svg'), 'utf8');
const parts = cat.slice(cat.indexOf('>') + 1, cat.lastIndexOf('</svg>'));
const font = readFileSync(file('public/inter.woff2'), 'base64');
const size = 1280;
const temp = mkdtempSync(join(tmpdir(), 'sitters-art-'));
const page = join(temp, 'exchange.html');
const image = join(temp, 'exchange.png');

try {
  const copy = EXCHANGE.map(([first, second], i) => `
    <g transform="translate(20 ${i * 112 + 54})">
      <text>${first}</text><text y="23">${second}</text>
    </g>`).join('');
  writeFileSync(page, `<!doctype html><meta charset="utf-8">
    <style>
      @font-face { font-family: Inter; src: url(data:font/woff2;base64,${font}); font-weight: 100 900; }
      body { margin: 0; }
      svg { display: block; }
      text { font: 720 20.5px Inter; letter-spacing: -.04em; fill: #21172f; }
      .spark-light { fill: inherit; }
    </style>
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 360 360">
      <defs>${parts}</defs>
      <rect width="360" height="360" fill="#e0fa70"/>
      ${copy}
      <!-- Align source pixels to a 3x or 4x grid in the exported PNG. -->
      <g shape-rendering="crispEdges" transform="scale(${360 / size})">
        <use href="#coffee" transform="translate(704 120) scale(3)"/>
        <use href="#exchange" transform="translate(674 520) scale(3)"/>
        <use href="#reunion" transform="translate(720 858) scale(4)"/>
      </g>
    </svg>`);
  execFileSync(process.env.CHROME_BIN || 'chromium', [
    '--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking',
    '--user-data-dir=' + temp, '--window-size=' + size + ',' + size, '--force-device-scale-factor=1',
    '--virtual-time-budget=1000', '--screenshot=' + image, pathToFileURL(page).href,
  ]);
  copyFileSync(image, file('src/data/exchange.png'));
} finally {
  rmSync(temp, { recursive: true, force: true });
}
