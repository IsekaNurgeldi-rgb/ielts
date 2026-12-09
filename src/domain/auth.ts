import type { Ctx } from '../ctx';
import { DAY } from '../ctx';
import { all, one, run, stmt } from '../lib/db';
import { randomToken, sha256, shortId } from '../lib/crypto';
import { err } from '../lib/errors';
import { auditStmt } from './audit';
import { markActive, normalizeContact } from './applications';
import { notifyAdminsStmts } from './outbox';
import { rateLimit, securityEvent } from './security';
import { getSetting } from './settings';

export const ROTATE_MS = DAY;          // rotate session token daily
export const GRACE_MS = 60_000;        // old token stays valid for 60 s so parallel tabs don't break

export interface User { id: string; name: string; contact: string; target_band: number | null; weekly_minutes: number; status: string; activated_at: number | null; created_at: number }
interface SessionRow { id: string; user_id: string; token_hash: string; prev_token_hash: string | null; rotated_at: number; expires_at: number; revoked_at: number | null; revoke_reason: string | null }

/** Look up a one-time token without consuming it (used to render the confirmation page state). */
export async function inspectToken(ctx: Ctx, token: string) {
  const t = await one<{ id: string; user_id: string; expires_at: number; used_at: number | null; purpose: string }>(ctx.db,
    'SELECT id,user_id,expires_at,used_at,purpose FROM activation_tokens WHERE token_hash=?', await sha256(token));
  if (!t) return { state: 'INVALID' as const };
  if (t.used_at) return { state: 'USED' as const };
  if (t.expires_at <= ctx.now()) return { state: 'EXPIRED' as const };
  return { state: 'VALID' as const, purpose: t.purpose };
}

/**
 * Consume a one-time activation/recovery token with an explicit POST and confirm the registered contact.
 * Atomic: exactly one concurrent caller wins; the winner gets the only active session.
 */
export async function activate(ctx: Ctx, token: string, contact: string): Promise<{ sessionToken: string; userId: string }> {
  const now = ctx.now();
  const hash = await sha256(token);
  const t = await one<{ id: string; user_id: string; expires_at: number; used_at: number | null; purpose: string }>(ctx.db,
    'SELECT id,user_id,expires_at,used_at,purpose FROM activation_tokens WHERE token_hash=?', hash);
  if (!t) throw err('INVALID_TOKEN', 'Ссылка недействительна.', 400);
  if (t.used_at) { await securityEvent(ctx, 'SECOND_ACTIVATION_ATTEMPT', t.user_id); throw err('TOKEN_USED', 'Эта ссылка уже использована. Если это были не вы — запросите восстановление доступа.', 409); }
  if (t.expires_at <= now) { await securityEvent(ctx, 'EXPIRED_TOKEN_USE', t.user_id); throw err('TOKEN_EXPIRED', 'Срок действия ссылки истёк. Запросите новую.', 410); }
  if (!(await rateLimit(ctx, `act:${t.id}`, 5, 3600_000))) throw err('RATE_LIMIT', 'Слишком много попыток. Попробуйте позже.', 429);
  const user = await one<User>(ctx.db, 'SELECT * FROM users WHERE id=?', t.user_id);
  if (!user || user.status === 'BLOCKED') throw err('BLOCKED', 'Доступ к аккаунту приостановлен. Обратитесь в поддержку.', 403);
  if (normalizeContact(contact) !== user.contact) throw err('CONTACT_MISMATCH', 'Контакт не совпадает с указанным в заявке.', 400);

  const sessionId = shortId('SS', 12);
  const sessionToken = randomToken();
  const days = await getSetting(ctx.db, 'session_days');
  const won = `EXISTS (SELECT 1 FROM activation_tokens WHERE id='${t.id}' AND used_session='${sessionId}')`;
  const hadSession = await one(ctx.db, 'SELECT 1 x FROM sessions WHERE user_id=? AND revoked_at IS NULL', user.id);
  const res = await ctx.db.batch([
    stmt(ctx.db, 'UPDATE activation_tokens SET used_at=?, used_session=? WHERE id=? AND used_at IS NULL AND expires_at>?', now, sessionId, t.id, now),
    // one account → one session: revoke any previous session, then create the new one
    stmt(ctx.db, `UPDATE sessions SET revoked_at=?, revoke_reason=? WHERE user_id=? AND revoked_at IS NULL AND ${won}`, now, t.purpose === 'RECOVERY' ? 'RECOVERY' : 'NEW_ACTIVATION', user.id),
    stmt(ctx.db, `INSERT INTO sessions (id,user_id,token_hash,rotated_at,created_at,last_seen_at,expires_at) SELECT ?,?,?,?,?,?,? WHERE ${won}`,
      sessionId, user.id, await sha256(sessionToken), now, now, now, now + days * DAY),
    stmt(ctx.db, `UPDATE users SET status='ACTIVE', activated_at=COALESCE(activated_at, ?) WHERE id=? AND ${won}`, now, user.id),
    // subscriptions that start on first activation start now
    stmt(ctx.db, `UPDATE entitlements SET starts_at=?, ends_at=? + access_days*${DAY} WHERE user_id=? AND starts_at IS NULL AND revoked_at IS NULL AND ${won}`, now, now, user.id),
    // any other unused one-time links for this user become invalid
    stmt(ctx.db, `UPDATE activation_tokens SET used_at=? WHERE user_id=? AND used_at IS NULL AND id!=? AND ${won}`, now, user.id, t.id),
    auditStmt(ctx.db, now, `user:${user.id}`, t.purpose === 'RECOVERY' ? 'auth.recovered' : 'auth.activated', user.id),
  ]);
  if (!res[0].meta.changes) { await securityEvent(ctx, 'SECOND_ACTIVATION_ATTEMPT', user.id, { concurrent: true }); throw err('TOKEN_USED', 'Эта ссылка уже использована.', 409); }
  await markActive(ctx, user.id);
  if (hadSession) await securityEvent(ctx, 'SESSION_REPLACED', user.id);
  return { sessionToken, userId: user.id };
}

