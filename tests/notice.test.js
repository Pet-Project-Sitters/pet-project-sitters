import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { deliverPending } from '../src/bot.js';
import { matchMessage } from '../src/coffee.js';
import { CoffeeDatabase } from '../src/database.js';
import { createTelegram, TelegramError } from '../src/telegram.js';

const match = {
  round: '2026-12-07', partner_id: '22', name: 'Jo 🐈 <3', username: 'jo_dev',
  meeting: 'possible', city: 'Lisbon',
};

function setup(t, telegram = createTelegram('123:fake')) {
  const db = new CoffeeDatabase(':memory:');
  t.after(() => db.close());
  db.enqueue(11, matchMessage(match), 0);
  return { db, telegram, now: () => 0 };
}

test('the paired introduction is one multipart photo with a short caption and one contact', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    requests.push(new Request(url, init));
    return Response.json({ ok: true, result: true });
  });
  const context = setup(t);
  await deliverPending(context);
  assert.equal(requests.length, 1);
  const [request] = requests;
  assert.equal(request.method, 'POST');
  assert.match(request.url, /\/sendPhoto$/);
  const form = await request.formData();
  const file = form.get('photo');
  assert.equal(file.type, 'image/png');
  assert.equal(file.name, 'exchange.png');
  const bytes = Buffer.from(await file.arrayBuffer());
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16), 1280);
  assert.equal(bytes.readUInt32BE(20), 1280);
  assert.equal(form.has('animation'), false);
  assert.deepEqual(bytes, readFileSync(new URL('../src/data/exchange.png', import.meta.url)));
  assert.equal(form.get('chat_id'), '11');
  const heading = 'You matched with Jo 🐈 <3!';
  assert.equal(form.get('caption').replaceAll('\r\n', '\n'), heading + '\nOnline or in person · Lisbon · 7 December 2026');
  assert.deepEqual(JSON.parse(form.get('caption_entities')), [{ type: 'bold', offset: 0, length: heading.length }]);
  const actions = JSON.parse(form.get('reply_markup')).inline_keyboard.flat();
  assert.equal(actions.length, 1);
  assert.equal(actions[0].text, 'Say hello');
  const draft = new URL(actions[0].url);
  assert.equal(draft.pathname, '/jo_dev');
  assert.match(draft.searchParams.get('text'), /When are you free for coffee or a call this week/);
  assert.equal(context.db.nextMessage(0), undefined);
});

test('a rejected photo falls back to one complete introduction and old notices stay text', async t => {
  const calls = [];
  const context = setup(t, {
    async call(method, payload, { timeout }) {
      calls.push({ method, payload, timeout });
      if (method === 'sendPhoto') throw new TelegramError(method, 413);
    },
  });
  context.db.enqueue(22, { text: 'Already queued' }, 0);
  await deliverPending(context);
  assert.deepEqual(calls.map(c => c.method), ['sendPhoto', 'sendMessage', 'sendMessage']);
  assert.deepEqual(calls.map(c => c.timeout), [30000, undefined, undefined]);
  const { payload } = calls[1];
  assert.doesNotMatch(payload.text, /No project needed|cofounder/i);
  assert.ok(payload.text.includes([
    'Schedule a coffee or a call.',
    'Swap projects and experiment.',
    'Set a date to wrap up in a week.',
  ].join('\n')));
  assert.equal(payload.caption, undefined);
  assert.deepEqual(payload.reply_markup, JSON.parse(calls[0].payload.get('reply_markup')));
  assert.deepEqual(calls[2].payload, { chat_id: 22, text: 'Already queued' });
});

test('a timeout, outage or rate limit schedules a retry without an immediate text duplicate', async t => {
  for (const code of [undefined, 503, 429]) {
    const calls = [];
    const context = setup(t, {
      async call(method) {
        calls.push(method);
        if (calls.length === 1) throw new TelegramError(method, code, code === 429 ? 3 : 0);
      },
    });
    await deliverPending(context);
    const retry = code === 429 ? 3000 : 1000;
    assert.deepEqual(calls, ['sendPhoto']);
    assert.equal(context.db.nextMessage(retry - 1), undefined);
    await deliverPending({ ...context, now: () => retry });
    assert.deepEqual(calls, ['sendPhoto', 'sendPhoto']);
    assert.equal(context.db.nextMessage(retry), undefined);
  }
});
