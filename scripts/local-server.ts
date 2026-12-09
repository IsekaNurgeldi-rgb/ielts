// Local development server (Node). Uses a local SQLite file through the D1-compatible adapter.
// Telegram: real API if TELEGRAM_BOT_TOKEN is set in the environment, otherwise a console fake.
import { serve } from '@hono/node-server';
import { createApp } from '../src/app';
import { createNodeD1, NodeD1 } from '../src/db/node-d1';
import { HttpTelegramApi, FakeTelegramApi } from '../src/telegram/api';
import { providerFromEnv } from '../src/domain/ai';
import { scheduledTick } from '../src/index';
import type { Ctx, Env } from '../src/ctx';
import { existsSync } from 'node:fs';

const file = process.env.LOCAL_DB ?? '.local.sqlite';
const fresh = !existsSync(file) || file === ':memory:';
const D1 = fresh ? createNodeD1(file) : (new NodeD1(file) as unknown as D1Database);
const env: Env = {
  DB: D1 as D1Database, APP_ENV: 'development', PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL ?? 'http://localhost:8787',
  TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET: process.env.TELEGRAM_WEBHOOK_SECRET ?? 'local-secret',
  TELEGRAM_ADMIN_IDS: process.env.TELEGRAM_ADMIN_IDS ?? '111', ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
};
const fake = new FakeTelegramApi();
const tg = env.TELEGRAM_BOT_TOKEN ? new HttpTelegramApi(env.TELEGRAM_BOT_TOKEN) : {
  sendMessage: async (c: string, t: string, kb?: never) => { console.log(`[tg → ${c}] ${t}`); return fake.sendMessage(c, t, kb); },
  editMessage: async (c: string, m: number, t: string, kb?: never) => { console.log(`[tg edit → ${c}] ${t}`); return fake.editMessage(c, m, t, kb); },
  answerCallback: async (id: string, t?: string) => fake.answerCallback(id, t),
};
const ctx: Ctx = { db: env.DB, env, now: () => Date.now(), tg, ai: providerFromEnv(env) };
const app = createApp(() => ctx);
setInterval(() => scheduledTick(ctx), 60_000);
const port = Number(process.env.PORT ?? 8787);
serve({ fetch: (req) => app.fetch(req, env), port });
console.log(`BANDROOM local: http://localhost:${port}  (db: ${file}${fresh ? ', created' : ''})`);
export { ctx };
