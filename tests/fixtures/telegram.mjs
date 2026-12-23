// Loaded only by the process restart test. No request leaves this process.
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';

let batch = 0;
globalThis.fetch = async (url, { body, signal }) => {
  const { pathname, origin } = new URL(url);
  assert.equal(origin, 'https://api.telegram.org');
  const method = pathname.split('/').at(-1);
  if (method === 'sendAnimation') {
    assert.ok(body instanceof FormData);
    assert.ok(body.get('animation') instanceof Blob);
    console.log('Delivered to', body.get('chat_id'));
    return Response.json({ ok: true, result: true });
  }
  const params = JSON.parse(body);
  const ok = result => Response.json({ ok: true, result });
  switch (method) {
    case 'getMe':
      return ok({ id: 123, username: 'TestBot' });
    case 'getChatMember':
      return ok({ status: params.user_id === 123 ? 'administrator' : 'member' });
    case 'setChatMenuButton':
      assert.equal(params.menu_button.text, 'Open Sitters');
      assert.equal(params.menu_button.web_app.url, 'https://pilot.example.com/');
      return ok(true);
    case 'sendMessage':
      console.log('Delivered to', params.chat_id);
      return ok(true);
    case 'getUpdates':
      if (batch++ === 0) {
        return ok([11, 33].map(id => ({
          update_id: id,
          message: {
            date: Date.parse('2020-01-06T09:59:59Z') / 1000,
            chat: { id, type: 'private' }, from: { id, first_name: 'Member ' + id }, text: id === 33 ? '/skip' : '/join',
          },
        })));
      }
      if (!params.timeout) return ok([]);
      // The service has drained the backlog and entered normal long polling.
      await setImmediate();
      process.kill(process.pid, 'SIGTERM');
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    default:
      assert.fail('Unexpected Telegram method ' + method);
  }
};