export interface AuthResult { user: User; sessionId: string; rotatedToken?: string }

/** Resolve the session cookie on every protected request. Handles rotation and revoked/stale tokens. */
export async function authenticate(ctx: Ctx, token: string | undefined): Promise<AuthResult | null> {
  if (!token || token.length > 100) return null;
  const now = ctx.now();
  const h = await sha256(token);
  let s = await one<SessionRow>(ctx.db, 'SELECT * FROM sessions WHERE token_hash=?', h);
  let viaPrev = false;
  if (!s) {
    s = await one<SessionRow>(ctx.db, 'SELECT * FROM sessions WHERE prev_token_hash=?', h);
    if (!s) return null;
    viaPrev = true;
    if (s.rotated_at + GRACE_MS < now) { await securityEvent(ctx, 'TOKEN_REUSE', s.user_id); return null; }
  }
  if (s.revoked_at) {
    if (s.revoke_reason !== 'LOGOUT' && s.revoke_reason !== 'EXPIRED') await securityEvent(ctx, 'REVOKED_SESSION_USE', s.user_id, { why: s.revoke_reason });
    return null;
  }
  if (s.expires_at <= now) { await run(ctx.db, `UPDATE sessions SET revoked_at=?, revoke_reason='EXPIRED' WHERE id=? AND revoked_at IS NULL`, now, s.id); return null; }
  const user = await one<User>(ctx.db, 'SELECT * FROM users WHERE id=?', s.user_id);
  if (!user || user.status === 'BLOCKED') return null;
  if (!(await rateLimit(ctx, `sess:${s.id}`, 120, 10_000))) await securityEvent(ctx, 'PARALLEL_ANOMALY', user.id);
  let rotatedToken: string | undefined;
  if (!viaPrev && s.rotated_at + ROTATE_MS < now) {
    const nt = randomToken();
    const days = await getSetting(ctx.db, 'session_days');
    // CAS: only one concurrent request performs the rotation; others keep using the old token within the grace window
    const ch = await run(ctx.db, `UPDATE sessions SET prev_token_hash=token_hash, token_hash=?, rotated_at=?, expires_at=? WHERE id=? AND token_hash=?`,
      await sha256(nt), now, now + days * DAY, s.id, h);
    if (ch) rotatedToken = nt;
  } else if (now - (s as unknown as { last_seen_at: number }).last_seen_at > 60_000) {
    await run(ctx.db, 'UPDATE sessions SET last_seen_at=? WHERE id=?', now, s.id);
  }
  return { user, sessionId: s.id, rotatedToken };
}

