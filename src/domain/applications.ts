import { z } from 'zod';
import type { Ctx } from '../ctx';
import { DAY } from '../ctx';
import { all, one, stmt, isUniqueViolation } from '../lib/db';
import { randomToken, sha256, shortId } from '../lib/crypto';
import { err } from '../lib/errors';
import { auditStmt } from './audit';
import { notifyAdminsStmts } from './outbox';
import { getSetting } from './settings';

export const APP_STATUSES = ['PENDING', 'AWAITING_PAYMENT', 'PAID', 'APPROVED', 'ACTIVATION_PENDING', 'ACTIVE',
  'REJECTED', 'CANCELLED', 'EXPIRED', 'REFUNDED'] as const;
export type AppStatus = typeof APP_STATUSES[number];

export const TRANSITIONS: Record<AppStatus, AppStatus[]> = {
  PENDING: ['AWAITING_PAYMENT', 'APPROVED', 'REJECTED', 'CANCELLED'],      // APPROVED only for a free grant
  AWAITING_PAYMENT: ['PAID', 'REJECTED', 'CANCELLED', 'EXPIRED'],
  PAID: ['APPROVED', 'REFUNDED'],
  APPROVED: ['ACTIVATION_PENDING', 'REFUNDED'],
  ACTIVATION_PENDING: ['ACTIVE', 'REFUNDED', 'EXPIRED'],
  ACTIVE: ['REFUNDED', 'EXPIRED'],
  REJECTED: [], CANCELLED: [], EXPIRED: [], REFUNDED: [],
};
export function canTransition(from: AppStatus, to: AppStatus) { return TRANSITIONS[from].includes(to); }

export interface Application {
  id: string; name: string; contact: string; target_band: number | null; comment: string | null; product_id: string;
  price_minor: number; currency: string; access_days: number; exam_attempts: number; courses: string; status: AppStatus;
  user_id: string | null; free_grant: number; start_mode: string; approved_at: number | null; approved_by: string | null;
  created_at: number; updated_at: number; version: number;
}
export interface Product { id: string; name: string; kind: string; price_minor: number; currency: string; access_days: number; exam_attempts: number; courses: string; active: number }

export const applicationInput = z.object({
  name: z.string().trim().min(2).max(80),
  contact: z.string().trim().min(5).max(120),
  target_band: z.coerce.number().min(4).max(9).multipleOf(0.5).optional(),
  product_id: z.string().min(1).max(40),
  comment: z.string().trim().max(500).optional(),
  consent: z.literal(true),
});

export function normalizeContact(c: string) {
  const t = c.trim().toLowerCase();
  return t.includes('@') ? t : t.replace(/[^\d+]/g, '');
}

export async function listProducts(ctx: Ctx) {
  return all<Product>(ctx.db, 'SELECT * FROM products WHERE active=1 ORDER BY price_minor');
}
export async function getApplication(ctx: Ctx, id: string) {
  return one<Application>(ctx.db, 'SELECT * FROM applications WHERE id=?', id);
}

