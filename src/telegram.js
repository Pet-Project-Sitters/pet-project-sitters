export class TelegramError extends Error {
  constructor(method, code, retryAfter = 0, description = '') {
    super('Telegram ' + method + ' failed' + (code ? ' (code ' + code + ')' : ''));
    this.code = code;
    this.retryAfter = retryAfter;
    this.memberMissing = code === 400 &&
      /\b(?:(?:user|member)[_ ]not[_ ]found|(?:participant|user)_id_invalid)\b/i.test(description);
  }
}

export function createTelegram(token) {
  return {
    async call(method, params, { signal, timeout = 10000 } = {}) {
      const deadline = AbortSignal.timeout(timeout);
      let response, body;
      try {
        const multipart = params instanceof FormData;
        response = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
          method: 'POST',
          headers: multipart ? undefined : { 'content-type': 'application/json' },
          body: multipart ? params : JSON.stringify(params),
          signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
        });
        body = await response.json();
      } catch {
        signal?.throwIfAborted();
        throw new TelegramError(method, response?.status);
      }
      if (!response.ok || !body?.ok) {
        throw new TelegramError(method, body?.error_code ?? response.status, body?.parameters?.retry_after, body?.description);
      }
      return body.result;
    },
  };
}

export function isGroupMember(member) {
  return ['creator', 'administrator', 'member'].includes(member.status) ||
    (member.status === 'restricted' && member.is_member === true);
}

export async function getGroupMember(telegram, groupId, userId, signal) {
  try {
    const member = await telegram.call('getChatMember', { chat_id: groupId, user_id: Number(userId) }, { signal });
    return isGroupMember(member) ? member : null;
  } catch (error) {
    if (error.memberMissing) return null;
    throw error;
  }
}
