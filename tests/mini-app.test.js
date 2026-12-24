import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import { EXCHANGE } from '../src/coffee.js';
import { createBot } from '../src/bot.js';
import { CoffeeDatabase } from '../src/database.js';
import { createMiniApp, createTelegramAuth } from '../src/mini-app.js';

const token = '123:fake-token';
const groupId = -10012345;
const date = '2026-12-07';
const time = Date.parse(date + 'T09:30:00Z');

function signedData(id, userName = 'Sam', authDate = time / 1000) {
  const values = {
    user: JSON.stringify({ id, first_name: userName, username: 'coffee_' + id }),
    query_id: 'signed-launch',
    auth_date: String(authDate),
    signature: 'opaque-signature',
  };
  const text = Object.keys(values).sort().map(key => key + '=' + values[key]).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  return new URLSearchParams({ ...values, hash: createHmac('sha256', secret).update(text).digest('hex') });
}

test('Telegram init data must be signed, recent, and unambiguous', () => {
  const verify = createTelegramAuth(token);
  const launch = signedData(42, 'Sam & André');
  assert.equal(verify(launch.toString(), time).first_name, 'Sam & André');
  assert.equal(verify(launch.toString(), time + 3600001 + 999), null);
  const future = signedData(42, 'Sam', time / 1000 + 61);
  assert.equal(verify(future.toString(), time), null);

  launch.append('user', '{"id":7,"first_name":"Another user"}');
  assert.equal(verify(launch.toString(), time), null);
  launch.delete('user');
  launch.set('user', '{"id":7,"first_name":"Another user"}');
  assert.equal(verify(launch.toString(), time), null);
});

