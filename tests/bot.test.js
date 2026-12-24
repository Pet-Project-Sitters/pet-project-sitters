import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { promisify } from 'node:util';
import { createBot, deliverPending, drawWhenCaughtUp, pollTelegram, runDelivery } from '../src/bot.js';
import { matchMessage, pairMembers, weeks } from '../src/coffee.js';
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
  const temp = mkdtempSync(join(tmpdir(), 'pet-project-sitters-'));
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
      if (method === 'sendPhoto') {
        assert.ok(params instanceof FormData);
        params = {
          chat_id: Number(params.get('chat_id')),
          caption: params.get('caption'),
          caption_entities: JSON.parse(params.get('caption_entities')),
          reply_markup: JSON.parse(params.get('reply_markup')),
        };
      } else assert.equal(method, 'sendMessage');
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
  f.db.drawDueRounds(due, later, { random: () => 0.99 });
  const result = id => ({ ...f.db.status(id, DATE).latest });
  const firstResults = ['11', '22', '33'].map(result);
  assert.equal(firstResults.filter(row => row.partner_id === null).length, 1);
  assert.equal(firstResults[1].partner_id, '33');
  assert.equal(firstResults[2].partner_id, '22');

  f.reopen();
  f.db.drawDueRounds(due, later, { random: () => assert.fail('A completed round was redrawn') });
  assert.deepEqual(['11', '22', '33'].map(result), firstResults);
  await f.deliver();
  assert.equal(f.sent.length, 3);
  assert.match(f.sent.find(item => item.chat_id === 22).caption, /Casey/);
  assert.match(f.sent.find(item => item.chat_id === 11).text, /No match this round/);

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
  assert.match(f.sent.at(-1).text, /No match this round/);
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
  f.db.drawDueRounds(DATE, DUE, { random: () => 0.99 });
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
  assert.doesNotMatch(f.sent.find(item => item.chat_id === 22).caption, /Barcelona/);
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
    if (method === 'sendPhoto' && params.get('chat_id') === '11') {
      throw new TelegramError(method, 400, 0, 'BUTTON_USER_PRIVACY_RESTRICTED');
    }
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
  assert.match(fallback.text, /You matched with Sam!/);
  assert.match(fallback.text, /Try saying “Hey!/);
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
  const [draft] = notice.reply_markup.inline_keyboard[0];
  assert.equal(new URL(draft.url).pathname, '/new_22');
  assert.match(new URL(draft.url).searchParams.get('text'), /When are you free for a call this week/);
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

test('incompatible members can retry in the app without a silent online signup', async t => {
  const f = fixture(t);
  const miniAppUrl = 'https://pilot.example.com/';
  const local = { mode: 'in_person', city: 'Lisbon, Portugal', placeId: 2267057 };
  for (const id of [11, 22]) {
    f.db.saveMember(user(id));
    f.db.enroll(String(id), DATE, id === 11 ? local : { mode: 'online' });
  }
  f.setTime(DUE);
  await drawWhenCaughtUp({ db: f.db, telegram: f.telegram, groupId: GROUP, miniAppUrl, now: f.now });
  f.reopen();
  await f.deliver();
  assert.equal(f.sent.length, 2);
  for (const notice of f.sent) {
    assert.match(notice.text, notice.chat_id === 11 ? /No compatible in-person/ : /No match this round/);
    assert.doesNotMatch(notice.text, /odd number|\/join|Lisbon/);
    assert.equal(notice.reply_markup.inline_keyboard[0][0].web_app.url, miniAppUrl);
  }

  const next = weeks(new Date(DUE)).open;
  const handle = createBot({ db: f.db, telegram: f.telegram, groupId: GROUP, username: 'CoffeeBot', miniAppUrl, now: f.now });
  for (const [id, text] of [[1, '/join'], [1, '/join'], [2, 'Join next round'], [3, '/status']]) {
    await handle(message(id, user(11), text));
  }
  await f.deliver();
  assert.equal(f.sent.length, 6);
  assert.match(f.sent[2].text, /confirm in the app/);
  assert.equal(f.sent.at(-1).reply_markup.inline_keyboard[0][0].web_app.url, miniAppUrl);
  assert.equal(f.db.status('11', next).enrolled, false);
  f.db.enroll('11', next, local);
  await handle(message(4, user(11), '/join'));
  await f.deliver();
  assert.match(f.sent.at(-1).text, /already/);
  assert.deepEqual({ ...f.db.status('11', next).preferences }, local);
});

