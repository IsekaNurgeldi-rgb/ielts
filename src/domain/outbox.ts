import type { Ctx } from '../ctx';
import { all, run, stmt, type Db } from '../lib/db';
import { shortId } from '../lib/crypto';
import { log } from '../lib/log';
import { adminIds } from './admins';

export interface OutMsg { text: string; buttons?: { text: string; op: string }[][] }
export const MAX_ATTEMPTS = 8;

/** Outbox insert statement; include it in the same batch as the business change (transactional outbox). */
export function enqueueStmt(db: Db, now: number, chatId: string, dedupKey: string, msg: OutMsg) {
  return stmt(db, `INSERT OR IGNORE INTO outbox (id,dedup_key,chat_id,payload,status,attempts,next_attempt_at,created_at)
    VALUES (?,?,?,?, 'PENDING',0,?,?)`, shortId('OB'), `${dedupKey}:${chatId}`, chatId, JSON.stringify(msg), now, now);
}
export async function notifyAdminsStmts(ctx: Ctx, dedupKey: string, msg: OutMsg) {
  const ids = await adminIds(ctx);
  return ids.map((id) => enqueueStmt(ctx.db, ctx.now(), id, dedupKey, msg));
}

/** Deliver due messages. Bounded per run, exponential backoff, never infinite. */
export async function processOutbox(ctx: Ctx, limit = 20): Promise<{ sent: number; failed: number }> {
  const now = ctx.now();
  const due = await all<{ id: string; chat_id: string; payload: string; attempts: number }>(ctx.db,
    `SELECT id,chat_id,payload,attempts FROM outbox WHERE status='PENDING' AND next_attempt_at<=? ORDER BY created_at LIMIT ?`, now, limit);
  let sent = 0, failed = 0;
  for (const m of due) {
    // claim: bump next_attempt_at so a concurrent run skips it
    const claimed = await run(ctx.db, `UPDATE outbox SET next_attempt_at=? WHERE id=? AND status='PENDING' AND attempts=?`, now + 60_000, m.id, m.attempts);
    if (!claimed) continue;
    const msg = JSON.parse(m.payload) as OutMsg;
    const r = await ctx.tg.sendMessage(m.chat_id, msg.text, msg.buttons ? await opsKeyboard(ctx, m.chat_id, msg.buttons) : undefined);
    if (r.ok) { await run(ctx.db, `UPDATE outbox SET status='SENT', sent_at=?, attempts=attempts+1 WHERE id=?`, ctx.now(), m.id); sent++; continue; }
    const attempts = m.attempts + 1;
    const final = attempts >= MAX_ATTEMPTS || r.permanent;
    const delay = r.retryAfterMs ?? Math.min(2 ** attempts * 30_000, 6 * 3600_000);
    await run(ctx.db, `UPDATE outbox SET attempts=?, status=?, next_attempt_at=?, last_error=? WHERE id=?`,
      attempts, final ? 'FAILED' : 'PENDING', ctx.now() + delay, String(r.error).slice(0, 300), m.id);
    log(final ? 'error' : 'warn', 'telegram.outbox_delivery_failed', { id: m.id, attempts, error: r.error });
    failed++;
    if (r.retryAfterMs) break; // rate limited: stop this run
  }
  return { sent, failed };
}

// Buttons in outbox are stored as logical ops "action|arg1|arg2"; materialise them as opaque tg_ops here.
async function opsKeyboard(ctx: Ctx, adminId: string, rows: { text: string; op: string }[][]) {
  const { createOp } = await import('../telegram/ops');
  const out = [];
  for (const row of rows) {
    const r = [];
    for (const b of row) { const [action, ...args] = b.op.split('|'); r.push({ text: b.text, callback_data: await createOp(ctx, adminId, action, args) }); }
    out.push(r);
  }
  return out;
}
