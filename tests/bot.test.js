import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { promisify } from 'node:util';
import { createBot, deliverPending, drawWhenCaughtUp, pollTelegram, runDelivery } from '../src/bot.js';
import { pairMembers, weeks } from '../src/coffee.js';
import { readConfig } from '../src/config.js';
import { CoffeeDatabase } from '../src/database.js';
import { TelegramError } from '../src/telegram.js';

const GROUP = -10012345;
const DATE = '2026-12-07';
const BEFORE = Date.parse(DATE + 'T09:59:59Z');
const DUE = Date.parse(DATE + 'T10:00:00Z');

function user(id, name = 'Member ' + id) {
  return { id, first_name: name, username: 'member_' + id };
}

function message(updateId, from, text, chat = { id: from.id, type: 'private' }) {
  return { update_id: updateId, message: { from, text, chat } };
}

function fixture(t) {
  const temp = mkdtempSync(join(tmpdir(), 'random-coffee-'));
  const filename = join(temp, 'coffee.sqlite');
  let db = new CoffeeDatabase(filename);
  let time = BEFORE;
  const sent = [];
  let memberChecks = 0;
  let nextFailure;
  const telegram = {
    async call(method, params) {
      if (method === 'getChatMember') {
        memberChecks++;
        assert.equal(params.chat_id, GROUP);
        return { status: params.user_id === 99 ? 'left' : 'member' };
      }
      assert.equal(method, 'sendMessage');
      if (nextFailure) {
        const error = nextFailure;
        nextFailure = undefined;
        throw error;
      }
      sent.push(params);
    },
  };
  const now = () => time;
  const handle = () => createBot({ db, telegram, groupId: GROUP, username: 'CoffeeBot', now });

  t.after(() => {
    db.close();
    rmSync(temp, { recursive: true, force: true });
  });
  return {
    get db() { return db; },
    get membershipRequests() { return memberChecks; },
    setTime(value) { time = value; },
    failNext(error) { nextFailure = error; },
    reopen() {
      db.close();
      db = new CoffeeDatabase(filename);
    },
    handle(update) { return handle()(update); },
    deliver() { return deliverPending({ db, telegram, now }); },
    filename, now, telegram, sent,
  };
}

test('the weekly cutoff is Monday at 10:00 Lisbon time in winter and summer', () => {
  assert.deepEqual(weeks(new Date(BEFORE)), { due: '2026-11-30', open: DATE });
  assert.deepEqual(weeks(new Date(DUE)), { due: DATE, open: '2026-12-14' });
  assert.deepEqual(weeks(new Date('2026-06-08T08:59:59Z')), { due: '2026-06-01', open: '2026-06-08' });
  assert.deepEqual(weeks(new Date('2026-06-08T09:00:00Z')), { due: '2026-06-08', open: '2026-06-15' });
});

test('enrollment and cancellation are idempotent and survive a database reopen', async t => {
  const f = fixture(t);
  const member = user(11);
  const joinUpdate = message(1, member, 'Join next round');

  await f.handle(message(0, member, '/start coffee'));
  assert.equal(f.db.status('11', DATE).enrolled, false);
  await f.handle(joinUpdate);
  await f.handle(message(2, member, '/join'));
  assert.equal(f.db.status('11', DATE).enrolled, true);

  f.reopen();
  assert.equal(f.db.status('11', DATE).enrolled, true);
  await f.handle(message(3, member, 'Cancel participation'));
  await f.handle(joinUpdate);
  await f.handle(message(4, member, '/skip'));
  assert.equal(f.membershipRequests, 2);

  f.reopen();
  assert.equal(f.db.status('11', DATE).enrolled, false);
  await f.deliver();
  assert.equal(f.sent.length, 5);
  assert.match(f.sent[0].text, /next draw/);
  assert.match(f.sent[1].text, /on the list/);
  assert.match(f.sent[2].text, /already/);
  assert.match(f.sent[3].text, /cancelled/);
  assert.match(f.sent[4].text, /not enrolled/);
});