test('group invitation, welcome and match let either person start the conversation', async t => {
  const f = fixture(t);
  const miniAppUrl = 'https://example.com/';
  const handle = createBot({ db: f.db, telegram: f.telegram, groupId: GROUP, username: 'CoffeeBot', miniAppUrl, now: f.now });
  await handle(message(1, user(11), '/coffee@CoffeeBot', { id: GROUP, type: 'supergroup' }));
  await handle(message(2, user(11), '/start coffee'));
  await f.deliver();
  const [group, welcome] = f.sent;
  assert.equal(group.chat_id, GROUP);
  for (const { text } of [group, welcome]) {
    assert.match(text, /Meet someone who's building something of their own\./);
    assert.match(text, /swap projects/);
    assert.doesNotMatch(text, /developer|side project|cofounder/i);
  }
  assert.equal(group.reply_markup.inline_keyboard[0][0].url, 'https://t.me/CoffeeBot?start=coffee');
  assert.equal(welcome.reply_markup.inline_keyboard[0][0].web_app.url, miniAppUrl);
  for (const id of [11, 22]) {
    f.db.saveMember(user(id));
    f.db.enroll(String(id), DATE, { mode: 'in_person', city: 'Porto', placeId: 2735943 });
  }
  f.setTime(DUE);
  await drawWhenCaughtUp({ db: f.db, telegram: f.telegram, groupId: GROUP, miniAppUrl, now: f.now });
  await f.deliver();
  assert.equal(f.sent.length, 4);
  for (const notice of f.sent.slice(2)) {
    const partner = notice.chat_id === 11 ? 22 : 11;
    assert.match(notice.caption, /In person · Porto/);
    assert.doesNotMatch(notice.caption, /Schedule a coffee|Swap projects|Set a date|the host|the sitter|midweek|first|switch roles/i);
    const buttons = notice.reply_markup.inline_keyboard.flat();
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].text, 'Say hello');
    const link = new URL(buttons[0].url);
    assert.equal(link.origin + link.pathname, 'https://t.me/member_' + partner);
    assert.match(link.searchParams.get('text'), /When are you free for coffee this week/);
    assert.doesNotMatch(link.searchParams.get('text'), /Porto|member_|https:/);
  }
});

test('older Telegram events cannot undo a newer confirmation after reopening SQLite', async t => {
  const f = fixture(t);
  const member = user(11);
  const confirmed = BEFORE / 1000;
  f.db.saveMember(member);
  f.db.enroll('11', DATE, { mode: 'online' }, confirmed - 20);
  f.db.enroll('11', DATE, { mode: 'in_person', city: 'Lisbon', placeId: 2267057 }, confirmed);
  f.reopen();
  const skip = message(1, member, '/skip');
  skip.message.date = confirmed - 1;
  await f.handle(skip);
  await f.handle({
    update_id: 2,
    chat_member: { date: confirmed - 1, chat: { id: GROUP }, new_chat_member: { status: 'left', user: member } },
  });
  assert.equal(f.db.status('11', DATE).preferences.mode, 'in_person');
  await f.deliver();
  assert.match(f.sent[0].text, /after this request/);
  const tied = message(3, member, '/skip');
  tied.message.date = confirmed;
  await f.handle(tied);
  assert.equal(f.db.status('11', DATE).enrolled, false);
});

test('a late Mini App join points to the currently available round, even before the draw', async t => {
  const f = fixture(t);
  f.setTime(DUE);
  const handle = createBot({ db: f.db, telegram: f.telegram, groupId: GROUP, username: 'CoffeeBot',
    miniAppUrl: 'https://example.com/', now: f.now });
  f.db.saveMember(user(11));
  f.db.enroll('11', DATE, { mode: 'online' });
  for (const id of [1, 2]) {
    const join = message(id, user(11), '/join');
    join.message.date = BEFORE / 1000;
    await handle(join);
    await f.deliver();
    assert.match(f.sent.at(-1).text, /confirm.*14 December 2026/);
    f.db.drawDueRounds(DATE, DUE);
  }
  assert.equal(f.db.status('11', '2026-12-14').enrolled, false);
});

