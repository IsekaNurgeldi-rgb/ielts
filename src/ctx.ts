import type { Db } from './lib/db';
import type { TelegramApi } from './telegram/api';
import type { AiProvider } from './domain/ai';

export interface Env {
  DB: D1Database;
  APP_ENV?: string;                 // development | staging | production
  PUBLIC_BASE_URL?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  TELEGRAM_ADMIN_IDS?: string;      // comma-separated numeric Telegram user ids (root of trust)
  ANTHROPIC_API_KEY?: string;
  AI_MODEL?: string;
}
export interface Ctx {
  db: Db;
  env: Env;
  now: () => number;
  tg: TelegramApi;
  ai: AiProvider;
}
export const DAY = 86_400_000;