export async function createApplication(ctx: Ctx, input: z.infer<typeof applicationInput>) {
  if (!(await getSetting(ctx.db, 'applications_open'))) throw err('MAINTENANCE', 'Приём заявок временно остановлен.', 503);
  if (!(await getSetting(ctx.db, 'sales_open'))) throw err('MAINTENANCE', 'Продажи временно остановлены.', 503);
  const p = await one<Product>(ctx.db, 'SELECT * FROM products WHERE id=? AND active=1', input.product_id);
  if (!p) throw err('BAD_PRODUCT', 'Тариф не найден.');
  const now = ctx.now();
  const id = shortId('AP', 8);
  const contact = normalizeContact(input.contact);
  // Business row, payment row and admin notification are written atomically (transactional outbox).
  await ctx.db.batch([
    stmt(ctx.db, `INSERT INTO applications (id,name,contact,target_band,comment,product_id,price_minor,currency,access_days,exam_attempts,courses,status,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,'PENDING',?,?)`, id, input.name, contact, input.target_band ?? null, input.comment ?? null,
      p.id, p.price_minor, p.currency, p.access_days, p.exam_attempts, p.courses, now, now),
    stmt(ctx.db, `INSERT INTO payments (id,application_id,amount_minor,currency,status,created_at,updated_at) VALUES (?,?,?,?,'PENDING',?,?)`,
      shortId('PM', 8), id, p.price_minor, p.currency, now, now),
    auditStmt(ctx.db, now, 'public', 'application.create', id, { product: p.id }),
    ...await notifyAdminsStmts(ctx, `app:new:${id}`, {
      text: `🆕 Новая заявка ${id}\nИмя: ${input.name}\nТариф: ${p.name} — ${fmtMoney(p.price_minor, p.currency)}\nЦель: ${input.target_band ?? '—'}`,
      buttons: [[{ text: 'Открыть заявку', op: `app|${id}` }]],
    }),
  ]);
  return { id };
}

export function fmtMoney(minor: number, cur: string) { return `${(minor / 100).toLocaleString('ru-RU')} ${cur}`; }

/** Compare-and-set status transition guarded by the state machine and the row version. */
async function transition(ctx: Ctx, app: Application, to: AppStatus, actor: string, extra: D1PreparedStatement[] = [], set = '', setArgs: unknown[] = [], pre: D1PreparedStatement[] = []) {
  if (!canTransition(app.status, to)) throw err('BAD_TRANSITION', `Переход ${app.status} → ${to} недопустим.`, 409);
  const now = ctx.now();
  const res = await ctx.db.batch([
    ...pre,
    stmt(ctx.db, `UPDATE applications SET status=?, updated_at=?, version=version+1${set} WHERE id=? AND version=? AND status=?`,
      to, now, ...setArgs, app.id, app.version, app.status),
    // Guarded follow-up statements only take effect if the CAS above succeeded.
    ...extra,
    auditStmt(ctx.db, now, actor, `application.${to.toLowerCase()}`, app.id, { from: app.status }),
  ]);
  if (!res[pre.length].meta.changes) throw err('CONFLICT', 'Заявка уже изменена. Обновите данные.', 409);
}

const guard = (appId: string, status: AppStatus, version: number) =>
  `EXISTS (SELECT 1 FROM applications WHERE id='${appId.replace(/'/g, '')}' AND status='${status}' AND version=${version + 1})`;

export async function requestPayment(ctx: Ctx, id: string, actor: string) {
  const app = await mustApp(ctx, id); await transition(ctx, app, 'AWAITING_PAYMENT', actor);
}
export async function reject(ctx: Ctx, id: string, actor: string) {
  const app = await mustApp(ctx, id);
  await transition(ctx, app, 'REJECTED', actor, [stmt(ctx.db, `UPDATE payments SET status='CANCELLED', updated_at=? WHERE application_id=? AND status='PENDING' AND ${guard(id, 'REJECTED', app.version)}`, ctx.now(), id)]);
}
export async function cancel(ctx: Ctx, id: string, actor: string) {
  const app = await mustApp(ctx, id);
  await transition(ctx, app, 'CANCELLED', actor, [stmt(ctx.db, `UPDATE payments SET status='CANCELLED', updated_at=? WHERE application_id=? AND status='PENDING' AND ${guard(id, 'CANCELLED', app.version)}`, ctx.now(), id)]);
}

