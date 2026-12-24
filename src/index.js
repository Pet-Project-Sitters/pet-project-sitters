import { createBot, drawWhenCaughtUp, pollTelegram, runDelivery } from './bot.js';
import { readConfig } from './config.js';
import { CoffeeDatabase } from './database.js';
import { once } from 'node:events';
import { createMiniApp } from './mini-app.js';
import { createTelegram } from './telegram.js';

const controller = new AbortController();
const { signal } = controller;

for (const name of ['SIGINT', 'SIGTERM']) {
  process.once(name, () => controller.abort());
}

async function start() {
  const { token, groupId, databasePath, miniAppUrl, repoUrl } = readConfig(process.env);
  const telegram = createTelegram(token);
  const me = await telegram.call('getMe', {}, { signal });
  const self = await telegram.call('getChatMember', { chat_id: groupId, user_id: me.id }, { signal });
  if (!['administrator', 'creator'].includes(self.status)) {
    throw new Error('Add the bot as an administrator in the configured Telegram group.');
  }
  if (miniAppUrl) {
    await telegram.call('setChatMenuButton', {
      menu_button: { type: 'web_app', text: 'Open Sitters', web_app: { url: miniAppUrl } },
    }, { signal });
  }
  signal.throwIfAborted();

  const db = new CoffeeDatabase(databasePath);
  let ready = false;
  const server = createMiniApp({ db, telegram, token, groupId, signal, repoUrl, isReady: () => ready });
  const workers = [];
  try {
    const listening = once(server, 'listening', { signal });
    server.listen(Number(process.env.PORT || 3000), '0.0.0.0');
    await listening;
    const handleUpdate = createBot({ db, telegram, groupId, username: me.username, miniAppUrl });
    workers.push(
      pollTelegram({
        telegram, handleUpdate, signal,
        onCaughtUp: () => {
          ready = true;
          return drawWhenCaughtUp({ db, telegram, groupId, miniAppUrl, signal });
        },
      }),
      runDelivery({ db, telegram, signal }),
    );
    console.log('Pet Project Sitters is serving the Mini App and polling Telegram.');
    await Promise.race(workers);
  } finally {
    controller.abort();
    await Promise.allSettled([...workers, new Promise(resolve => server.close(resolve))]);
    db.close();
  }
}

try {
  await start();
} catch (error) {
  if (error.name !== 'AbortError') {
    console.error(error.message);
    process.exitCode = 1;
  }
}