test('only group members can enroll and a group departure drops open enrollment', async t => {
  const f = fixture(t);
  await f.handle(message(1, user(99), '/join'));
  assert.equal(f.db.status('99', DATE).enrolled, false);

  const member = user(11);
  await f.handle(message(2, member, '/join'));
  await f.handle({
    update_id: 3,
    chat_member: { chat: { id: GROUP }, new_chat_member: { status: 'left', user: member } },
  });
  assert.equal(f.db.status('11', DATE).enrolled, false);
});

test('a late scheduler run draws a missed round once and persists results and notifications', async t => {
  const f = fixture(t);
  await f.handle(message(1, user(11, 'Alice'), '/join'));
  await f.handle(message(2, user(22, 'Bob'), '/join'));
  await f.handle(message(3, user(33, 'Casey'), '/join'));
  await f.deliver();
  f.sent.length = 0;

  f.db.drawDueRounds(weeks(new Date(BEFORE)).due, BEFORE);
  assert.equal(f.db.status('11', DATE).latest, undefined);
  f.reopen();

  const later = DUE + 8 * 24 * 60 * 60 * 1000;
  f.setTime(later);
  const due = weeks(new Date(later)).due;
  f.db.drawDueRounds(due, later, () => 0.99);
  const result = id => ({ ...f.db.status(id, DATE).latest });
  const firstResults = ['11', '22', '33'].map(result);
  assert.equal(firstResults.filter(row => row.partner_id === null).length, 1);
  assert.equal(firstResults[1].partner_id, '33');
  assert.equal(firstResults[2].partner_id, '22');

  f.reopen();
  f.db.drawDueRounds(due, later, () => assert.fail('A completed round was redrawn'));
  assert.deepEqual(['11', '22', '33'].map(result), firstResults);
  await f.deliver();
  assert.equal(f.sent.length, 3);
  assert.match(f.sent.find(item => item.chat_id === 22).text, /Casey/);
  assert.match(f.sent.find(item => item.chat_id === 11).text, /odd number/);

  f.reopen();
  f.db.drawDueRounds(due, later);
  await f.deliver();
  assert.equal(f.sent.length, 3);
});

test('two restarted processes can only record one draw', async t => {
  const f = fixture(t);
  await f.handle(message(1, user(11), '/join'));
  await f.handle(message(2, user(22), '/join'));
  await f.deliver();
  f.sent.length = 0;

  const database = new URL('../src/database.js', import.meta.url);
  const script = [
    'import { CoffeeDatabase } from ' + JSON.stringify(database.href) + ';',
    'const db = new CoffeeDatabase(process.argv[1]);',
    'try { db.drawDueRounds(process.argv[2], Number(process.argv[3])); } finally { db.close(); }',
  ].join('\n');
  const args = ['--input-type=module', '--eval', script, f.filename, DATE, String(DUE)];
  const run = promisify(execFile);
  await Promise.all([run(process.execPath, args), run(process.execPath, args)]);

  f.reopen();
  f.setTime(DUE);
  assert.equal(f.db.status('11', DATE).latest.partner_id, '22');
  assert.equal(f.db.status('22', DATE).latest.partner_id, '11');
  await f.deliver();
  assert.equal(f.sent.length, 2);
});

test('a failed notification retries after reopening SQLite', async t => {
  const f = fixture(t);
  await f.handle(message(1, user(11), '/join'));
  f.failNext(new TelegramError('sendMessage', 429, 3));
  assert.equal(await f.deliver(), 3000);

  f.setTime(BEFORE + 2999);
  f.reopen();
  await f.deliver();
  assert.deepEqual(f.sent, []);

  f.setTime(BEFORE + 3000);
  await f.deliver();
  assert.equal(f.sent.length, 1);
});