test('status never prompts enrolled participants to retry after sitting out', async t => {
  const f = fixture(t);
  await f.handle(message(1, user(11), '/join'));
  f.setTime(DUE);
  f.db.drawDueRounds(DATE, DUE);
  await f.deliver();
  assert.match(f.sent.at(-1).text, /\/join to sign up online/);
  await f.handle(message(2, user(11), '/join'));
  assert.equal(f.db.status('11', '2026-12-14').preferences.mode, 'online');
  for (const [id, miniAppUrl] of [[3, undefined], [4, 'https://example.com/']]) {
    const handle = createBot({ db: f.db, telegram: f.telegram, groupId: GROUP, username: 'CoffeeBot', miniAppUrl, now: f.now });
    await handle(message(id, user(11), '/status'));
    await f.deliver();
    assert.match(f.sent.at(-2).text, /on the list/);
    assert.match(f.sent.at(-1).text, /No match this round/);
    assert.doesNotMatch(f.sent.at(-1).text, /\/join|try again/);
    assert.equal(f.sent.at(-1).reply_markup, undefined);
  }
});

test('v4 enrollments survive the confirmation timestamp upgrade and can still be cancelled', t => {
  const f = fixture(t);
  f.db.saveMember(user(11));
  f.db.enroll('11', DATE, { mode: 'in_person', city: 'Porto', placeId: 2735943 });
  const old = new DatabaseSync(f.filename);
  old.exec('ALTER TABLE enrollments DROP COLUMN confirmed_at; PRAGMA user_version=4;');
  old.close();
  f.reopen();
  assert.equal(f.db.status('11', DATE).preferences.placeId, 2735943);
  assert.equal(f.db.cancel('11', DATE, BEFORE / 1000), true);
  f.reopen();
  assert.equal(f.db.status('11', DATE).enrolled, false);
});

test('private blocks respect newer confirmations and win same-second ties', async t => {
  const f = fixture(t);
  const confirmed = BEFORE / 1000;
  f.db.saveMember(user(11));
  for (const [index, offset] of [-1, 0, 1].entries()) {
    f.db.enroll('11', DATE, { mode: 'online' }, confirmed);
    await f.handle({
      update_id: index + 1,
      my_chat_member: { date: confirmed + offset, chat: { id: 11, type: 'private' }, new_chat_member: { status: 'kicked' } },
    });
    assert.equal(f.db.status('11', DATE).enrolled, offset < 0);
  }
});

test('only current unmatched results offer The Stray, including status and delayed retries', async t => {
  const f = fixture(t);
  const miniAppUrl = 'https://example.com/';
  const next = Date.parse('2026-12-14T10:00:00Z');
  f.db.saveMember(user(11));
  f.db.enroll('11', DATE);
  f.db.drawDueRounds(DATE, DUE, { miniAppUrl });
  f.setTime(next - 1000);
  await f.deliver();
  assert.match(f.sent[0].text, /The Stray/);
  assert.match(f.sent[0].reply_markup.inline_keyboard[0][0].text, /The Stray/);
  assert.equal(f.sent[0].stray, undefined);
  const status = async id => {
    const handle = createBot({ db: f.db, telegram: f.telegram, groupId: GROUP, username: 'CoffeeBot', miniAppUrl, now: f.now });
    await handle(message(id, user(11), '/status'));
    await f.deliver();
  };
  await status(1);
  assert.match(f.sent.at(-1).text, /The Stray/);
  f.db.enqueue(11, matchMessage(f.db.status('11', DATE).latest, { miniAppUrl }), next - 1000);
  f.failNext(new TelegramError('sendMessage', 429, 1));
  await f.deliver();
  f.reopen();
  f.setTime(next);
  await f.deliver();
  assert.equal(f.sent.length, 4);
  const delayed = f.sent.at(-1);
  assert.match(delayed.text, /No match this round/);
  assert.doesNotMatch(JSON.stringify(delayed), /stray/i);
  await status(2);
  assert.match(f.sent.at(-1).text, /7 December 2026/);
  assert.doesNotMatch(JSON.stringify(f.sent.at(-1)), /stray/i);
});

