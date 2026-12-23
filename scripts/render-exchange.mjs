// Rebuild the bundled match GIF with local Chromium and FFmpeg. No runtime renderer.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EXCHANGE } from '../src/coffee.js';

const file = name => fileURLToPath(new URL('../' + name, import.meta.url));
const cat = readFileSync(file('public/sitter.svg'), 'utf8');
const parts = cat.slice(cat.indexOf('>') + 1, cat.lastIndexOf('</svg>'));
const font = readFileSync(file('public/inter.woff2'), 'base64');
const temp = mkdtempSync(join(tmpdir(), 'sitters-art-'));
const page = join(temp, 'exchange.html');
const sheet = join(temp, 'frames.png');

// Render one sheet with an integer pixel grid. Only three small details move.
// Each cycle is five seconds. The first frame doubles as the still preview.
function frame(i) {
  const phase = i * 2 * Math.PI / 50;
  const lift = Math.round(2 * Math.sin(phase * 2));
  const flame = (1 + .15 * Math.sin(phase * 6)).toFixed(2);
  const shine = Math.max(0, Math.cos(phase - Math.PI)) ** 16;
  const light = 'rgb(255,' + Math.round(190 + shine * 55) + ',' + Math.round(36 + shine * 150) + ')';
  return `<use href="#strip" x="${i % 5 * 360}" y="${Math.floor(i / 5) * 360}"
    style="--lift:${lift}px;--light:${light};--flame:${flame}"/>`;
}

try {
  const copy = EXCHANGE.map(([title, first, second], i) => `
    <g transform="translate(20 ${i * 112 + 45})">
      <text class="title">${title}</text>
      <text y="25">${first}</text><text y="46">${second}</text>
    </g>`).join('');
  writeFileSync(page, `<!doctype html><meta charset="utf-8">
    <style>
      @font-face { font-family: Inter; src: url(data:font/woff2;base64,${font}); font-weight: 100 900; }
      body { margin: 0; }
      svg { display: block; }
      text { font: 500 16px Inter; letter-spacing: -.4px; fill: #21172f; }
      .title { font-weight: 770; font-size: 25px; letter-spacing: -1.1px; }
      .steam { transform: translateY(var(--lift)); }
      .spark-light { fill: var(--light); }
      .flame { transform-origin: 90px 49px; transform: scaleY(var(--flame)); }
    </style>
    <svg xmlns="http://www.w3.org/2000/svg" width="3600" height="7200" viewBox="0 0 1800 3600">
      <defs>
        ${parts}
        <path id="arrow" fill="#6025d8" d="M-1 -13h3v3h-3zM-1 -7h3V4h3V1h3v4H5v3H2v3h-3V8h-3V5h-3V1h3v3h3z"/>
        <g id="strip">
          <rect width="360" height="360" fill="#e0fa70"/>
          ${copy}
          <g shape-rendering="crispEdges">
            <use href="#coffee" x="185" y="28"/>
            <use href="#arrow" x="265" y="120"/>
            <use href="#exchange" transform="translate(180 145) scale(.94)"/>
            <use href="#arrow" x="265" y="232"/>
            <use href="#reunion" transform="translate(197 249) scale(1.13)"/>
          </g>
        </g>
      </defs>
      ${Array.from({ length: 50 }, (_, i) => frame(i)).join('')}
    </svg>`);
  execFileSync(process.env.CHROME_BIN || 'chromium', [
    '--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking',
    '--user-data-dir=' + temp, '--window-size=3600,7200', '--force-device-scale-factor=1',
    '--virtual-time-budget=1000', '--screenshot=' + sheet, pathToFileURL(page).href,
  ]);
  execFileSync('ffmpeg', [
    '-v', 'error', '-y', '-i', sheet, '-filter_complex',
    'untile=5x10,settb=1/10,setpts=N,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
    '-r', '10', '-loop', '0', file('src/data/exchange.gif'),
  ]);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