test('scheduler entry point draws a due round and sends its notification', async t => {
  const f = fixture(t);
  await f.handle(message(1, user(11), '/join'));
  await f.deliver();
  f.setTime(DUE);

  const controller = new AbortController();
  const telegram = {
    async call(method, params) {
      await f.telegram.call(method, params);
      controller.abort();
    },
  };
  await drawWhenCaughtUp({ db: f.db, telegram: f.telegram, groupId: GROUP, now: f.now });
  await assert.rejects(runDelivery({ db: f.db, telegram, now: f.now, signal: controller.signal }), {
    name: 'AbortError',
  });
  assert.equal(f.db.status('11', DATE).latest.round, DATE);
  assert.match(f.sent.at(-1).text, /odd number/);
  assert.equal(f.db.nextMessage(DUE), undefined);
});

test('polling acknowledges processed batches and clears the offset while idle', async () => {
  const controller = new AbortController();
  const offsets = [];
  const handled = [];
  const telegram = {
    async call(method, { offset }) {
      assert.equal(method, 'getUpdates');
      offsets.push(offset);
      if (offsets.length === 1) return [{ update_id: 9 }, { update_id: 10 }];
      if (offsets.length === 3) controller.abort();
      return [];
    },
  };
  await pollTelegram({
    telegram,
    handleUpdate(update) { handled.push(update.update_id); },
    signal: controller.signal,
  });
  assert.deepEqual(handled, [9, 10]);
  assert.deepEqual(offsets, [undefined, 11, undefined]);
});

test('pairing prefers less recent matches and rotates the participant without a match', () => {
  const history = [
    { round: '2026-11-30', member_id: '11', partner_id: null },
    { round: '2026-11-30', member_id: '22', partner_id: '33' },
    { round: '2026-11-30', member_id: '33', partner_id: '22' },
  ];
  assert.deepEqual(pairMembers(['11', '22', '33'], history, () => 0.99), [
    ['22', null], ['11', '33'], ['33', '11'],
  ]);
});

test('Railway requires and uses a persistent volume', () => {
  const env = {
    TELEGRAM_BOT_TOKEN: '123:fake-token',
    TELEGRAM_GROUP_ID: String(GROUP),
    RAILWAY_ENVIRONMENT_ID: 'test-env',
  };
  assert.throws(() => readConfig(env), /persistent Railway volume/);
  const withVolume = { ...env, RAILWAY_VOLUME_MOUNT_PATH: '/data' };
  assert.throws(() => readConfig(withVolume), /public Railway HTTPS domain/);
  const config = readConfig({ ...withVolume, RAILWAY_PUBLIC_DOMAIN: 'coffee.example.com' });
  assert.equal(config.databasePath, '/data/coffee.sqlite');
  assert.equal(config.miniAppUrl, 'https://coffee.example.com/');
});

test('in-person-only attendees get a willing same-city match or sit out', async t => {
  const f = fixture(t);
  const choices = [
    [11, 'in_person', 'Lisbon'],
    [22, 'online', null],
    [33, 'open', 'lisbon'],
    [44, 'in_person', 'Porto'],
    [55, 'open', 'Barcelona'],
  ];
  for (const [id, mode, city] of choices) {
    await f.handle(message(id, user(id), '/join'));
    f.db.enroll(String(id), DATE, { mode, city });
  }
  await f.handle(message(200, user(11), '/join'));
  assert.equal(f.db.status('11', DATE).preferences.mode, 'in_person');
  await f.deliver();
  f.sent.length = 0;

  f.reopen();
  f.setTime(DUE);
  f.db.drawDueRounds(DATE, DUE, () => 0.99);
  f.reopen();

  const results = id => f.db.status(id, DATE).latest;
  assert.equal(results('11').partner_id, '33');
  assert.equal(results('11').meeting, 'required');
  assert.equal(results('33').city.toLowerCase(), 'lisbon');
  assert.equal(results('44').partner_id, null);
  assert.equal(results('44').meeting, 'unavailable');
  assert.equal(results('22').partner_id, '55');
  assert.equal(results('55').city, null);
  await f.deliver();
  assert.match(f.sent.find(item => item.chat_id === 44).text, /No compatible in-person match/);
  assert.doesNotMatch(f.sent.find(item => item.chat_id === 22).text, /Barcelona/);
});