test('a late sit-out notice accounts for an existing next-round signup', async t => {
  const f = fixture(t);
  f.db.saveMember(user(11));
  for (const round of [DATE, '2026-12-14']) f.db.enroll('11', round, { mode: 'online' });
  f.setTime(DUE);
  f.db.drawDueRounds(DATE, DUE, { miniAppUrl: 'https://example.com/' });
  await f.deliver();
  assert.match(f.sent[0].text, /No match this round/);
  assert.doesNotMatch(f.sent[0].text, /try again/);
  assert.equal(f.sent[0].reply_markup, undefined);
});

test('a fresh database stores only the match and meeting details', t => {
  const f = fixture(t);
  const db = new DatabaseSync(f.filename, { readOnly: true });
  try {
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 7);
    assert.deepEqual(db.prepare('PRAGMA table_info(results)').all().map(row => row.name),
      ['round', 'member_id', 'partner_id', 'meeting', 'city']);
  } finally {
    db.close();
  }
});

test('both people receive the same optional greeting after restart, redraw and /status', async t => {
  const f = fixture(t);
  for (const id of [11, 22, 33, 44, 55]) await f.handle(message(id, user(id), '/join'));
  await f.deliver();
  f.sent.length = 0;
  f.setTime(DUE);
  f.db.drawDueRounds(DATE, DUE, { random: () => 0.99 });
  f.reopen();
  f.db.drawDueRounds(DATE, DUE, { random: () => assert.fail('Unexpected reroll') });
  await f.deliver();
  assert.equal(f.sent.length, 5);
  const greetings = new Set();
  for (const id of [22, 33, 44, 55]) {
    const first = f.sent.find(n => n.chat_id === id);
    assert.match(first.caption, /You matched with/);
    const link = new URL(first.reply_markup.inline_keyboard[0][0].url);
    greetings.add(link.searchParams.get('text'));
    await f.handle(message(100 + id, user(id), '/status'));
    await f.deliver();
    assert.deepEqual(f.sent.at(-1), first);
  }
  assert.equal(greetings.size, 1);
  assert.match([...greetings][0], /When are you free for a call this week/);
  assert.doesNotMatch(f.sent.find(n => n.chat_id === 11).text, /Meet |Say hello/);
});

test('the v6 draft database keeps old results without exposing or assigning roles', async t => {
  const f = fixture(t);
  for (const id of [11, 22]) f.db.saveMember(user(id));
  const old = new DatabaseSync(f.filename);
  old.exec(`
    ALTER TABLE results ADD COLUMN starting_role TEXT;
    PRAGMA user_version = 6;
    INSERT INTO rounds VALUES ('2026-11-30', 123);
    INSERT INTO results (round, member_id, partner_id, starting_role)
      VALUES ('2026-11-30', '11', '22', 'host'), ('2026-11-30', '22', '11', 'sitter');
  `);
  old.close();
  f.reopen();
  const previous = f.db.status('11', DATE).latest;
  assert.equal('role' in previous, false);
  assert.equal(previous.partner_id, '22');
  await f.handle(message(1, user(11), '/status'));
  await f.deliver();
  assert.match(f.sent.at(-1).caption, /You matched with Member 22!/);
  assert.doesNotMatch(f.sent.at(-1).caption, /the host|midweek/i);
  for (const id of ['11','22']) f.db.enroll(id, DATE, { mode: 'online' });
  f.db.drawDueRounds(DATE, DUE);
  const db = new DatabaseSync(f.filename, { readOnly: true });
  try {
    assert.equal(db.prepare('SELECT starting_role FROM results WHERE round = ?').get(DATE).starting_role, null);
    assert.equal(db.prepare('SELECT starting_role FROM results WHERE round = ? AND member_id = ?')
      .get('2026-11-30', '11').starting_role, 'host');
  } finally {
    db.close();
  }
});

test('pilot prioritizes an in-person-only participant when one member could meet either way', () => {
  const local = { city: 'Lisbon, Portugal', placeId: 2267057 };
  const formats = new Map([
    ['Ana', { ...local, mode: 'in_person' }],
    ['Ben', { ...local, mode: 'open' }],
    ['Cy', { mode: 'online' }],
  ]);
  const history = [];
  for (const [index, round] of ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'].entries()) {
    const pairs = pairMembers([...formats.keys()], history, () => index / 4, formats);
    assert.deepEqual(Object.fromEntries(pairs), { Ana: 'Ben', Ben: 'Ana', Cy: null });
    for (const [member_id, partner_id] of pairs) history.push({ round, member_id, partner_id });
  }
});
