// Render the group welcome with --group or the personal match GIF by default.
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
const group = process.argv.includes('--group');
const width = group ? 1280 : 3600;
const height = group ? 1280 : 7200;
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
  const copy = EXCHANGE.map(([first, second], i) => `
    <g transform="translate(20 ${i * 112 + 54})">
      <text>${first}</text><text y="23">${second}</text>
    </g>`).join('');
  writeFileSync(page, `<!doctype html><meta charset="utf-8">
    <style>
      @font-face { font-family: Inter; src: url(data:font/woff2;base64,${font}); font-weight: 100 900; }
      body { margin: 0; }
      svg { display: block; }
      text { font: 680 19.5px Inter; letter-spacing: -.68px; fill: #21172f; }
      ${group ? 'text { font-weight: 720; font-size: 20.5px; letter-spacing: -.04em; }' : ''}
      .steam { transform: translateY(var(--lift)); }
      .spark-light { fill: var(--light); }
      .flame { transform-origin: 90px 49px; transform: scaleY(var(--flame)); }
    </style>
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${group ? '360 360' : '1800 3600'}">
      <defs>
        ${parts}
        <g id="strip">
          <rect width="360" height="360" fill="#e0fa70"/>
          ${copy}
          ${group ? `<g shape-rendering="crispEdges" transform="scale(${360 / width})">
            <!-- Align the source pixels to a 3x or 4x grid on the 1280px still. -->
            <use href="#coffee" transform="translate(704 120) scale(3)"/>
            <use href="#exchange" transform="translate(674 520) scale(3)"/>
            <use href="#reunion" transform="translate(720 858) scale(4)"/>
          </g>` : `<g shape-rendering="crispEdges">
            <use href="#coffee" transform="translate(193 32) scale(.9)"/>
            <use href="#exchange" transform="translate(189 147) scale(.84)"/>
            <use href="#reunion" x="205" y="245"/>
          </g>`}
        </g>
      </defs>
      ${group ? '<use href="#strip"/>' : Array.from({ length: 50 }, (_, i) => frame(i)).join('')}
    </svg>`);
  execFileSync(process.env.CHROME_BIN || 'chromium', [
    '--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking',
    '--user-data-dir=' + temp, '--window-size=' + width + ',' + height, '--force-device-scale-factor=1',
    '--virtual-time-budget=1000', '--screenshot=' + sheet, pathToFileURL(page).href,
  ]);
  if (group) {
    copyFileSync(sheet, file('assets/telegram/group-welcome.png'));
  } else {
    execFileSync('ffmpeg', [
      '-v', 'error', '-y', '-i', sheet, '-filter_complex',
      'untile=5x10,settb=1/10,setpts=N,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
      '-r', '10', '-loop', '0', file('src/data/exchange.gif'),
    ]);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