test('existing enrollments migrate to online without losing previous results', t => {
  const temp = mkdtempSync(join(tmpdir(), 'coffee-migration-'));
  const filename = join(temp, 'coffee.sqlite');
  const previous = new DatabaseSync(filename);
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  previous.exec(`
    CREATE TABLE members (id TEXT PRIMARY KEY, name TEXT, username TEXT);
    CREATE TABLE enrollments (round TEXT, member_id TEXT, PRIMARY KEY (round, member_id));
    CREATE TABLE results (round TEXT, member_id TEXT, partner_id TEXT, PRIMARY KEY (round, member_id));
    INSERT INTO members VALUES ('11', 'Sam', NULL);
    INSERT INTO enrollments VALUES ('2026-12-07', '11');
    INSERT INTO results VALUES ('2026-11-30', '11', NULL);
    PRAGMA user_version = 1;
  `);
  previous.close();

  const db = new CoffeeDatabase(filename);
  try {
    const status = db.status('11', DATE);
    assert.deepEqual({ ...status.preferences }, { mode: 'online', city: null, placeId: null });
    assert.equal(status.latest.round, '2026-11-30');
  } finally {
    db.close();
  }
});

test('different place IDs with the same city name are not in-person matches', () => {
  const preferences = new Map([
    ['11', { mode: 'in_person', placeId: 2267057, city: 'Lisbon' }],
    ['22', { mode: 'open', placeId: 4969622, city: 'Lisbon' }],
    ['33', { mode: 'open', placeId: 2267057, city: 'Lisboa' }],
  ]);
  assert.deepEqual(pairMembers([...preferences.keys()], [], () => 0.99, preferences), [
    ['11', '33'], ['33', '11'], ['22', null],
  ]);
});

test('restart drains pre-cutoff commands across multiple batches before drawing', async t => {
  const f = fixture(t);
  await f.handle(message(1, user(11), '/join'));
  await f.handle(message(2, user(22), '/join'));
  f.reopen();
  f.setTime(DUE + 60000);
  const dated = (updateId, id, command, date = BEFORE) => {
    const update = message(updateId, user(id), command);
    update.message.date = date / 1000;
    return update;
  };
  const cancel = dated(3, 11, '/skip');
  const batches = [[cancel], [cancel, dated(4, 33, '/join'), dated(5, 44, '/join', DUE)], []];
  const controller = new AbortController();
  const telegram = {
    async call(method, params) {
      if (method !== 'getUpdates') return f.telegram.call(method, params);
      assert.equal(params.timeout, 0);
      assert.equal(f.db.isDrawn(DATE), false);
      return batches.shift();
    },
  };
  await pollTelegram({
    telegram, signal: controller.signal, handleUpdate: f.handle,
    async onCaughtUp() {
      assert.equal(batches.length, 0);
      await drawWhenCaughtUp({ db: f.db, groupId: GROUP, telegram, now: f.now });
      controller.abort();
    },
  });
  assert.equal(f.db.status('11', DATE).latest, undefined);
  assert.equal(f.db.status('22', DATE).latest.partner_id, '33');
  const next = weeks(new Date(DUE)).open;
  assert.equal(f.db.status('33', next).enrolled, false);
  assert.equal(f.db.status('44', next).enrolled, true);
  await f.handle(dated(6, 44, '/skip'));
  assert.equal(f.db.status('44', next).enrolled, true);
  await f.deliver();
  assert.match(f.sent.at(-1).text, /closed/);
});

