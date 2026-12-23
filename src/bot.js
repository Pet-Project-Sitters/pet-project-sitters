import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { DRAW_TIME, matchMessage, roundDate, weeks } from './coffee.js';
import { getGroupMember, isGroupMember } from './telegram.js';

const labels = new Map([
  ['Join next round', 'join'],
  ['Cancel participation', 'skip'],
  ['My status', 'status'],
]);
const keyboard = { keyboard: [[...labels.keys()]], resize_keyboard: true };
const commands = new Set(['start', 'join', 'skip', 'status']);
const introduction = "Meet someone who's building something of their own. Grab coffee or hop on a call, show each other what you're working on and swap projects.";

function readCommand(text, username) {
  const button = labels.get(text);
  if (button) return button;
  const match = /^\/(\w+)(?:@(\w+))?(?:\s|$)/.exec(text ?? '');
  if (match && (!match[2] || match[2].toLowerCase() === username.toLowerCase())) {
    return match[1].toLowerCase();
  }
}

export function createBot({ db, telegram, groupId, username, miniAppUrl, now = Date.now }) {
  const controls = miniAppUrl ? {
    inline_keyboard: [[{ text: 'Open Pet Project Sitters', web_app: { url: miniAppUrl } }]],
  } : keyboard;
  return async function handleUpdate(update, signal) {
    if (db.hasProcessed(update.update_id, now())) return;

    const change = update.chat_member;
    const message = update.message;
    const command = readCommand(message?.text, username);
    const from = message?.from;
    const isPrivate = message?.chat.type === 'private' && from && !from.is_bot;
    const userId = from && String(from.id);
    let allowedToJoin = true;

    if (isPrivate && command === 'join') {
      try {
        allowedToJoin = Boolean(await getGroupMember(telegram, groupId, from.id, signal));
      } catch (error) {
        if (![400, 403].includes(error.code)) throw error;
        // A group configuration error must not block other users' withdrawals.
        allowedToJoin = null;
      }
    }

    const time = now();
    const mutating = (command === 'join' && !miniAppUrl) || command === 'skip';
    const sentAt = mutating && message.date ? message.date * 1000 : time;
    const { open } = weeks(new Date(sentAt));
    db.applyUpdate(update.update_id, time, () => {
      const botChange = update.my_chat_member;
      if (botChange?.chat.type === 'private' && botChange.new_chat_member.status === 'kicked') {
        db.removeOpenEnrollments(String(botChange.chat.id), null, botChange.date);
        return;
      }
      if (change?.chat.id === groupId && !isGroupMember(change.new_chat_member)) {
        db.removeOpenEnrollments(String(change.new_chat_member.user.id), null, change.date);
        return;
      }

      if (message?.chat.id === groupId && command === 'coffee') {
        db.enqueue(groupId, {
          text: introduction + '\n\nWe draw pairs on ' + DRAW_TIME + '.',
          reply_markup: { inline_keyboard: [[{
            text: 'Open Pet Project Sitters',
            url: 'https://t.me/' + username + '?start=coffee',
          }]] },
        }, time);
        return;
      }

      if (!isPrivate || !commands.has(command)) return;

      if (mutating && db.isDrawn(open)) {
        db.enqueue(userId, { text: 'The draw for ' + roundDate(open) + ' has closed. Check /status.' }, time);
        return;
      }
      if (allowedToJoin === null) {
        db.enqueue(userId, { text: 'Could not verify group membership. Try again later.' }, time);
        return;
      }
      if (!allowedToJoin) {
        db.removeOpenEnrollments(userId, null, message.date);
        db.enqueue(userId, { text: 'Join the Pet Project Sitters Telegram group to sign up.' }, time);
        return;
      }

      db.saveMember(from);
      const date = roundDate(open);
      let text;

      if (command === 'join' && miniAppUrl) {
        text = db.status(userId, open).enrolled
          ? 'You are already on the list for ' + date + '. Open the app to edit your meeting formats.'
          : 'Choose your meeting formats and confirm in the app to join the draw on ' + date + '.';
      } else if (command === 'join') {
        text = db.enroll(userId, open, undefined, Math.floor(sentAt / 1000))
          ? 'You are on the list for ' + date + '.'
          : 'You are already on the list for ' + date + '.';
      } else if (command === 'skip') {
        if (db.cancel(userId, open, message.date)) {
          text = 'Your enrollment for ' + date + ' was cancelled.';
        } else if (db.status(userId, open).enrolled) {
          text = 'You signed up for ' + date + ' after this request. Use /skip again to cancel.';
        } else {
          text = 'You are not enrolled for ' + date + '.';
        }
      } else {
        const status = db.status(userId, open);
        text = 'Pet Project Sitters\n' +
          (command === 'start' ? introduction + '\n\n' : '') +
          'The next draw is ' + date + '. Draws run on ' + DRAW_TIME + '.\n' +
          (status.enrolled ? 'You are on the list.' :
            miniAppUrl ? 'Open the app to choose how to meet and join.' : 'Tap “Join next round” to sign up.');
        if (command === 'status' && status.latest) {
          const match = matchMessage(status.latest, { miniAppUrl, enrolled: status.enrolled });
          db.enqueue(userId, { text, reply_markup: controls }, time);
          db.enqueue(userId, match, time);
          return;
        }
      }

      db.enqueue(userId, { text, reply_markup: controls }, time);
    });
  };
}