test('the Mini App serves enrollment and results for the signed participant only', async t => {
  const db = new CoffeeDatabase(':memory:');
  let now = time;
  const calls = [];
  const telegram = {
    async call(method, params) {
      calls.push({ method, params });
      return { status: params.user_id === 99 ? 'left' : 'member' };
    },
  };
  const server = createMiniApp({ db, telegram, token, groupId, now: () => now });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    db.close();
  });

  const base = 'http://127.0.0.1:' + server.address().port;
  const endpoint = '/api/enrollment?round=' + date;
  function request(path, method, initData, preferences = { mode: 'online' }) {
    return fetch(base + path, {
      method,
      headers: initData ? { authorization: 'tma ' + initData } : {},
      body: method === 'PUT' ? JSON.stringify(preferences) : undefined,
    });
  }

  const shell = await request('/', 'GET');
  assert.equal(shell.status, 200);
  const html = await shell.text();
  assert.match(html, /telegram-web-app\.js/);
  assert.match(html, /<title>Pet Project Sitters<\/title>/);
  assert.match(html, /<h1>Pet Project Sitters<\/h1>/);
  assert.doesNotMatch(html, /No project needed|cofounder/i);
  assert.doesNotMatch(html, /open-stray|The Stray/i);
  assert.match(html, /<section id="stray" hidden>/);
  assert.match(html, /id="guide-back"[^>]*hidden>.*←.*Back<\/button>/);
  assert.match(html, /id="continue"[^>]*>\s*Get started/);
  assert.match(html, /id="contact">Say hello/);
  const form = html.split('<form id="enrollment"')[1].split('</form>')[0];
  assert.match(form, /id="city" role="combobox"[^>]+aria-label="Search for a city"[^>]+placeholder="Search for a city"/);
  assert.doesNotMatch(form, /city-help|City or town|Pick a suggestion|GeoNames/i);
  const guide = html.split('<section id="guide"')[1].split('</section>')[0];
  assert.match(guide, /The group owner can see your signup and match\./);
  assert.ok(guide.includes('href="https://www.geonames.org/export/"'));
  assert.ok(guide.includes('href="https://creativecommons.org/licenses/by/4.0/"'));
  assert.doesNotMatch(html, /midweek|switch roles|writes first|mandatory|deadline|match-instruction/i);
  assert.doesNotMatch(html, /chat-ideas|id="story"|role="tab"|role="tabpanel"/);
  const [overview, steps] = guide.split('<ol id="intro">');
  assert.match(overview, /How it works<\/h2>[\s\S]*Sign up each week\./);
  assert.match(overview, /On Mondays at 10:00 Lisbon time, we pair people who can meet online or in the same city\./);
  const intro = steps.split('</ol>')[0];
  assert.doesNotMatch(intro, /<h[1-6]\b/);
  const sentences = [...intro.matchAll(/<p>([^<]+)<\/p>/g)].map(match => match[1].replaceAll('&nbsp;', ' '));
  assert.deepEqual(sentences, EXCHANGE.map(lines => lines.join(' ')));
  const art = await (await request('/sitter.svg', 'GET')).text();
  for (const scene of ['coffee', 'exchange', 'reunion']) {
    assert.ok(html.includes('href="/sitter.svg#' + scene + '"'));
    assert.ok(art.includes('id="' + scene + '"'));
  }
  assert.equal((await request('/app.js', 'GET')).status, 200);
  const policy = shell.headers.get('content-security-policy');
  assert.match(policy, /font-src 'self'/);
  assert.match(policy, /img-src 'self'/);
  for (const [file, type] of [
    ['formats.js', 'text/javascript'], ['inter.woff2', 'font/woff2'], ['inter-license.txt', 'text/plain'],
    ['logo.svg', 'image/svg+xml'], ['sitter.svg', 'image/svg+xml'],
  ]) {
    const asset = await request('/' + file, 'GET');
    assert.equal(asset.status, 200);
    assert.equal(asset.headers.get('content-type').split(';')[0], type);
    assert.ok((await asset.arrayBuffer()).byteLength > 0);
  }
  assert.equal((await request('/api/me', 'GET')).status, 401);
  assert.equal((await request(endpoint, 'PUT', signedData(99))).status, 403);

  const first = signedData(42, 'Sam');
  const second = signedData(77, 'June');
  const profile = async auth => (await request('/api/me', 'GET', auth)).json();
  assert.equal((await request('/api/onboarding', 'PUT')).status, 401);
  assert.equal((await profile(first)).showIntro, true);
  assert.equal((await profile(first)).preferences, null);
  for (let i = 0; i < 2; i++) {
    const response = await request('/api/onboarding', 'PUT', first, { user_id: 77 });
    assert.equal(response.status, 200);
    const current = await response.json();
    assert.equal(current.showIntro, false);
    assert.equal(current.enrolled, false);
  }
  assert.equal((await profile(first)).showIntro, false);
  assert.equal((await profile(second)).showIntro, true);
  assert.equal(db.nextMessage(now), undefined);
  const stale = await request('/api/enrollment?round=2026-11-30', 'PUT', first);
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).account.enrolled, false);
  assert.equal((await (await request(endpoint, 'PUT', first)).json()).enrolled, true);
  assert.equal((await (await request('/api/me', 'GET', second)).json()).enrolled, false);
  const withdrawn = await (await request(endpoint, 'DELETE', first)).json();
  assert.equal(withdrawn.enrolled, false);
  assert.equal(withdrawn.preferences, null);
  assert.equal((await request(endpoint, 'PUT', first, { mode: 'in_person', city: '  ' })).status, 400);
  assert.equal((await request('/api/places?q=Lisbon', 'GET')).status, 401);
  const suggest = async name => (await (await request('/api/places?q=' + encodeURIComponent(name), 'GET', first)).json()).places;
  const [lisbon] = await suggest('Lisbon');
  assert.deepEqual((await suggest('Lisboa'))[0], lisbon);
  assert.deepEqual((await suggest('Лиссабон'))[0], lisbon);
  assert.equal((await suggest('Porto'))[0].label, 'Porto, Portugal');
  assert.match((await suggest('Porto, France'))[0].label, /^Bordeaux,/);
  const [parisFrance] = await suggest('Paris, France');
  const [parisTexas] = await suggest('Paris, Texas');
  assert.notEqual(parisFrance.id, parisTexas.id);
  assert.match(parisTexas.label, /Texas/);
  assert.equal((await request(endpoint, 'PUT', first, { mode: 'in_person', city: 'Lisbon' })).status, 400);
  assert.equal((await request(endpoint, 'PUT', first, { mode: 'in_person', placeId: 1.5 })).status, 400);
  const local = { mode: 'in_person', placeId: lisbon.id, city: 'Client-supplied label' };
  assert.deepEqual((await (await request(endpoint, 'PUT', first, local)).json()).preferences, {
    mode: 'in_person', city: 'Lisbon, Portugal', placeId: lisbon.id,
  });
  assert.equal((await (await request(endpoint, 'PUT', second, { mode: 'open', placeId: (await suggest('Lisboa'))[0].id })).json()).enrolled, true);

  now += 30 * 60 * 1000;
  db.drawDueRounds(date, now, { random: () => 0.99 });
  const latest = (await (await request('/api/me', 'GET', first)).json()).lastMatch;
  assert.equal(latest.name, 'June');
  const other = (await profile(second)).lastMatch;
  for (const match of [latest, other]) {
    assert.equal('role' in match, false);
    assert.equal('instruction' in match, false);
  }
  assert.equal(new URL(other.url).searchParams.get('text'), new URL(latest.url).searchParams.get('text'));
  const staleSignup = await request(endpoint, 'PUT', first, local);
  assert.equal(staleSignup.status, 409);
  const { account: fresh } = await staleSignup.json();
  assert.equal(fresh.round, '2026-12-14');
  assert.equal(fresh.enrolled, false);
  assert.equal(fresh.preferences, null);
  const nextEndpoint = '/api/enrollment?round=' + fresh.round;
  assert.equal((await request(nextEndpoint, 'PUT', first, local)).status, 200);
  const lateLeave = await request(endpoint, 'DELETE', first);
  assert.equal(lateLeave.status, 409);
  const conflict = await lateLeave.json();
  assert.match(conflict.error, /closed before you could leave/);
  assert.equal(conflict.account.enrolled, true);
  assert.equal(conflict.account.lastMatch.name, 'June');
  const handle = createBot({ db, telegram, groupId, username: 'CoffeeBot', now: () => now,
    miniAppUrl: 'https://coffee.example.com/' });
  // An older request from this same round arrives after confirmation.
  now += 5000;
  await request(nextEndpoint, 'PUT', first, local);
  await handle({
    update_id: 501,
    message: { from: { id: 42, first_name: 'Sam' }, chat: { id: 42, type: 'private' },
      text: '/skip', date: now / 1000 - 1 },
  });
  assert.equal((await profile(first)).preferences.mode, 'in_person');
  assert.equal((await profile(second)).enrolled, false);
  const otherWithoutLink = (await profile(second)).lastMatch;
  assert.equal(otherWithoutLink.url, null);
  assert.match(otherWithoutLink.note, /When are you free for coffee this week/);
  const draft = new URL(latest.url);
  assert.equal(draft.origin + draft.pathname, 'https://t.me/coffee_77');
  assert.match(draft.searchParams.get('text'), /When are you free for coffee this week/);
  assert.doesNotMatch(draft.searchParams.get('text'), /Lisbon|June|coffee_77/);
  assert.match(latest.note, /^In person · Lisbon, Portugal$/);
  db.saveMember({ id: 77, first_name: 'June' });
  const privateMatch = (await (await request('/api/me', 'GET', first)).json()).lastMatch;
  assert.equal(privateMatch.url, null);
  assert.match(privateMatch.note, /Lisbon, Portugal\nFind your match in the group member list/);
  assert.equal((await (await request('/api/me', 'GET', signedData(99))).json()).lastMatch, null);
  assert.ok(calls.every(call => call.method === 'getChatMember' && call.params.chat_id === groupId));
});

