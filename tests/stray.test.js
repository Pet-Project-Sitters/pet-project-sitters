import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { CoffeeDatabase } from '../src/database.js';
import { createMiniApp } from '../src/mini-app.js';
import { getStray, StrayError, updateStray } from '../src/stray.js';
import { branchUrl, mountStray } from '../public/stray.js';

const today = { due: '2026-12-07', open: '2026-12-14', repoUrl: 'https://github.com/example/the-stray' };
const next = { ...today, due: today.open, open: '2026-12-21' };
const pilot = { ...today, scope: 'pilot:1', eligible: true };
const sam = { id: 10001, first_name: 'Sam' };
const kim = { id: 10002, first_name: 'Kim' };
const ray = { id: 10003, first_name: 'Ray' };

function setup(t, filename = ':memory:') {
  const db = new CoffeeDatabase(filename);
  t.after(() => db.close());
  return db;
}

function draw(db, { due }, users) {
  for (const user of users) {
    db.saveMember(user);
    db.enroll(String(user.id), due, { mode: 'in_person', city: 'City ' + user.id });
  }
  db.drawDueRounds(due, Date.parse(due + 'T12:00Z'));
}

function move(db, user, action, fields = {}, context = today) {
  return updateStray(db, user, context, {
    due: context.due, scope: context.scope ?? 'weekly', action, ...fields,
  });
}

function fails(status) {
  return error => error instanceof StrayError && error.status === status;
}

test('the relay is optional and available only for the current sit-out', t => {
  const db = setup(t);
  db.saveMember(kim);
  db.saveMember(ray);
  db.enroll(String(kim.id), today.due);
  db.enroll(String(ray.id), today.due);
  draw(db, today, [sam]);
  assert.equal(getStray(db, sam, today).status, 'available');
  assert.equal(getStray(db, kim, today).status, 'watching');
  assert.throws(() => move(db, kim, 'take'), fails(403));
  assert.throws(() => move(db, ray, 'take', {}, { ...today, eligible: true }), fails(403));
  assert.equal(move(db, sam, 'decline').status, 'declined');
  assert.throws(() => move(db, sam, 'take'), fails(409));
  assert.equal(getStray(db, sam, next).status, 'watching');
  assert.equal(db.db.prepare('SELECT count(*) AS n FROM outbox').get().n, 3);
  assert.equal(db.db.prepare('SELECT count(*) AS n FROM results').get().n, 3);
});

test('handoffs find pull requests from forks without assuming an upstream branch exists', () => {
  assert.equal(branchUrl(today.repoUrl, 'main'), today.repoUrl + '/tree/main');
  const search = new URL(branchUrl(today.repoUrl, 'moon-radio'));
  assert.equal(search.pathname, '/example/the-stray/pulls');
  assert.equal(search.searchParams.get('q'), 'is:pr head:moon-radio');
});

test('refreshing an expired invitation removes the previous turn instead of showing the trail', t => {
  const db = setup(t);
  draw(db, today, [sam]);
  move(db, sam, 'take');
  const root = {
    hidden: false,
    children: ['previous turn'],
    replaceChildren(...children) { this.children = children; },
  };
  mountStray(root, assert.fail, getStray(db, sam, next));
  assert.equal(root.hidden, true);
  assert.deepEqual(root.children, []);
});