test('draw retries unknown membership and excludes a departure missed while offline', async t => {
  const f = fixture(t);
  for (const id of [11, 22, 33]) await f.handle(message(id, user(id), '/join'));
  await f.deliver();
  f.sent.length = 0;
  f.setTime(DUE);
  let offline = true;
  const telegram = {
    async call(method, params) {
      if (params.user_id === 11) return { status: 'left' };
      if (offline) throw new TelegramError(method, 503);
      return { status: 'member' };
    },
  };
  const run = () => drawWhenCaughtUp({ db: f.db, groupId: GROUP, telegram, now: f.now });
  await assert.rejects(run(), { code: 503 });
  assert.equal(f.db.isDrawn(DATE), false);
  assert.equal(f.db.nextMessage(DUE), undefined);
  f.reopen();
  offline = false;
  await run();
  await run();
  assert.equal(f.db.status('11', DATE).latest, undefined);
  assert.equal(f.db.status('22', DATE).latest.partner_id, '33');
  await f.deliver();
  assert.deepEqual(f.sent.map(m => m.chat_id).sort(), [22, 33]);
});

test('permanent membership errors do not block later commands or erase unverified signups', async t => {
  const f = fixture(t);
  await f.handle(message(1, user(11), '/join'));
  await f.handle(message(2, user(22), '/join'));
  f.telegram.call = async (method, { user_id }) => {
    throw new TelegramError(method, 400, 0, user_id === 11 ? 'Bad Request: chat not found' : 'Bad Request: USER_NOT_FOUND');
  };
  await f.handle(message(3, user(11), '/join'));
  await f.handle(message(4, user(22), '/join'));
  assert.equal(f.db.status('11', DATE).enrolled, true);
  assert.equal(f.db.status('22', DATE).enrolled, false);
  await f.handle(message(5, user(11), '/skip'));
  assert.equal(f.db.status('11', DATE).enrolled, false);
});

test('a rejected profile button falls back to text and retries after a restart', async t => {
  const f = fixture(t);
  await f.handle(message(1, user(11), '/join'));
  await f.handle(message(2, { id: 22, first_name: 'Sam' }, '/join'));
  await f.deliver();
  f.sent.length = 0;
  f.setTime(DUE);
  f.db.drawDueRounds(DATE, DUE);
  const original = f.telegram.call;
  let limited = true;
  f.telegram.call = async (method, params) => {
    if (params.chat_id === 11) {
      if (params.reply_markup) {
        assert.equal(params.reply_markup.inline_keyboard[0][0].url, 'tg://user?id=22');
        throw new TelegramError(method, 400, 0, 'BUTTON_USER_PRIVACY_RESTRICTED');
      }
      if (limited) throw new TelegramError(method, 429, 2);
    }
    return original(method, params);
  };
  assert.equal(await f.deliver(), 2000);
  f.reopen();
  f.setTime(DUE + 2000);
  limited = false;
  await f.deliver();
  const fallback = f.sent.find(item => item.chat_id === 11);
  assert.match(fallback.text, /Your match is Sam/);
  assert.match(fallback.text, /group member list/);
  assert.equal(fallback.reply_markup, undefined);
  assert.equal(f.sent.length, 2);
  assert.equal(f.db.nextMessage(f.now()), undefined);
});

test('same-city required attendees can rotate partners without stranding another attendee', () => {
  const preferences = new Map(['a', 'b', 'c', 'd'].map((id, i) => [
    id, { mode: i < 2 ? 'in_person' : 'open', city: 'Porto', placeId: 1 },
  ]));
  const history = [{ member_id: 'a', partner_id: 'b', round: DATE }];
  const draw = ids => new Map(pairMembers(ids, history, () => 0.99, preferences));
  const four = draw(['a', 'b', 'c', 'd']);
  assert.equal(four.get('a'), 'c');
  assert.equal(four.get('b'), 'd');
  assert.equal(draw(['a', 'b', 'c']).get('a'), 'b');
  preferences.get('d').mode = 'online';
  const online = draw(['a', 'b', 'c', 'd']);
  assert.equal(online.get('a'), 'b');
  assert.equal(online.get('c'), 'd');
});

