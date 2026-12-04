import { draw, stmt, weeks } from './coffee.js';
import page from './index.html';
import css from './style.css';
import client from './client.js.txt';

const DAY = 86400;
const seconds = () => Math.floor(Date.now() / 1000);
const bytes = value => new TextEncoder().encode(value);
const hex = data => Array.from(new Uint8Array(data), byte => byte.toString(16).padStart(2, '0')).join('');
const hash = async value => hex(await crypto.subtle.digest('SHA-256', bytes(value)));
const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(24)));

const json = (body, status = 200, headers = {}) => Response.json(body, {
  status, headers: { 'cache-control': 'no-store', ...headers },
});

async function validSecret(expected, supplied) {
  if (!expected || !supplied) return false;
  const [a, b] = await Promise.all([hash(expected), hash(supplied)]);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

async function telegram(env, method, params) {
  const request = env.TELEGRAM_FETCH ?? fetch;
  const response = await request(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(8000),
  });
  const result = await response.json();
  if (response.ok && result.ok) return result.result;
  const error = new Error(`Telegram ${method} failed`);
  error.code = result.error_code;
  error.retryAfter = result.parameters?.retry_after;
  throw error;
}

const message = (env, chat_id, text, buttons) => telegram(env, 'sendMessage', {
  chat_id, text, link_preview_options: { is_disabled: true },
  ...(buttons && { reply_markup: { inline_keyboard: buttons } }),
});

const groupStatus = (env, user_id) => telegram(env, 'getChatMember', {
  chat_id: env.TELEGRAM_GROUP_ID,
  user_id,
});

async function isMember(env, id) {
  const member = await groupStatus(env, id);
  return ['creator', 'administrator', 'member'].includes(member.status) ||
    (member.status === 'restricted' && member.is_member);
}

const botLink = (env, query = '') => `https://t.me/${env.TELEGRAM_BOT_USERNAME}${query}`;

async function saveMember(db, user) {
  await stmt(db, `INSERT INTO members (id, name, username) VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, username = excluded.username`,
  String(user.id), [user.first_name, user.last_name].filter(Boolean).join(' '), user.username ?? null).run();
}

async function changeEnrollment(db, id, joining) {
  const { open } = weeks();
  if (joining) {
    await stmt(db, `INSERT INTO enrollment (round, member_id)
      SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM rounds WHERE id = ?)
      ON CONFLICT DO NOTHING`, open, id, open).run();
  } else {
    await stmt(db, `DELETE FROM enrollment WHERE round = ? AND member_id = ?
      AND NOT EXISTS (SELECT 1 FROM rounds WHERE id = ?)`, open, id, open).run();
  }
}

async function account(db, id) {
  const { open } = weeks();
  const [member, enrollment, history] = await db.batch([
    stmt(db, 'SELECT name FROM members WHERE id = ?', id),
    stmt(db, 'SELECT 1 FROM enrollment WHERE round = ? AND member_id = ?', open, id),
    stmt(db, `SELECT results.round, partner.id AS partner_id, partner.name, partner.username
      FROM results LEFT JOIN members AS partner ON partner.id = results.partner_id
      WHERE results.member_id = ? ORDER BY results.round DESC LIMIT 20`, id),
  ]);
  return { name: member.results[0].name, enrolled: !!enrollment.results.length, round: open, history: history.results };
}

function partnerLink(partner) {
  return /^[a-zA-Z0-9_]+$/.test(partner.username ?? '')
    ? `https://t.me/${partner.username}`
    : `tg://user?id=${partner.partner_id}`;
}

