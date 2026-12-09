import type { Ctx } from '../ctx';
import { one, run } from '../lib/db';
import { shortId } from '../lib/crypto';

const OP_TTL = 24 * 3600_000;
/** Store the real action server-side; callback_data carries only an opaque id (≤64 bytes, no secrets). */
export async function createOp(ctx: Ctx, adminId: string, action: string, args: string[] = []): Promise<string> {
  const id = shortId('o', 12);
  await run(ctx.db, 'INSERT INTO tg_ops (id,admin_id,action,args,expires_at,created_at) VALUES (?,?,?,?,?,?)',
    id, adminId, action, JSON.stringify(args), ctx.now() + OP_TTL, ctx.now());
  return id;
}
export async function loadOp(ctx: Ctx, id: string, adminId: string) {
  const op = await one<{ id: string; admin_id: string; action: string; args: string; expires_at: number; used_at: number | null }>(ctx.db, 'SELECT * FROM tg_ops WHERE id=?', id);
  if (!op || op.admin_id !== adminId) return null;
  if (op.expires_at < ctx.now()) return { expired: true as const };
  return { action: op.action, args: JSON.parse(op.args) as string[], id: op.id, used: !!op.used_at };
}
/** Single-use ops (confirmations) are consumed atomically. */
export async function consumeOp(ctx: Ctx, id: string) {
  return (await run(ctx.db, 'UPDATE tg_ops SET used_at=? WHERE id=? AND used_at IS NULL', ctx.now(), id)) === 1;
}