/** Manual payment confirmation. Idempotent: confirming twice does nothing the second time. */
export async function confirmPayment(ctx: Ctx, id: string, actor: string, note?: string) {
  const app = await mustApp(ctx, id);
  if (app.status === 'PAID' || app.status === 'APPROVED' || app.status === 'ACTIVATION_PENDING' || app.status === 'ACTIVE') return { already: true };
  const now = ctx.now();
  await transition(ctx, app, 'PAID', actor, [
    stmt(ctx.db, `UPDATE payments SET status='CONFIRMED', confirmed_by=?, confirmed_at=?, note=?, updated_at=? WHERE application_id=? AND status='PENDING' AND ${guard(id, 'PAID', app.version)}`,
      actor, now, note ?? null, now, id),
  ]);
  return { already: false };
}

export interface ApproveResult { userId: string; activationUrl: string | null; already: boolean }

/** Approve a paid (or free-granted) application: create the account once, one entitlement, one activation link. */
export async function approve(ctx: Ctx, id: string, actor: string, opts: { free?: boolean; startMode?: 'ON_ACTIVATION' | 'IMMEDIATE' } = {}): Promise<ApproveResult> {
  const app = await mustApp(ctx, id);
  if (['APPROVED', 'ACTIVATION_PENDING', 'ACTIVE'].includes(app.status)) return { userId: app.user_id!, activationUrl: null, already: true };
  if (app.status === 'PENDING' && !opts.free) throw err('NOT_PAID', 'Оплата не подтверждена. Для бесплатного доступа используйте отдельное действие.', 409);
  if (app.status !== 'PAID' && app.status !== 'PENDING') throw err('BAD_TRANSITION', `Нельзя одобрить заявку в статусе ${app.status}.`, 409);
  const now = ctx.now();
  const startMode = opts.startMode ?? 'ON_ACTIVATION';
  // Re-use an existing account with the same contact (renewal) instead of creating a second account.
  // Reuse only an ACTIVATED account (the contact was proven at activation). Unverified contacts never
  // attach a new application to someone else's pending account.
  const prior = await one<{ id: string; status: string }>(ctx.db, `SELECT id,status FROM users WHERE contact=? AND status='ACTIVE' ORDER BY created_at LIMIT 1`, app.contact);
  const existing = prior;
  const userId = prior?.id ?? shortId('BR-', 6);
  const g = guard(id, 'APPROVED', app.version);
  const token = randomToken();
  const ttlH = await getSetting(ctx.db, 'activation_ttl_hours');
  const extra: D1PreparedStatement[] = [];
  // Pre-state guard: runs before the CAS in the same transaction, so FK on applications.user_id is satisfied.
  const pre = prior ? [] : [stmt(ctx.db, `INSERT INTO users (id,name,contact,target_band,status,created_at) SELECT ?,?,?,?, 'PENDING_ACTIVATION', ?
    WHERE EXISTS (SELECT 1 FROM applications WHERE id=? AND status=? AND version=?)`, userId, app.name, app.contact, app.target_band, now, id, app.status, app.version)];
  const immediate = startMode === 'IMMEDIATE' || !!existing; // renewals for already-activated users start now (extension handled below)
  extra.push(stmt(ctx.db, `INSERT INTO entitlements (id,user_id,application_id,courses,exam_attempts_total,access_days,starts_at,ends_at,created_at)
      SELECT ?,?,?,?,?,?,?,?,? WHERE ${g}`, shortId('EN'), userId, id, app.courses, app.exam_attempts, app.access_days,
    immediate ? now : null, immediate ? await renewalEnd(ctx, userId, app.access_days, now) : null, now));
  if (!existing) {
    extra.push(stmt(ctx.db, `INSERT INTO activation_tokens (id,user_id,token_hash,purpose,expires_at,created_at) SELECT ?,?,?, 'ACTIVATION', ?, ? WHERE ${g}`,
      shortId('AT'), userId, await sha256(token), now + ttlH * 3600_000, now));
  }
  extra.push(stmt(ctx.db, `UPDATE applications SET status=?, version=version+1, updated_at=? WHERE id=? AND status='APPROVED' AND version=?`,
    existing ? 'ACTIVE' : 'ACTIVATION_PENDING', now, id, app.version + 1));
  try {
    await transition(ctx, app, 'APPROVED', actor, extra, ', user_id=?, approved_at=?, approved_by=?, free_grant=?, start_mode=?',
      [userId, now, actor, opts.free ? 1 : 0, startMode], pre);
  } catch (e) {
    const cur = await getApplication(ctx, id);
    if (isUniqueViolation(e) || (cur && ['APPROVED', 'ACTIVATION_PENDING', 'ACTIVE'].includes(cur.status)))
      return { userId: cur?.user_id ?? userId, activationUrl: null, already: true };
    throw e;
  }
  return { userId, activationUrl: existing ? null : activationUrl(ctx, token), already: false };
}

