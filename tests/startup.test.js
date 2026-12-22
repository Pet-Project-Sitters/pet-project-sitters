import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { CoffeeDatabase } from '../src/database.js';

test('service restart on the same volume replays Telegram updates without a second draw', async t => {
  const volume = mkdtempSync(join(tmpdir(), 'sitters-volume-'));
  t.after(() => rmSync(volume, { recursive: true, force: true }));
  const run = () => promisify(execFile)(process.execPath, [
    '--import', './tests/fixtures/telegram.mjs', 'src/index.js',
  ], {
    cwd: new URL('../', import.meta.url),
    env: {
      PORT: '0',
      RAILWAY_ENVIRONMENT_ID: 'test',
      RAILWAY_VOLUME_MOUNT_PATH: volume,
      RAILWAY_PUBLIC_DOMAIN: 'pilot.example.com',
      TELEGRAM_BOT_TOKEN: '123:fake-token',
      TELEGRAM_GROUP_ID: '-10012345',
    },
    timeout: 10000,
    killSignal: 'SIGKILL',
  });
  const result = () => {
    const db = new CoffeeDatabase(join(volume, 'coffee.sqlite'));
    try {
      return {
        latest: db.status('11', '2020-01-06').latest,
        pending: Boolean(db.nextMessage(Date.now())),
      };
    } finally {
      db.close();
    }
  };

  await run();
  const first = result();
  assert.equal(first.latest.round, '2020-01-06');
  assert.equal(first.latest.partner_id, '22');
  assert.equal(first.pending, true);
  const { stdout } = await run();
  assert.equal(stdout.match(/Delivered to/g)?.length, 4);
  assert.deepEqual(result(), { latest: first.latest, pending: false });
});