export async function logout(ctx: Ctx, sessionId: string) {
  await run(ctx.db, `UPDATE sessions SET revoked_at=?, revoke_reason='LOGOUT' WHERE id=? AND revoked_at IS NULL`, ctx.now(), sessionId);
}

export async function revokeAllSessions(ctx: Ctx, userId: string | null, actor: string, reason = 'ADMIN') {
  const now = ctx.now();
  await ctx.db.batch([
    userId ? stmt(ctx.db, `UPDATE sessions SET revoked_at=?, revoke_reason=? WHERE user_id=? AND revoked_at IS NULL`, now, reason, userId)
      : stmt(ctx.db, `UPDATE sessions SET revoked_at=?, revoke_reason=? WHERE revoked_at IS NULL`, now, reason),
    auditStmt(ctx.db, now, actor, 'sessions.revoke', userId ?? '*', { reason }),
  ]);
}

// ---------- Access recovery ----------
/** Public: request recovery. Same response whether or not the client exists (no enumeration). */
export async function requestRecovery(ctx: Ctx, clientId: string, contact: string, reason: string, ip: string) {
  const ok = await rateLimit(ctx, `rec:ip:${ip}`, 10, DAY);
  const id = clientId.trim().toUpperCase();
  const user = await one<User>(ctx.db, 'SELECT * FROM users WHERE id=?', id);
  if (!ok || !user || user.contact !== normalizeContact(contact)) return;
  if (!(await rateLimit(ctx, `rec:user:${user.id}`, 3, DAY))) { await securityEvent(ctx, 'FREQUENT_RECOVERY', user.id); return; }
  const pending = await one(ctx.db, `SELECT 1 x FROM recovery_requests WHERE user_id=? AND status='PENDING'`, user.id);
  if (pending) return;
  const now = ctx.now();
  const rid = shortId('RR', 8);
  await ctx.db.batch([
    stmt(ctx.db, `INSERT INTO recovery_requests (id,user_id,reason,status,created_at) VALUES (?,?,?, 'PENDING', ?)`, rid, user.id, reason.slice(0, 300), now),
    auditStmt(ctx.db, now, 'public', 'recovery.request', user.id),
    ...await notifyAdminsStmts(ctx, `rec:${rid}`, {
      text: `🔑 Запрос восстановления ${rid}\nКлиент: ${user.name} (${user.id})\nПричина: ${reason.slice(0, 300) || '—'}\nКонтакт подтверждён совпадением с заявкой.`,
      buttons: [[{ text: '✅ Одобрить', op: `rec_ok|${rid}` }, { text: '❌ Отклонить', op: `rec_no|${rid}` }]],
    }),
  ]);
}

/** Admin approval: revoke sessions and old links, issue a new one-time link. Progress and subscription are untouched. */
export async function approveRecovery(ctx: Ctx, rid: string, actor: string): Promise<{ url: string; userId: string } | null> {
  const r = await one<{ id: string; user_id: string; status: string }>(ctx.db, 'SELECT * FROM recovery_requests WHERE id=?', rid);
  if (!r || r.status !== 'PENDING') return null;
  return issueRecoveryLink(ctx, r.user_id, actor, rid);
}
export async function issueRecoveryLink(ctx: Ctx, userId: string, actor: string, rid?: string) {
  const now = ctx.now();
  const token = randomToken();
  const ttlH = await getSetting(ctx.db, 'activation_ttl_hours');
  const stmts = [];
  if (rid) stmts.push(stmt(ctx.db, `UPDATE recovery_requests SET status='APPROVED', decided_by=?, decided_at=? WHERE id=? AND status='PENDING'`, actor, now, rid));
  stmts.push(
    stmt(ctx.db, `UPDATE sessions SET revoked_at=?, revoke_reason='RECOVERY' WHERE user_id=? AND revoked_at IS NULL`, now, userId),
    stmt(ctx.db, `UPDATE activation_tokens SET used_at=? WHERE user_id=? AND used_at IS NULL`, now, userId),
    stmt(ctx.db, `INSERT INTO activation_tokens (id,user_id,token_hash,purpose,expires_at,created_at) VALUES (?,?,?, ?, ?, ?)`,
      shortId('AT'), userId, await sha256(token), (await one<{ activated_at: number | null }>(ctx.db, 'SELECT activated_at FROM users WHERE id=?', userId))?.activated_at ? 'RECOVERY' : 'ACTIVATION', now + ttlH * 3600_000, now),
    auditStmt(ctx.db, now, actor, 'recovery.approve', userId, { rid }),
  );
  const res = await ctx.db.batch(stmts);
  if (rid && !res[0].meta.changes) return null; // decided concurrently
  return { url: `${ctx.env.PUBLIC_BASE_URL ?? 'http://localhost:8787'}/activate#t=${token}`, userId };
}
export async function rejectRecovery(ctx: Ctx, rid: string, actor: string) {
  const now = ctx.now();
  return run(ctx.db, `UPDATE recovery_requests SET status='REJECTED', decided_by=?, decided_at=? WHERE id=? AND status='PENDING'`, actor, now, rid);
}

