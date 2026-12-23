import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { CoffeeDatabase } from '../src/database.js';
import { createMiniApp } from '../src/mini-app.js';
import { readConfig } from '../src/config.js';

const token = '100:fake';
const now = Date.parse('2026-12-09T14:00:00Z');
const open = '2026-12-14';
const online = { mode: 'online' };
const local = { mode: 'in_person', placeId: 2267057 };

function signed(id) {
  const values = {
    auth_date: String(now / 1000),
    user: JSON.stringify({ id, first_name: 'Guest ' + id, username: 'guest_' + id }),
  };
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  const data = Object.entries(values).map(([k, v]) => k + '=' + v).join('\n');
  return 'tma ' + new URLSearchParams({ ...values, hash: createHmac('sha256', secret).update(data).digest('hex') });
}

async function fixture(t) {
  const folder = mkdtempSync(join(tmpdir(), 'sitters-pilot-'));
  const roles = new Map([[1, 'creator'], [2, 'administrator'], [9, 'left']]);
  let server;
  const f = {
    roles,
    async start() {
      f.db = new CoffeeDatabase(join(folder, 'pilot.sqlite'));
      const telegram = { async call(method, params) {
        assert.equal(method, 'getChatMember');
        assert.equal(params.chat_id, -100);
        await f.gate?.(params.user_id);
        return { status: roles.get(params.user_id) ?? 'member' };
      } };
      server = createMiniApp({ db: f.db, telegram, token, groupId: -100, now: () => now });
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
    },
    async stop() {
      await new Promise(resolve => server.close(resolve));
      f.db.close();
    },
    async api(id, path, method = 'GET', body, status = 200) {
      const result = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
        method, headers: id ? { authorization: signed(id) } : {}, body: JSON.stringify(body),
      });
      const value = await result.json();
      assert.equal(result.status, status, path + ' ' + JSON.stringify(value));
      assert.equal(result.headers.get('cache-control'), 'no-store');
      return value;
    },
    admin: (data, status) => f.api(1, 'admin', data ? 'POST' : 'GET', data, status),
    join: (id, preferences = online, status) => f.api(id, 'pilot?id=1', 'PUT', preferences, status),
    begin: () => f.admin({ action: 'open', lastPilotId: 0 }),
  };
  await f.start();
  t.after(async () => { await f.stop(); rmSync(folder, { recursive: true }); });
  return f;
}

test('only the current group creator can see the roster, preview, or manage tests', async t => {
  const f = await fixture(t);
  await f.api(null, 'admin', 'GET', undefined, 401);
  for (const id of [2, 3, 9]) {
    await f.api(id, 'admin', 'GET', undefined, 403);
    await f.api(id, 'admin', 'POST', { action: 'open', owner: true, lastPilotId: 0 }, 403);
  }
  await f.api(9, 'community', 'GET', undefined, 403);
  assert.deepEqual(await f.api(2, 'community'), { owner: false, pilot: null });
  assert.equal((await f.api(1, 'community')).owner, true);
  await f.admin({ action: 'send' }, 400);
  const empty = await f.admin();
  assert.equal(empty.pilot, null);
  assert.deepEqual(empty.people, []);
  f.roles.set(1, 'administrator');
  await f.admin(undefined, 403);
});

test('preview respects city, group and weekly history without writing results or sending anything', async t => {
  const f = await fixture(t);
  for (const id of [2, 3, 4, 5]) {
    f.db.saveMember({ id, first_name: 'Guest ' + id });
    f.db.enroll(String(id), '2026-12-07', online);
    f.db.enroll(String(id), open, online);
  }
  // With two complete previous pairs, everyone has a previous partner
  // and a new pairing is available regardless of who draws first.
  f.db.drawDueRounds('2026-12-07', now, { random: () => 0.99 });
  f.db.retryMessage(1, now + 100);
  const before = await f.admin();
  assert.equal(before.queue.retries, 1);
  assert.equal(before.rounds[0].outcomes.length, 2);
  const preview = { action: 'preview', round: open };
  const data = await f.admin(preview);
  assert.equal(data.preview.outcomes.length, 2);
  assert.ok(!data.preview.outcomes.some(pair => pair.member === '2' && pair.partner === '3'));
  assert.deepEqual(await f.admin(), before);
  f.roles.set(5, 'left');
  f.db.enroll('2', open, { ...local, city: 'Lisbon, Portugal' });
  const result = (await f.admin(preview)).preview;
  assert.deepEqual(result.excluded, ['5']);
  assert.match(result.outcomes.find(item => item.member === '2').note, /No compatible/);
  assert.equal(f.db.isDrawn(open), false);
  assert.equal((await f.admin()).queue.pending, 4);
  await f.admin({ ...preview, round: '2026-12-07' }, 409);
});

