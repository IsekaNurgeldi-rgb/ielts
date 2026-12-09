// Cloudflare Worker entry: HTTP (site + API + Telegram webhook) and cron (outbox, sweeps).
import { createApp } from './app';
import type { Ctx, Env } from './ctx';
import { HttpTelegramApi, FakeTelegramApi } from './telegram/api';
import { providerFromEnv } from './domain/ai';
import { processOutbox } from './domain/outbox';
import { sweepAttempts } from './domain/exams';
import { run } from './lib/db';
import { log } from './lib/log';

export function makeCtx(env: Env): Ctx {
  return {
    db: env.DB, env, now: () => Date.now(),
    tg: env.TELEGRAM_BOT_TOKEN ? new HttpTelegramApi(env.TELEGRAM_BOT_TOKEN) : new FakeTelegramApi(),
    ai: providerFromEnv(env),
  };
}
const app = createApp((env) => makeCtx(env));

export async function scheduledTick(ctx: Ctx) {
  const steps: [string, () => Promise<unknown>][] = [
    ['outbox', () => processOutbox(ctx, 25)],
    ['attempts', () => sweepAttempts(ctx)],
    ['cleanup', async () => {
      const now = ctx.now();
      await run(ctx.db, 'DELETE FROM tg_ops WHERE expires_at<?', now - 86_400_000);
      await run(ctx.db, 'DELETE FROM tg_updates WHERE received_at<?', now - 7 * 86_400_000);
      await run(ctx.db, 'DELETE FROM rate_limits WHERE window_start<?', now - 2 * 86_400_000);
      // expire unpaid applications after 14 days (state machine: AWAITING_PAYMENT → EXPIRED)
      await run(ctx.db, `UPDATE applications SET status='EXPIRED', version=version+1, updated_at=? WHERE status='AWAITING_PAYMENT' AND updated_at<?`, now, now - 14 * 86_400_000);
    }],
  ];
  for (const [name, fn] of steps) {
    try { await fn(); } catch (e) { log('error', 'cron.step_failed', { step: name, error: String(e) }); }
  }
}

export default {
  fetch: app.fetch,
  async scheduled(_e: ScheduledController, env: Env, ec: ExecutionContext) { ec.waitUntil(scheduledTick(makeCtx(env))); },
};
