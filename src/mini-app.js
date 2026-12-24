import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { draftLink, opener, publicProfile, meetingNote, roundDate, weeks } from './coffee.js';
import { placeById, searchPlaces } from './places.js';
import { administer, dashboard, enrollTester, personalPilot, PilotError } from './pilot.js';
import { getStray, updateStray, StrayError } from './stray.js';
import { getGroupMember } from './telegram.js';

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/inter.woff2', ['inter.woff2', 'font/woff2']],
  ['/inter-license.txt', ['inter-license.txt', 'text/plain; charset=utf-8']],
  ['/logo.svg', ['logo.svg', 'image/svg+xml']],
  ['/sitter.svg', ['sitter.svg', 'image/svg+xml']],
  ['/app.css', ['app.css', 'text/css; charset=utf-8']],
  ['/formats.js', ['formats.js', 'text/javascript; charset=utf-8']],
  ['/pilot.js', ['pilot.js', 'text/javascript; charset=utf-8']],
  ['/pilot.css', ['pilot.css', 'text/css; charset=utf-8']],
  ['/stray.js', ['stray.js', 'text/javascript; charset=utf-8']],
  ['/stray.css', ['stray.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
].map(([path, [file, type]]) => [path, { type, body: readFileSync(new URL('../public/' + file, import.meta.url)) }]));

const contentSecurityPolicy = [
  "default-src 'none'", "script-src 'self' https://telegram.org",
  "style-src 'self'", "font-src 'self'", "img-src 'self'", "connect-src 'self'", "base-uri 'none'", "form-action 'none'",
].join('; ');

export function createTelegramAuth(token) {
  const key = createHmac('sha256', 'WebAppData').update(token).digest();
  return function verify(initData, now) {
    if (!initData || initData.length > 8192) return null;
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!/^[a-f0-9]{64}$/i.test(hash ?? '') || new Set(params.keys()).size !== params.size) return null;
    params.delete('hash');
    params.sort();
    const fields = [...params].map(([key, value]) => key + '=' + value).join('\n');
    const expected = createHmac('sha256', key).update(fields).digest();
    if (!timingSafeEqual(expected, Buffer.from(hash, 'hex'))) return null;

    const rawDate = params.get('auth_date') ?? '';
    const delta = Math.floor(now / 1000) - Number(rawDate);
    if (!/^\d+$/.test(rawDate) || delta > 3600 || delta < -60) return null;

    try {
      const user = JSON.parse(params.get('user'));
      if (user && Number.isSafeInteger(user.id) && user.id > 0 && typeof user.first_name === 'string') {
        return user;
      }
    } catch {
      return null;
    }
    return null;
  };
}

function account(db, user, open) {
  const { enrolled, preferences, latest } = db.status(String(user.id), open);
  const url = latest?.partner_id ? publicProfile(latest) : null;
  const hint = latest?.partner_id && !url ? 'Find your match in the group member list. Try saying “' + opener(latest.meeting) + '”' : null;
  return {
    name: user.first_name,
    showIntro: !enrolled && !latest && !db.hasSeenIntro(String(user.id)),
    round: open,
    roundLabel: roundDate(open),
    enrolled,
    preferences: preferences ?? null,
    lastMatch: latest ? {
      date: roundDate(latest.round),
      name: latest.partner_id ? latest.name : null,
      url: url ? draftLink(url, latest.meeting) : null,
      note: [meetingNote(latest), hint].filter(Boolean).join('\n') || null,
    } : null,
  };
}

function json(response, status, value) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(value));
}

async function readBody(request) {
  request.setEncoding('utf8');
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 2048) return null;
  }
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return null;
  }
  return data;
}

async function readPreferences(request) {
  const data = await readBody(request);
  const mode = data?.mode;
  if (mode === 'online') return { mode };
  if (!['open', 'in_person'].includes(mode)) return null;
  const city = await placeById(data.placeId);
  return city ? { mode, city: city.label, placeId: city.id } : null;
}