test('opt-in pilot survives restart, publishes private results once and isolates The Stray', async t => {
  const f = await fixture(t);
  await f.begin();
  await f.admin({ action: 'open', lastPilotId: 0 }, 409);
  await f.join(9, online, 403);
  await f.join(3, { mode: 'open', placeId: -1 }, 400);
  await f.join(2, local);
  await f.join(3, { ...local, mode: 'open' });
  await f.join(4);
  await f.api(4, 'pilot?id=1', 'DELETE');
  assert.equal((await f.api(4, 'community')).pilot.enrolled, false);
  await f.join(4);
  await f.join(5);
  f.roles.set(5, 'left');
  const { pilot } = await f.admin();
  assert.equal(pilot.testers.length, 4);
  const draw = { action: 'draw', id: 1, revision: pilot.revision };
  const result = await f.admin(draw);
  assert.equal(result.pilot.outcomes.length, 2);
  assert.equal(result.pilot.testers.find(p => p.member_id === '5').excluded, 1);
  await f.stop();
  await f.start();
  await f.admin(draw, 409);
  await f.join(2, online, 409);
  assert.deepEqual((await f.admin()).pilot, result.pilot);
  for (const id of [2, 3]) {
    const test = (await f.api(id, 'community')).pilot;
    assert.equal(test.match.name, 'Guest ' + (5-id));
    assert.match(test.match.note, /In person · Lisbon/);
    assert.match(new URL(test.match.url).searchParams.get('text'), /When are you free for coffee this week/);
    assert.ok(!JSON.stringify(test).includes('Guest 4'));
    assert.equal((await f.api(id, 'me')).lastMatch, null);
  }
  assert.equal((await f.api(6, 'community')).pilot, null);
  const path = 'stray?pilot=1';
  await f.api(6, path, 'GET', undefined, 403);
  const { due, scope } = await f.api(4, path);
  const take = { action: 'take', due, scope };
  await f.api(2, path, 'POST', take, 403);
  await f.api(4, path, 'POST', take);
  await f.api(4, path, 'POST', { ...take, action: 'pass', origin: null, branch: 'radio' });
  assert.equal((await f.api(4, path)).history.length, 1);
  assert.deepEqual((await f.api(4, 'stray')).history, []);
  const close = { action: 'close', id: 1, revision: result.pilot.revision };
  await f.admin(close);
  await f.api(4, path, 'GET', undefined, 403);
  const next = await f.admin({ action: 'open', lastPilotId: 1 });
  assert.equal(next.pilot.id, 2);
  assert.equal(next.previous[0].pairs, 1);
  await f.admin(close, 409);
  await f.join(4, online, 409);
  assert.equal(next.people.length, 4);
  assert.equal(f.db.db.prepare('SELECT count(*) AS n FROM members').get().n, 0);
  assert.deepEqual(next.rounds, []);
  assert.equal(next.queue.pending, 0);
  assert.equal(f.db.db.prepare('SELECT count(*) AS n FROM enrollments').get().n, 0);
});

test('an in-flight pilot cannot replace a withdrawal, a concurrent draw or an owner change', async t => {
  const f = await fixture(t);
  await f.begin();
  await f.join(2);
  await f.join(3);
  const hold = async status => {
    const waiting = Promise.withResolvers();
    const ready = Promise.withResolvers();
    const draw = { action: 'draw', id: 1, revision: (await f.admin()).pilot.revision };
    f.gate = async id => {
      if (id === 2) {
        f.gate = null;
        ready.resolve();
        await waiting.promise;
      }
    };
    const pending = f.admin(draw, status);
    await ready.promise;
    return { pending, resume: waiting.resolve, draw };
  };
  const first = await hold(409);
  await f.api(3, 'pilot?id=1', 'DELETE');
  first.resume();
  await first.pending;
  assert.equal((await f.admin()).pilot.drawn_at, null);
  const second = await hold(403);
  f.roles.set(1, 'member');
  second.resume();
  await second.pending;
  f.roles.set(1, 'creator');
  const third = await hold(409);
  const winner = await f.admin(third.draw);
  third.resume();
  await third.pending;
  assert.deepEqual((await f.admin()).pilot, winner.pilot);
});

test('only a canonical GitHub project URL is accepted for The Stray', () => {
  const env = { TELEGRAM_BOT_TOKEN: token, TELEGRAM_GROUP_ID: '-123' };
  assert.equal(readConfig(env).repoUrl, 'https://github.com/Pet-Project-Sitters/the-stray');
  const repo = 'https://github.com/example/the-stray';
  assert.equal(readConfig({ ...env, STRAY_REPO_URL: repo }).repoUrl, repo);
  for (const invalid of ['https://github.com/owner/..', repo + '?x', repo + '/tree/main', 'https://example.org/a/b']) {
    assert.throws(() => readConfig({ ...env, STRAY_REPO_URL: invalid }), /STRAY_REPO_URL/);
  }
});

test('a later test withdrawal wins over a delayed membership check', async t => {
  const f = await fixture(t);
  await f.begin();
  const waiting = Promise.withResolvers();
  const ready = Promise.withResolvers();
  f.gate = async () => {
    f.gate = null;
    ready.resolve();
    await waiting.promise;
  };
  const pending = f.join(2, online, 409);
  await ready.promise;
  await f.api(2, 'pilot?id=1', 'DELETE');
  waiting.resolve();
  await pending;
  assert.equal((await f.admin()).pilot.testers.length, 0);
});

test('missing Telegram membership data cannot finalize a pilot or serve owner data', async t => {
  const f = await fixture(t);
  await f.begin();
  await f.join(2);
  const admin = await f.admin();
  f.gate = id => { if (id === 2) throw new Error('Temporary outage'); };
  await f.admin({ action: 'draw', id: 1, revision: admin.pilot.revision }, 503);
  assert.deepEqual((await f.admin()).pilot, admin.pilot);
  f.gate = () => { throw new Error('Temporary outage'); };
  const failure = await f.admin(undefined, 503);
  assert.deepEqual(Object.keys(failure), ['error']);
});