async function renewalEnd(ctx: Ctx, userId: string, days: number, now: number) {
  const r = await one<{ e: number | null }>(ctx.db, `SELECT MAX(ends_at) e FROM entitlements WHERE user_id=? AND revoked_at IS NULL`, userId);
  const base = r?.e && r.e > now ? r.e : now; // active: extend from end; expired: from now
  return base + days * DAY;
}

export function activationUrl(ctx: Ctx, token: string) {
  // Token in the URL fragment: never sent to the server on GET, never in server logs or Referer.
  return `${ctx.env.PUBLIC_BASE_URL ?? 'http://localhost:8787'}/activate#t=${token}`;
}

/** Refund: revoke the commercial rights of this application, keep the history. */
export async function refund(ctx: Ctx, id: string, actor: string) {
  const app = await mustApp(ctx, id);
  const now = ctx.now();
  const ent = await one<{ id: string; user_id: string; starts_at: number | null; ends_at: number | null }>(ctx.db, 'SELECT * FROM entitlements WHERE application_id=? AND revoked_at IS NULL', id);
  // Renewals stacked after this entitlement lose the refunded remaining time.
  const remaining = ent?.ends_at ? Math.max(0, ent.ends_at - Math.max(now, ent.starts_at ?? now)) : 0;
  const shift = ent && remaining > 0 ? [stmt(ctx.db, `UPDATE entitlements SET ends_at=MAX(?, ends_at-?) WHERE user_id=? AND id!=? AND revoked_at IS NULL AND ends_at>? AND ${guard(id, 'REFUNDED', app.version)}`,
    now, remaining, ent.user_id, ent.id, ent.ends_at)] : [];
  await transition(ctx, app, 'REFUNDED', actor, [...shift,
    stmt(ctx.db, `UPDATE payments SET status='REFUNDED', updated_at=? WHERE application_id=? AND status='CONFIRMED' AND ${guard(id, 'REFUNDED', app.version)}`, now, id),
    stmt(ctx.db, `UPDATE entitlements SET revoked_at=?, revoke_reason='REFUND' WHERE application_id=? AND revoked_at IS NULL AND ${guard(id, 'REFUNDED', app.version)}`, now, id),
  ]);
}

export async function markActive(ctx: Ctx, userId: string) {
  await ctx.db.prepare(`UPDATE applications SET status='ACTIVE', version=version+1, updated_at=? WHERE user_id=? AND status='ACTIVATION_PENDING'`).bind(ctx.now(), userId).run();
}

async function mustApp(ctx: Ctx, id: string) {
  const a = await getApplication(ctx, id);
  if (!a) throw err('NOT_FOUND', 'Заявка не найдена.', 404);
  return a;
}

export async function listApplications(ctx: Ctx, status: AppStatus[] | null, offset: number, limit: number) {
  if (status?.length) {
    const ph = status.map(() => '?').join(',');
    return all<Application>(ctx.db, `SELECT * FROM applications WHERE status IN (${ph}) ORDER BY created_at DESC LIMIT ? OFFSET ?`, ...status, limit, offset);
  }
  return all<Application>(ctx.db, `SELECT * FROM applications ORDER BY created_at DESC LIMIT ? OFFSET ?`, limit, offset);
}
