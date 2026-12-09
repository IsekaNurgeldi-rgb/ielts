import type { Ctx } from '../ctx';
import { getSetting } from './settings';
/** Env TELEGRAM_ADMIN_IDS is the root of trust; extra admins can be added from the bot with confirmation. */
export async function adminIds(ctx: Ctx): Promise<string[]> {
  const base = (ctx.env.TELEGRAM_ADMIN_IDS ?? '').split(',').map((s) => s.trim()).filter((s) => /^\d+$/.test(s));
  const extra = (await getSetting(ctx.db, 'extra_admin_ids')).filter((s) => /^\d+$/.test(s));
  return [...new Set([...base, ...extra])];
}
export function rootAdminIds(ctx: Ctx): string[] {
  return (ctx.env.TELEGRAM_ADMIN_IDS ?? '').split(',').map((s) => s.trim()).filter((s) => /^\d+$/.test(s));
}
