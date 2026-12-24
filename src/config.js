import { join } from 'node:path';

export function readConfig(env) {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  if (!/^\d+:[A-Za-z0-9_-]+$/.test(token ?? '')) {
    throw new Error('Set TELEGRAM_BOT_TOKEN to the bot token from BotFather.');
  }

  const rawGroup = env.TELEGRAM_GROUP_ID?.trim();
  const groupId = Number(rawGroup);
  if (!/^-[1-9]\d*$/.test(rawGroup ?? '') || !Number.isSafeInteger(groupId)) {
    throw new Error('Set TELEGRAM_GROUP_ID to the numeric group ID (including the minus sign).');
  }

  const volume = env.RAILWAY_VOLUME_MOUNT_PATH;
  if (env.RAILWAY_ENVIRONMENT_ID && !volume) {
    throw new Error('Attach a persistent Railway volume before starting the bot.');
  }

  const url = env.MINI_APP_URL || (env.RAILWAY_PUBLIC_DOMAIN && 'https://' + env.RAILWAY_PUBLIC_DOMAIN);
  const miniAppUrl = url ? new URL(url) : null;
  if (miniAppUrl && (miniAppUrl.protocol !== 'https:' || miniAppUrl.username || miniAppUrl.password)) {
    throw new Error('MINI_APP_URL must be an HTTPS URL.');
  }
  if (env.RAILWAY_ENVIRONMENT_ID && !miniAppUrl) {
    throw new Error('Configure a public Railway HTTPS domain for the Telegram Mini App.');
  }

  const repoUrl = env.STRAY_REPO_URL?.trim() || 'https://github.com/Pet-Project-Sitters/the-stray';
  if (repoUrl && !/^https:\/\/github\.com\/[a-zA-Z0-9-]+\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(repoUrl)) {
    throw new Error('STRAY_REPO_URL must point to a GitHub repository.');
  }

  return {
    token,
    repoUrl,
    miniAppUrl: miniAppUrl?.href,
    groupId,
    databasePath: volume ? join(volume, 'coffee.sqlite') : env.SQLITE_PATH || '.data/coffee.sqlite',
  };
}