async function deliver(env) {
  const db = env.DB;
  const now = seconds();
  const { results } = await stmt(db, `SELECT r.round, r.member_id, r.partner_id, r.attempts, partner.name, partner.username
    FROM results AS r LEFT JOIN members AS partner ON partner.id = r.partner_id
    WHERE r.delivered_at IS NULL AND r.retry_at <= ? AND r.attempts < 9
    ORDER BY r.round, r.retry_at LIMIT 12`, now).all();
  for (const result of results) {
    const { round, member_id, partner_id, name, attempts } = result;
    const claim = await stmt(db, `UPDATE results SET retry_at = ? WHERE round = ?
      AND member_id = ? AND delivered_at IS NULL AND retry_at <= ?`, now + 180, round, member_id, now).run();
    if (!claim.meta.changes) continue;
    try {
      if (partner_id) {
        await message(env, member_id,
          `☕ Random Coffee · ${round}\nТвоя пара — ${name}. Напиши в Telegram и договорись о времени встречи.`,
          [[{ text: 'Написать', url: partnerLink(result) }]]);
      } else {
        await message(env, member_id, `☕ Random Coffee · ${round}\nВ этом раунде тебе не досталась пара. На следующий раунд можно записаться через /join.`);
      }
    } catch (error) {
      const retryAt = seconds() + Math.max(error.retryAfter ?? 0, Math.min(60 * 2 ** attempts, DAY));
      await stmt(db, 'UPDATE results SET attempts = ?, retry_at = ? WHERE round = ? AND member_id = ?',
        error.code === 403 ? 9 : attempts + 1, retryAt, round, member_id).run();
      continue;
    }
    await stmt(db, 'UPDATE results SET delivered_at = ? WHERE round = ? AND member_id = ?',
      seconds(), round, member_id).run();
  }
}

async function runDue(env, now) {
  const { due } = weeks(now);
  const { results } = await stmt(env.DB, `SELECT DISTINCT enrollment.round FROM enrollment
    LEFT JOIN rounds ON rounds.id = enrollment.round
    WHERE enrollment.round <= ? AND rounds.id IS NULL
    ORDER BY enrollment.round LIMIT 3`, due).all();
  for (const { round } of results) await draw(env.DB, round);
  await deliver(env);
}

async function issueLogin(env, id) {
  const code = randomToken();
  const expires = seconds() + 600;
  await env.DB.batch([
    stmt(env.DB, `DELETE FROM login_tokens WHERE
      (session_hash IS NULL AND expires_at <= ?) OR session_expires_at <= ?`, seconds(), seconds()),
    stmt(env.DB, 'INSERT INTO login_tokens (code_hash, member_id, expires_at) VALUES (?, ?, ?)',
      await hash(code), id, expires),
  ]);
  return new URL('/#login=' + code, env.PUBLIC_URL).href;
}

async function handleUpdate(env, update, ctx) {
  const change = update.chat_member;
  const departed = change?.new_chat_member;
  if (change && String(change.chat.id) === env.TELEGRAM_GROUP_ID &&
    (['left', 'kicked'].includes(departed.status) || (departed.status === 'restricted' && !departed.is_member))) {
    await stmt(env.DB, `DELETE FROM enrollment WHERE member_id = ?
      AND NOT EXISTS (SELECT 1 FROM rounds WHERE rounds.id = enrollment.round)`, String(departed.user.id)).run();
    return;
  }

  const msg = update.message;
  const command = /^\/(\w+)(?:@(\w+))?(?:\s|$)/.exec(msg?.text ?? '');
  if (!command || !msg.from || (command[2] && command[2].toLowerCase() !== env.TELEGRAM_BOT_USERNAME.toLowerCase())) return;
  const action = command[1].toLowerCase();
  const chat = String(msg.chat.id);
  if (msg.chat.type !== 'private') {
    if (chat === env.TELEGRAM_GROUP_ID && action === 'coffee') {
      await message(env, chat, '☕ Хочешь познакомиться с кем-то из группы? Запишись на ближайший раунд Random Coffee.',
        [[{ text: 'Открыть Random Coffee', url: botLink(env, '?start=coffee') }]]);
    }
    return;
  }
  if (!['start', 'join', 'skip', 'site', 'draw'].includes(action)) return;
  const id = String(msg.from.id);
  if (action === 'draw') {
    if (!['creator', 'administrator'].includes((await groupStatus(env, id)).status)) return;
    await runDue(env);
    await message(env, chat, 'Готовые раунды проверены, уведомления отправлены или поставлены на повторную отправку.');
    return;
  }
  if (action === 'join' && !await isMember(env, id)) {
    await message(env, chat, 'Записаться могут участники Telegram-группы Random Coffee.');
    return;
  }
  await saveMember(env.DB, msg.from);
  if (action === 'site') {
    const url = await issueLogin(env, id);
    await message(env, chat, 'Ссылка для входа действует 10 минут.', [[{ text: 'Открыть кабинет', url }]]);
    return;
  }
  if (action === 'join' || action === 'skip') await changeEnrollment(env.DB, id, action === 'join');
  const state = await account(env.DB, id);
  await message(env, chat, [
    '☕ Random Coffee',
    `Ближайший раунд — ${state.round}, в 10:00 по Лиссабону.`,
    state.enrolled ? 'Ты в списке. /skip — отменить запись.' : '/join — записаться на ближайший раунд.',
    '/site — открыть кабинет и историю встреч.',
  ].join('\n'));
  ctx?.waitUntil(deliver(env).catch(() => console.error('Notification retry failed')));
}

