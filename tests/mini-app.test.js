import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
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
  const steps = [...html.matchAll(/role="tab" id="([^"]+)" aria-controls="([^"]+)"/g)];
  assert.equal(steps.length, 3);
  for (const [, step, tip] of steps) {
    assert.ok(html.includes(`data-scene="${step}"`));
    assert.ok(html.includes(`id="${tip}" role="tabpanel" aria-labelledby="${step}"`));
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
  assert.equal((await (await request(endpoint, 'DELETE', first)).json()).enrolled, false);
  assert.equal((await request(endpoint, 'PUT', first, { mode: 'in_person', city: '  ' })).status, 400);
  assert.equal((await request('/api/places?q=Lisbon', 'GET')).status, 401);
  const suggest = async name => (await (await request('/api/places?q=' + encodeURIComponent(name), 'GET', first)).json()).places;
  const [lisbon] = await suggest('Lisbon');
  assert.deepEqual((await suggest('Lisboa'))[0], lisbon);
  assert.deepEqual((await suggest('Лиссабон'))[0], lisbon);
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
  db.drawDueRounds(date, now, () => 0.99);
  const latest = (await (await request('/api/me', 'GET', first)).json()).lastMatch;
  assert.equal(latest.name, 'June');
  assert.equal(latest.url, 'https://t.me/coffee_77');
  assert.match(latest.note, /^Meet in person in Lisbon, Portugal\.$/);
  db.saveMember({ id: 77, first_name: 'June' });
  const privateMatch = (await (await request('/api/me', 'GET', first)).json()).lastMatch;
  assert.equal(privateMatch.url, null);
  assert.match(privateMatch.note, /Lisbon, Portugal.*group member list/);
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