test('a stale eligibility check cannot delete a newer enrollment for next week', async t => {
  const f = fixture(t);
  for (const id of [11, 22, 33]) await f.handle(message(id, user(id), '/join'));
  f.setTime(DUE);
  const next = weeks(new Date(DUE)).open;
  const telegram = {
    async call(method, params) {
      if (params.user_id === 11) throw new TelegramError(method, 400, 0, 'Bad Request: PARTICIPANT_ID_INVALID');
      if (params.user_id === 22) f.db.enroll('11', next);
      return { status: 'member' };
    },
  };
  await drawWhenCaughtUp({ db: f.db, telegram, groupId: GROUP, now: f.now });
  assert.equal(f.db.status('11', DATE).latest, undefined);
  assert.equal(f.db.status('11', next).enrolled, true);
  assert.equal(f.db.status('22', DATE).latest.partner_id, '33');
});

test('the draw uses the current Telegram profile and honors a private bot block', async t => {
  const f = fixture(t);
  for (const id of [11, 22, 33]) await f.handle(message(id, user(id), '/join'));
  await f.deliver();
  f.sent.length = 0;
  const block = {
    update_id: 44,
    my_chat_member: { chat: { id: 33, type: 'private' }, new_chat_member: { status: 'kicked' } },
  };
  await f.handle(block);
  await f.handle(block);
  f.setTime(DUE);
  const telegram = {
    async call(method, params) {
      return { status: 'member', user: { ...user(params.user_id), username: 'new_' + params.user_id } };
    },
  };
  await drawWhenCaughtUp({ db: f.db, telegram, groupId: GROUP, now: f.now });
  await f.deliver();
  assert.equal(f.db.status('33', DATE).latest, undefined);
  assert.equal(f.db.status('11', DATE).latest.username, 'new_22');
  const notice = f.sent.find(item => item.chat_id === 11);
  assert.equal(notice.reply_markup.inline_keyboard[0][0].url, 'https://t.me/new_22');
});

test('the v3 upgrade preserves enrollment and remembers the introduction across restarts', t => {
  const temp = mkdtempSync(join(tmpdir(), 'sitters-onboarding-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const filename = join(temp, 'coffee.sqlite');
  const previous = new DatabaseSync(filename);
  previous.exec(`
    CREATE TABLE members (id TEXT PRIMARY KEY, name TEXT, username TEXT);
    CREATE TABLE enrollments (round TEXT, member_id TEXT, mode TEXT, city TEXT, place_id INTEGER);
    CREATE TABLE results (round TEXT, member_id TEXT, partner_id TEXT, meeting TEXT, city TEXT);
    INSERT INTO members VALUES ('11', 'Sam', NULL), ('22', 'Taylor', NULL);
    INSERT INTO enrollments VALUES ('2026-12-07', '11', 'open', 'Lisbon, Portugal', 2267057);
    INSERT INTO results VALUES ('2026-11-30', '22', NULL, NULL, NULL);
    PRAGMA user_version = 3;
  `);
  previous.close();
  let db = new CoffeeDatabase(filename);
  try {
    assert.equal(db.hasSeenIntro('11'), true);
    assert.equal(db.hasSeenIntro('22'), true);
    assert.equal(db.hasSeenIntro('33'), false);
    db.completeIntro('33');
    db.completeIntro('33');
    db.close();
    db = new CoffeeDatabase(filename);
    assert.equal(db.hasSeenIntro('33'), true);
    assert.equal(db.status('33', DATE).enrolled, false);
    assert.equal(db.status('11', DATE).preferences.placeId, 2267057);
    assert.equal(db.status('22', DATE).latest.round, '2026-11-30');
  } finally {
    db.close();
  }
});