export function createMiniApp({ db, telegram, token, groupId, now = Date.now, signal, repoUrl = null, isReady = () => true }) {
  const verify = createTelegramAuth(token);
  // A later withdrawal must supersede a slow test signup in the same service.
  const pendingTests = new Map();

  return createServer(async (request, response) => {
    response.setHeader('content-security-policy', contentSecurityPolicy);
    response.setHeader('x-content-type-options', 'nosniff');
    response.setHeader('referrer-policy', 'no-referrer');

    let attempt, testAttempt;
    try {
      const url = new URL(request.url, 'http://localhost');
      if (request.method === 'GET' && url.pathname === '/readyz') {
        const ready = isReady() && !signal?.aborted;
        return json(response, ready ? 200 : 503, { ready });
      }
      const asset = assets.get(url.pathname);
      if (asset && request.method === 'GET') {
        response.writeHead(200, { 'content-type': asset.type, 'cache-control': 'no-cache' });
        response.end(asset.body);
        return;
      }

      const completingIntro = url.pathname === '/api/onboarding' && request.method === 'PUT';
      const reading = url.pathname === '/api/me' && request.method === 'GET';
      const searching = url.pathname === '/api/places' && request.method === 'GET';
      const joining = url.pathname === '/api/enrollment' && request.method === 'PUT';
      const cancelling = url.pathname === '/api/enrollment' && request.method === 'DELETE';
      const community = url.pathname === '/api/community' && request.method === 'GET';
      const admin = url.pathname === '/api/admin' && ['GET', 'POST'].includes(request.method);
      const testSignup = url.pathname === '/api/pilot' && ['PUT', 'DELETE'].includes(request.method);
      const stray = url.pathname === '/api/stray' && ['GET', 'POST'].includes(request.method);
      if (!community && !admin && !testSignup && !stray && !completingIntro && !reading && !searching && !joining && !cancelling) return json(response, 404, { error: 'Page not found.' });

      const authorization = request.headers.authorization;
      const user = authorization?.startsWith('tma ') && verify(authorization.slice(4), now());
      if (!user) return json(response, 401, { error: 'Open Pet Project Sitters from the Telegram chat to continue.' });

      if (searching) return json(response, 200, { places: await searchPlaces(url.searchParams.get('q') ?? '') });

      if (!isReady()) return json(response, 503, { error: 'Syncing recent Telegram updates. Try again shortly.' });

      if (community || admin || testSignup || stray) {
        if (testSignup) {
          const id = Number(url.searchParams.get('id'));
          if (!Number.isSafeInteger(id) || id < 1) return json(response, 400, { error: 'Invalid test.' });
          testAttempt = { id, key: id + ':' + user.id };
          pendingTests.set(testAttempt.key, testAttempt);
        }
        const data = request.method === 'POST' ? await readBody(request) : null;
        const preferences = testSignup && request.method === 'PUT' ? await readPreferences(request) : null;
        const member = await getGroupMember(telegram, groupId, user.id, signal);
        const owner = member?.status === 'creator';
        if (!member || (admin && !owner)) return json(response, 403, { error: 'Access denied.' });
        if (community) return json(response, 200, { owner, pilot: personalPilot(db, user) });
        if (admin) {
          let preview;
          if (request.method === 'POST') {
            if (!['preview', 'open', 'draw', 'close'].includes(data?.action)) {
              return json(response, 400, { error: 'Unknown action.' });
            }
            preview = await administer({ db, telegram, groupId, signal, now, owner: user.id }, data);
          }
          return json(response, 200, { ...dashboard(db, weeks(new Date(now()))), preview, updatedAt: now() });
        }
        if (testSignup) {
          if (request.method === 'PUT' && !preferences) {
            return json(response, 400, { error: 'Choose meeting formats and a city for in-person coffee.' });
          }
          if (pendingTests.get(testAttempt.key) !== testAttempt) {
            return json(response, 409, { error: 'Your test signup changed. Refresh to see your choices.' });
          }
          return json(response, 200, enrollTester(db, user, testAttempt.id, preferences, now()));
        }

        const context = { ...weeks(new Date(now())), repoUrl };
        if (url.searchParams.get('pilot') === '1') {
          const pilot = personalPilot(db, user);
          if (!pilot?.drawn) return json(response, 403, { error: 'No active test result.' });
          context.scope = 'pilot:' + pilot.id;
          context.eligible = pilot.match.name === null;
        }
        const state = request.method === 'GET' ? getStray(db, user, context) : updateStray(db, user, context, data);
        return json(response, 200, state);
      }

      if (completingIntro) {
        db.completeIntro(String(user.id));
        return json(response, 200, account(db, user, weeks(new Date(now())).open));
      }

      let preferences;
      if (joining) {
        const started = now();
        const { open } = weeks(new Date(started));
        if (url.searchParams.get('round') !== open) {
          return json(response, 409, { error: 'A new round has opened.', account: account(db, user, open) });
        }
        attempt = db.beginSignup(String(user.id), open, Math.floor(started / 1000));
        preferences = await readPreferences(request);
        if (!preferences) {
          return json(response, 400, { error: 'Choose a city suggestion for in-person coffee.' });
        }
        if (!await getGroupMember(telegram, groupId, user.id, signal)) {
          return json(response, 403, { error: 'Join the Pet Project Sitters Telegram group to sign up.' });
        }
      }

      // Eligibility checks may cross the cutoff. Validate again before writing.
      const { open } = weeks(new Date(now()));
      if (!reading) {
        if (url.searchParams.get('round') !== open) {
          const error = cancelling
            ? 'The previous draw closed before you could leave. You may still get a match.'
            : 'A new round has opened.';
          return json(response, 409, { error, account: account(db, user, open) });
        }
        if (joining && !db.isCurrentSignup(attempt)) {
          return json(response, 409, { error: 'Your signup changed. Check your current choices.', account: account(db, user, open) });
        }
        db.transaction(() => {
          db.saveMember(user);
          db.completeIntro(String(user.id));
          if (joining) db.enroll(String(user.id), open, preferences, attempt.startedAt);
          else db.cancel(String(user.id), open);
        });
      }
      return json(response, 200, account(db, user, open));
    } catch (error) {
      if (error instanceof PilotError || error instanceof StrayError) {
        return json(response, error.status, { error: error.message });
      }
      return json(response, 503, { error: 'Pet Project Sitters is temporarily unavailable. Try again.' });
    } finally {
      if (attempt) db.finishSignup(attempt);
      if (testAttempt && pendingTests.get(testAttempt.key) === testAttempt) pendingTests.delete(testAttempt.key);
    }
  });
}