test('the private bot message opens the signed Mini App through an inline web_app button', async t => {
  const db = new CoffeeDatabase(':memory:');
  t.after(() => db.close());
  const handleUpdate = createBot({
    db, telegram: {}, groupId, username: 'CoffeeBot', now: () => time, miniAppUrl: 'https://coffee.example.com/',
  });
  await handleUpdate({
    update_id: 1,
    message: { from: { id: 42, first_name: 'Sam' }, chat: { id: 42, type: 'private' }, text: '/start coffee' },
  });
  const button = db.nextMessage(time).payload.reply_markup.inline_keyboard[0][0];
  assert.deepEqual(button, { text: 'Open Pet Project Sitters', web_app: { url: 'https://coffee.example.com/' } });
});

test('startup waits for the Telegram backlog before serving account data or accepting writes', async t => {
  const db = new CoffeeDatabase(':memory:');
  let ready = false;
  const telegram = { async call() { return { status: 'member' }; } };
  const server = createMiniApp({ db, telegram, token, groupId, now: () => time, isReady: () => ready });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    db.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const headers = { authorization: 'tma ' + signedData(42) };
  const endpoint = base + '/api/enrollment?round=' + date;
  const join = () => fetch(endpoint, { method: 'PUT', headers, body: '{"mode":"online"}' });
  assert.equal((await fetch(base + '/readyz')).status, 503);
  assert.equal((await fetch(base + '/api/me', { headers })).status, 503);
  assert.equal((await join()).status, 503);
  assert.equal((await fetch(endpoint, { method: 'DELETE', headers })).status, 503);
  assert.equal(db.status('42', date).enrolled, false);
  ready = true;
  assert.equal((await fetch(base + '/readyz')).status, 200);
  assert.equal((await join()).status, 200);
  assert.equal(db.status('42', date).enrolled, true);
});

