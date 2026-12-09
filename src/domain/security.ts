import type { Ctx } from '../ctx';
import { one, run, stmt } from '../lib/db';
import { shortId } from '../lib/crypto';
import { log } from '../lib/log';
import { notifyAdminsStmts } from './outbox';

export type SecType = 'SECOND_ACTIVATION_ATTEMPT' | 'REVOKED_SESSION_USE' | 'TOKEN_REUSE' | 'FREQUENT_RECOVERY'
  | 'UNAUTHORIZED_ACCESS' | 'PARALLEL_ANOMALY' | 'EXPIRED_TOKEN_USE' | 'UNAUTHORIZED_TELEGRAM' | 'SESSION_REPLACED';

const EXPLAIN: Record<SecType, string> = {
  SECOND_ACTIVATION_ATTEMPT: 'Повторная попытка использовать уже использованную ссылку активации',
  REVOKED_SESSION_USE: 'Запрос с отозванной сессией (возможен вход с другого браузера или старая вкладка)',
  TOKEN_REUSE: 'Использован устаревший токен сессии после ротации',
  FREQUENT_RECOVERY: 'Слишком частые запросы восстановления доступа',
  UNAUTHORIZED_ACCESS: 'Попытка открыть чужие или неоплаченные данные',
  PARALLEL_ANOMALY: 'Необычно много параллельных запросов одной сессии',
  EXPIRED_TOKEN_USE: 'Попытка использовать просроченную ссылку',
  UNAUTHORIZED_TELEGRAM: 'Неразрешённый Telegram-пользователь обратился к админ-боту',
  SESSION_REPLACED: 'Активирована новая сессия, предыдущая отозвана',
};
const SEVERITY: Record<SecType, 'INFO' | 'WARN' | 'CRITICAL'> = {
  SECOND_ACTIVATION_ATTEMPT: 'WARN', REVOKED_SESSION_USE: 'WARN', TOKEN_REUSE: 'WARN', FREQUENT_RECOVERY: 'WARN',
  UNAUTHORIZED_ACCESS: 'WARN', PARALLEL_ANOMALY: 'WARN', EXPIRED_TOKEN_USE: 'INFO', UNAUTHORIZED_TELEGRAM: 'WARN', SESSION_REPLACED: 'INFO',
};

/** Records an observable security event. It describes access behaviour only; it never claims who the person is. */
export async function securityEvent(ctx: Ctx, type: SecType, userId: string | null, detail: Record<string, unknown> = {}) {
  const now = ctx.now();
  const sev = SEVERITY[type];
  const stmts = [stmt(ctx.db, 'INSERT INTO security_events (id,user_id,type,detail,severity,created_at) VALUES (?,?,?,?,?,?)',
    shortId('SE'), userId, type, JSON.stringify({ reason: EXPLAIN[type], ...detail }), sev, now)];
  if (sev !== 'INFO') {
    const hour = Math.floor(now / 3600_000); // at most one alert per type/user/hour
    stmts.push(...await notifyAdminsStmts(ctx, `sec:${type}:${userId}:${hour}`, {
      text: `🛡 Безопасность: ${EXPLAIN[type]}\nКлиент: ${userId ?? '—'}\nЭто сигнал для проверки, а не доказательство передачи аккаунта.`,
      buttons: userId ? [[{ text: 'Открыть клиента', op: `client|${userId}` }]] : undefined,
    }));
  }
  try { await ctx.db.batch(stmts); } catch (e) { log('error', 'security.event_write_failed', { type, error: String(e) }); }
}

/** Fixed-window rate limit stored in D1. Returns true if allowed. */
export async function rateLimit(ctx: Ctx, key: string, max: number, windowMs: number): Promise<boolean> {
  const now = ctx.now();
  const ws = Math.floor(now / windowMs) * windowMs;
  await run(ctx.db, `INSERT INTO rate_limits (key,window_start,count) VALUES (?,?,1)
    ON CONFLICT(key) DO UPDATE SET count = CASE WHEN window_start=excluded.window_start THEN count+1 ELSE 1 END, window_start=excluded.window_start`, key, ws);
  const r = await one<{ count: number }>(ctx.db, 'SELECT count FROM rate_limits WHERE key=?', key);
  return (r?.count ?? 0) <= max;
}