async function website(request, env, path) {
  if (path === '/api/login' && request.method === 'POST') {
    const body = await request.json().catch(() => null);
    if (!/^[a-f0-9]{48}$/.test(body?.code ?? '')) return json({ error: 'Ссылка недействительна.' }, 400);
    const token = randomToken();
    const active = await stmt(env.DB, `UPDATE login_tokens SET session_hash = ?, session_expires_at = ?
      WHERE code_hash = ? AND expires_at > ? AND session_hash IS NULL RETURNING member_id`,
    await hash(token), seconds() + 30 * DAY, await hash(body.code), seconds()).first();
    if (!active) return json({ error: 'Ссылка истекла или уже использована. Запроси новую через /site.' }, 401);
    const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
    return json(await account(env.DB, active.member_id), 200, {
      'set-cookie': `coffee_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${30 * DAY}${secure}`,
    });
  }

  const token = /(?:^|;\s*)coffee_session=([a-f0-9]{48})(?:;|$)/.exec(request.headers.get('cookie') ?? '')?.[1];
  const session = token && await stmt(env.DB, 'SELECT member_id FROM login_tokens WHERE session_hash = ? AND session_expires_at > ?',
    await hash(token), seconds()).first();
  if (!session) return json({ error: 'Открой кабинет через /site в Telegram.' }, 401);

  const id = session.member_id;
  if (request.method === 'GET') return json(await account(env.DB, id));
  const body = await request.json().catch(() => null);
  if (typeof body?.enrolled !== 'boolean') return json({ error: 'Выбери участие или пропуск.' }, 400);
  if (body.enrolled && !await isMember(env, id)) return json({ error: 'Записаться могут участники Telegram-группы.' }, 403);
  await changeEnrollment(env.DB, id, body.enrolled);
  return json(await account(env.DB, id));
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (request.method === 'GET') {
        if (path === '/style.css') return new Response(css, { headers: { 'content-type': 'text/css; charset=utf-8' } });
        if (path === '/client.js') return new Response(client, { headers: { 'content-type': 'text/javascript; charset=utf-8' } });
        if (path === '/') {
          const username = /^[\w]+$/.test(env.TELEGRAM_BOT_USERNAME ?? '') ? env.TELEGRAM_BOT_USERNAME : '';
          return new Response(page.replace('__BOT_LINK__', username ? botLink(env, '?start=coffee') : '#setup'), {
            headers: {
              'content-type': 'text/html; charset=utf-8',
              'content-security-policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'",
              'referrer-policy': 'no-referrer',
            },
          });
        }
      }
      if (path === '/telegram' && request.method === 'POST') {
        if (!await validSecret(env.TELEGRAM_WEBHOOK_SECRET, request.headers.get('x-telegram-bot-api-secret-token'))) {
          return json({ error: 'Forbidden' }, 403);
        }
        await handleUpdate(env, await request.json(), ctx);
        return json({ ok: true });
      }
      if (path === '/jobs/draw' && request.method === 'POST') {
        if (!await validSecret(env.CRON_SECRET, request.headers.get('authorization')?.replace(/^Bearer /, ''))) {
          return json({ error: 'Forbidden' }, 403);
        }
        await runDue(env);
        return json({ ok: true });
      }
      if ((path === '/api/account' && ['GET', 'POST'].includes(request.method)) ||
          (path === '/api/login' && request.method === 'POST')) {
        if (request.method === 'POST' && request.headers.get('origin') !== url.origin) {
          return json({ error: 'Запрос отклонён.' }, 403);
        }
        return await website(request, env, path);
      }
      return json({ error: 'Страница не найдена.' }, 404);
    } catch {
      console.error(`Request failed: ${request.method} ${path}`);
      return json({ error: 'Сервис временно недоступен. Попробуй ещё раз.' }, 503);
    }
  },
  scheduled(controller, env, ctx) {
    ctx.waitUntil(runDue(env, new Date(controller.scheduledTime)));
  },
};