// ---------- Subscriptions / entitlements ----------
export interface Entitlement { id: string; user_id: string; application_id: string; courses: string; exam_attempts_total: number; exam_attempts_used: number; access_days: number; starts_at: number | null; ends_at: number | null; revoked_at: number | null }

export async function activeEntitlements(ctx: Ctx, userId: string) {
  return all<Entitlement>(ctx.db, `SELECT * FROM entitlements WHERE user_id=? AND revoked_at IS NULL AND starts_at IS NOT NULL AND starts_at<=? AND ends_at>? ORDER BY ends_at`, userId, ctx.now(), ctx.now());
}
export async function accessSummary(ctx: Ctx, userId: string) {
  const ents = await activeEntitlements(ctx, userId);
  const courses = new Set<string>();
  let attemptsLeft = 0; let endsAt = 0;
  for (const e of ents) { for (const c of JSON.parse(e.courses) as string[]) courses.add(c); attemptsLeft += e.exam_attempts_total - e.exam_attempts_used; endsAt = Math.max(endsAt, e.ends_at!); }
  return { active: ents.length > 0, courses: [...courses], attemptsLeft, endsAt: endsAt || null, entitlements: ents };
}

/** Admin: extend access. Active → adds to current end. Expired → starts from now. Not yet started → adds days. */
export async function extendSubscription(ctx: Ctx, userId: string, days: number, actor: string) {
  if (!Number.isInteger(days) || days <= 0 || days > 730) throw err('BAD_DAYS', 'Некорректное число дней.');
  const now = ctx.now();
  const e = await one<Entitlement>(ctx.db, `SELECT * FROM entitlements WHERE user_id=? AND revoked_at IS NULL ORDER BY COALESCE(ends_at, 9e15) DESC LIMIT 1`, userId);
  if (!e) throw err('NO_ENTITLEMENT', 'У клиента нет подписки для продления.', 404);
  await ctx.db.batch([
    e.starts_at === null
      ? stmt(ctx.db, 'UPDATE entitlements SET access_days=access_days+? WHERE id=?', days, e.id)
      : stmt(ctx.db, `UPDATE entitlements SET ends_at = CASE WHEN ends_at>? THEN ends_at ELSE ? END + ?, starts_at = CASE WHEN ends_at>? THEN starts_at ELSE ? END WHERE id=?`,
        now, now, days * DAY, now, now, e.id),
    auditStmt(ctx.db, now, actor, 'subscription.extend', userId, { days, entitlement: e.id }),
  ]);
}
export async function setUserBlocked(ctx: Ctx, userId: string, blocked: boolean, actor: string) {
  const now = ctx.now();
  await ctx.db.batch([
    stmt(ctx.db, `UPDATE users SET status=CASE WHEN ? THEN 'BLOCKED' WHEN activated_at IS NULL THEN 'PENDING_ACTIVATION' ELSE 'ACTIVE' END WHERE id=?`, blocked ? 1 : 0, userId),
    ...(blocked ? [stmt(ctx.db, `UPDATE sessions SET revoked_at=?, revoke_reason='BLOCKED' WHERE user_id=? AND revoked_at IS NULL`, now, userId)] : []),
    auditStmt(ctx.db, now, actor, blocked ? 'user.block' : 'user.unblock', userId),
  ]);
}