test('two connections see one keeper, with release on pass or at the weekly cutoff', t => {
  const directory = mkdtempSync(join(tmpdir(), 'stray-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const filename = join(directory, 'relay.db');
  const first = new CoffeeDatabase(filename);
  draw(first, today, [sam, kim, ray]);
  const second = new CoffeeDatabase(filename);
  assert.equal(getStray(second, kim, today).status, 'available');
  assert.equal(move(first, sam, 'take').status, 'holding');
  assert.equal(getStray(second, kim, today).status, 'busy');
  assert.throws(() => move(second, kim, 'take'), fails(409));
  assert.throws(() => move(second, kim, 'pass'), fails(409));
  assert.equal(move(first, sam, 'pass', { note: 'Try a silent alarm.' }).status, 'passed');
  assert.throws(() => move(second, sam, 'pass'), fails(409));
  assert.equal(move(second, kim, 'take').status, 'holding');
  first.close();
  second.close();

  const reopened = setup(t, filename);
  assert.equal(getStray(reopened, kim, today).status, 'holding');
  assert.equal(getStray(reopened, ray, today).history[0].note, 'Try a silent alarm.');
  draw(reopened, next, [kim, ray]);
  assert.equal(move(reopened, ray, 'take', {}, next).status, 'holding');
  assert.throws(() => move(reopened, kim, 'pass', { due: today.due }, next), fails(409));
  assert.equal(move(reopened, ray, 'pass', {}, next).history.length, 1);
});

test('handoffs preserve independent and earlier branches and expose no account fields', t => {
  const db = setup(t);
  draw(db, today, [sam, kim, ray]);
  move(db, sam, 'take');
  move(db, sam, 'pass', { branch: 'beep' });
  move(db, kim, 'take');
  move(db, kim, 'pass', { origin: null, branch: 'moon-radio' });
  move(db, ray, 'take');
  const result = move(db, ray, 'pass', { origin: 'beep', branch: 'beep-2', note: '  Louder.  ' });
  assert.deepEqual(result.history.map(row => ({ ...row })), [
    { round: today.due, origin: 'beep', branch: 'beep-2', note: 'Louder.' },
    { round: today.due, origin: null, branch: 'moon-radio', note: null },
    { round: today.due, origin: 'main', branch: 'beep', note: null },
  ]);
  assert.doesNotMatch(JSON.stringify(result), /10001|10002|10003|Sam|Kim|Ray|member_id/);
  draw(db, next, [kim]);
  move(db, kim, 'take', {}, next);
  const same = move(db, kim, 'pass', { branch: 'beep', origin: 'beep' }, next);
  assert.equal(same.history[0].origin, 'beep');
});

test('invalid branches and notes keep the turn open and history intact', t => {
  const db = setup(t);
  draw(db, today, [sam]);
  move(db, sam, 'take');
  for (const fields of [
    { branch: '../other' }, { branch: 'https://example.com' }, { branch: 'a/b' },
    { branch: 'a#b' }, { branch: 'a'.repeat(49) }, { branch: ['a'] },
    { branch: 'main', origin: null }, { branch: 'a', origin: 'missing' },
    { note: 'a'.repeat(201) }, { note: 'a\nb' }, { note: '\u202E' }, { note: {} },
  ]) assert.throws(() => move(db, sam, 'pass', fields), fails(400));
  const result = getStray(db, sam, today);
  assert.equal(result.status, 'holding');
  assert.deepEqual(result.history, []);
});

test('pilot turns are isolated from the real relay and from other pilots', t => {
  const db = setup(t);
  draw(db, today, [sam]);
  move(db, sam, 'take');
  assert.throws(() => move(db, sam, 'take', {}, { ...pilot, eligible: false }), fails(403));
  assert.throws(() => move(db, sam, 'take', { scope: 'pilot:2' }, pilot), fails(409));
  move(db, sam, 'take', {}, pilot);
  assert.equal(move(db, sam, 'pass', { branch: 'pretend' }, pilot).history.length, 1);
  assert.equal(getStray(db, sam, today).status, 'holding');
  assert.deepEqual(getStray(db, sam, today).history, []);
  const second = getStray(db, sam, { ...pilot, scope: 'pilot:2' });
  assert.equal(second.status, 'available');
  assert.deepEqual(second.history, []);
});

test('the weekly API rechecks signed group access and accepts handoffs only from the actual keeper', async t => {
  const db = setup(t);
  draw(db, today, [sam]);
  const token = '123:fake';
  const now = Date.parse(today.due + 'T12:15:00Z');
  const members = new Set([sam.id, kim.id]);
  const telegram = {
    async call(method, params) {
      assert.equal(method, 'getChatMember');
      assert.equal(params.chat_id, -1234);
      return { status: members.has(params.user_id) ? 'member' : 'left' };
    },
  };
  const server = createMiniApp({ db, telegram, token, groupId: -1234, now: () => now, repoUrl: today.repoUrl });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));

  function request(user, body) {
    const headers = {};
    if (user) {
      const fields = { auth_date: String(now / 1000), user: JSON.stringify(user) };
      const key = createHmac('sha256', 'WebAppData').update(token).digest();
      const text = 'auth_date=' + fields.auth_date + '\nuser=' + fields.user;
      const hash = createHmac('sha256', key).update(text).digest('hex');
      headers.authorization = 'tma ' + new URLSearchParams({ ...fields, hash });
    }
    return fetch('http://127.0.0.1:' + server.address().port + '/api/stray', {
      method: body ? 'POST' : 'GET', headers, body: JSON.stringify(body),
    });
  }

  const take = { action: 'take', scope: 'weekly', due: today.due };
  assert.equal((await request()).status, 401);
  assert.equal((await request(ray)).status, 403);
  const invitation = await request(sam);
  assert.equal(invitation.headers.get('cache-control'), 'no-store');
  assert.equal((await invitation.json()).status, 'available');
  assert.equal((await request(kim, { ...take, eligible: true, member_id: sam.id })).status, 403);
  assert.equal((await (await request(sam, take)).json()).status, 'holding');
  assert.equal((await request(sam, take)).status, 409);

  const pass = { ...take, action: 'pass', origin: null, branch: 'lunar', note: 'Mind the moon.' };
  members.delete(sam.id);
  assert.equal((await request(sam, pass)).status, 403);
  assert.equal((await request(sam)).status, 403);
  members.add(sam.id);
  assert.equal((await request(sam, { ...pass, branch: '../other' })).status, 400);
  assert.equal((await request(sam, pass)).status, 200);
  const viewer = await (await request(kim)).json();
  assert.equal(viewer.status, 'watching');
  assert.equal(viewer.repoUrl, today.repoUrl);
  assert.deepEqual(viewer.history, [{ round: today.due, origin: null, branch: 'lunar', note: 'Mind the moon.' }]);
  assert.doesNotMatch(JSON.stringify(viewer), /10001|Sam/);
  assert.equal((await request(ray)).status, 403);
});