export async function drawWhenCaughtUp({ db, telegram, groupId, miniAppUrl, now = Date.now, signal }) {
  const time = now();
  const { due } = weeks(new Date(time));
  const members = db.dueMembers(due);
  if (!members.length) return;

  // Telegram may no longer have a leave event after a long outage.
  // Never hold a SQLite transaction across a network request.
  const departed = [];
  const profiles = [];
  for (const id of members) {
    const member = await getGroupMember(telegram, groupId, id, signal);
    if (!member) departed.push(id);
    else if (String(member.user?.id) === id) profiles.push(member.user);
  }
  signal?.throwIfAborted();
  db.transaction(() => {
    for (const id of departed) db.removeOpenEnrollments(id, due);
    for (const profile of profiles) db.saveMember(profile);
  });
  db.drawDueRounds(due, time, { miniAppUrl });
}

export async function pollTelegram({ telegram, handleUpdate, onCaughtUp, signal, log = console }) {
  let caughtUp = false;
  let offset;
  let delay = 1000;
  while (!signal.aborted) {
    try {
      const updates = await telegram.call('getUpdates', {
        offset,
        timeout: caughtUp ? 25 : 0,
        allowed_updates: ['message', 'chat_member', 'my_chat_member'],
      }, { signal, timeout: 35000 });
      // The completed request confirmed the previous batch. Clear the offset while idle
      // so Telegram can start a new update sequence after a week without updates.
      offset = undefined;
      for (const update of updates) {
        signal.throwIfAborted();
        await handleUpdate(update, signal);
        offset = update.update_id + 1;
      }
      // Drain the backlog before closing any round, including on restart.
      caughtUp = updates.length === 0;
      if (caughtUp && !signal.aborted) await onCaughtUp?.();
      delay = 1000;
    } catch (error) {
      caughtUp = false;
      if (signal.aborted) return;
      if ([401, 409].includes(error.code)) throw error;
      log.warn('Telegram polling will retry:', error.message);
      await sleep(Math.max(delay, (error.retryAfter ?? 0) * 1000), undefined, { signal });
      delay = Math.min(delay * 2, 30000);
    }
  }
}

// Keep a single copy of the artwork in memory. The outbox holds the short
// caption and a self-contained text version for older clients and retries.
const exchange = new Blob([readFileSync(new URL('./data/exchange.gif', import.meta.url))], { type: 'image/gif' });

async function sendNotice(telegram, { caption, stray, ...payload }, signal, time) {
  // A retry or a /status reply can refer to an earlier draw.
  if (stray && stray.round === weeks(new Date(time)).due) {
    if (stray.enrolled) {
      payload.text += ' You can try The Stray, our shared project, in the app.';
    } else {
      payload.text += ' Take a turn on The Stray, our shared project, or choose formats to try again next round.';
      payload.reply_markup = { inline_keyboard: [[{ text: 'The Stray & next round', web_app: { url: stray.miniAppUrl } }]] };
    }
  }
  if (caption && caption.length <= 1024) {
    const form = new FormData();
    form.set('chat_id', String(payload.chat_id));
    form.set('animation', exchange, 'exchange.gif');
    form.set('caption', caption);
    form.set('caption_entities', JSON.stringify(payload.entities));
    form.set('reply_markup', JSON.stringify(payload.reply_markup));
    try {
      await telegram.call('sendAnimation', form, { signal, timeout: 30000 });
      return;
    } catch (error) {
      // Only a definitive rejection can safely fall through to a text introduction.
      // Unknown outcomes, rate limits and outages stay on the normal retry path.
      if (error.code !== 400 && error.code !== 413) throw error;
      signal?.throwIfAborted();
    }
  }
  try {
    await telegram.call('sendMessage', payload, { signal });
  } catch (error) {
    const link = payload.reply_markup?.inline_keyboard?.[0]?.[0]?.url;
    if (error.code !== 400 || !link?.startsWith('tg://user?id=')) throw error;
    // Privacy settings can prevent a direct profile button. Keep the introduction.
    await telegram.call('sendMessage', {
      chat_id: payload.chat_id,
      text: payload.text + '\nFind your match in the group member list.',
    }, { signal });
  }
}

export async function deliverPending({ db, telegram, now = Date.now, signal, log = console }) {
  for (let count = 0; count < 20; count++) {
    signal?.throwIfAborted();
    const item = db.nextMessage(now());
    if (!item) return 0;

    try {
      await sendNotice(telegram, item.payload, signal, now());
    } catch (error) {
      if (signal?.aborted || error.code === 401) throw error;
      if ([400, 403, 404].includes(error.code)) {
        db.clearMessage(item.id);
        log.warn('Telegram rejected a notification (code ' + error.code + ').');
        continue;
      }

      const retryAfter = (error.retryAfter ?? 0) * 1000;
      const backoff = Math.min(1000 * 2 ** item.attempts, 60 * 60 * 1000);
      db.retryMessage(item.id, now() + Math.max(retryAfter, backoff));
      if (error.code === 429) return Math.max(retryAfter, 1000);
      continue;
    }

    db.clearMessage(item.id);
  }
  return 0;
}

export async function runDelivery({ db, telegram, now = Date.now, signal }) {
  let nextPrune = 0;
  let nextDelivery = 0;
  while (!signal.aborted) {
    const time = now();
    if (time >= nextPrune) {
      db.pruneUpdates(time);
      nextPrune = time + 60 * 60 * 1000;
    }

    if (time >= nextDelivery) {
      const pause = await deliverPending({ db, telegram, now, signal });
      if (pause) nextDelivery = now() + pause;
    }
    await sleep(2000, undefined, { signal });
  }
}