test('withdrawals and newer choices supersede a slow membership check in either delivery order', async t => {
  const db = new CoffeeDatabase(':memory:');
  let now = time;
  let delay;
  const telegram = { async call() {
    if (delay) {
      const current = delay;
      delay = null;
      current.started.resolve();
      await current.resume.promise;
    }
    return { status: 'member' };
  } };
  const config = { db, token, groupId, telegram, now: () => now, username: 'CoffeeBot', miniAppUrl: 'https://example.com/' };
  const handle = createBot(config);
  const server = createMiniApp(config);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); db.close(); });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/enrollment?round=' + date;
  const join = (preferences = { mode: 'online' }) => fetch(url, {
    method: 'PUT', headers: { authorization: 'tma ' + signedData(42) }, body: JSON.stringify(preferences),
  });
  const begin = async () => {
    const gate = delay = { started: Promise.withResolvers(), resume: Promise.withResolvers() };
    const response = join();
    await gate.started.promise;
    now += 2000;
    return { response, finish: gate.resume.resolve };
  };
  for (const order of ['during', 'after']) {
    const { response, finish } = await begin();
    const skip = () => handle({
      update_id: now,
      message: { date: now / 1000 - 1, chat: { id: 42, type: 'private' },
        from: { id: 42, first_name: 'Sam' }, text: '/skip' },
    });
    if (order === 'during') await skip();
    finish();
    assert.equal((await response).status, order === 'during' ? 409 : 200);
    if (order === 'after') await skip();
    assert.equal(db.status('42', date).enrolled, false);
  }
  const { response, finish } = await begin();
  assert.equal((await join({ mode: 'in_person', placeId: 2267057 })).status, 200);
  finish();
  assert.equal((await response).status, 409);
  assert.equal(db.status('42', date).preferences.mode, 'in_person');
});
