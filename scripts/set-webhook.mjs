// Registers the Telegram webhook. Reads secrets from environment variables only; never prints them.
// Usage: TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... node scripts/set-webhook.mjs https://your-domain
/* global process, fetch, console */
const [base] = process.argv.slice(2);
const token = process.env.TELEGRAM_BOT_TOKEN, secret = process.env.TELEGRAM_WEBHOOK_SECRET;
if (!base || !token || !secret) { console.error('Нужны: адрес сайта аргументом и переменные TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET'); process.exit(1); }
if (!/^https:\/\//.test(base)) { console.error('Адрес должен начинаться с https://'); process.exit(1); }
if (!/^[A-Za-z0-9_-]{16,256}$/.test(secret)) { console.error('TELEGRAM_WEBHOOK_SECRET: 16–256 символов, только A-Z a-z 0-9 _ -'); process.exit(1); }
const api = (m, body) => fetch(`https://api.telegram.org/bot${token}/${m}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
const me = await api('getMe', {});
if (!me.ok) { console.error('Токен не принят Telegram:', me.description); process.exit(1); }
const r = await api('setWebhook', { url: `${base.replace(/\/$/, '')}/telegram/webhook`, secret_token: secret, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
console.log(r.ok ? `✅ Webhook установлен для бота @${me.result.username}` : `❌ Ошибка: ${r.description}`);
const info = await api('getWebhookInfo', {});
console.log('Состояние:', { url: info.result?.url, pending: info.result?.pending_update_count, last_error: info.result?.last_error_message ?? 'нет' });
