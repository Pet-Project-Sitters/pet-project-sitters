export class TelegramError extends Error {
  constructor(method, code, retryAfter = 0) {
    super('Telegram ' + method + ' failed' + (code ? ' (code ' + code + ')' : ''));
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export function createTelegram(token) {
  return {
    async call(method, params, { signal, timeout = 10000 } = {}) {
      const deadline = AbortSignal.timeout(timeout);
      let response, body;
      try {
        response = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(params),
          signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
        });
        body = await response.json();
      } catch {
        signal?.throwIfAborted();
        throw new TelegramError(method, response?.status);
      }
      if (!response.ok || !body?.ok) {
        throw new TelegramError(method, body?.error_code ?? response.status, body?.parameters?.retry_after);
      }
      return body.result;
    },
  };
}

export function isGroupMember(member) {
  return ['creator', 'administrator', 'member'].includes(member.status) ||
    (member.status === 'restricted' && member.is_member === true);
}
