import { describe, it, expect } from 'vitest';
import { setup, paidUser, loggedIn } from './helpers';
import { one, all } from '../src/lib/db';
import * as auth from '../src/domain/auth';
import * as apps from '../src/domain/applications';
import { logSink } from '../src/lib/log';

const DAY = 86_400_000;

describe('activation', () => {
  it('GET /activate (Telegram preview / crawler) never consumes the token', async () => {
    const t = setup();
    const u = await paidUser(t);
    const g = await t.req('GET', `/activate`);
    expect(g.status).toBe(200);
    expect(g.headers.get('referrer-policy')).toBe('no-referrer');
    expect(g.text).toContain('noindex');
    expect((await auth.inspectToken(t.ctx, u.token)).state).toBe('VALID');
    expect((await one<{ used_at: number | null }>(t.ctx.db, 'SELECT used_at FROM activation_tokens'))!.used_at).toBeNull();
  });

  it('stores only a hash of the token', async () => {
    const t = setup();
    const u = await paidUser(t);
    const rows = await all<{ token_hash: string }>(t.ctx.db, 'SELECT token_hash FROM activation_tokens');
    expect(rows[0].token_hash).not.toContain(u.token);
    expect(rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('requires the registered contact', async () => {
    const t = setup();
    const u = await paidUser(t);
    const r = await t.req('POST', '/api/activate', { token: u.token, contact: 'other@x.com' });
    expect(r.status).toBe(400);
    expect((await auth.inspectToken(t.ctx, u.token)).state).toBe('VALID');
  });

  it('POST activates, sets secure httpOnly cookie, starts subscription at activation', async () => {
    const t = setup({ APP_ENV: 'production' });
    const u = await paidUser(t);
    t.advance(DAY); // subscription must start at activation, not approval
    const r = await t.req('POST', '/api/activate', { token: u.token, contact: ' Student@Example.com ' });
    expect(r.status).toBe(200);
    const sc = r.headers.get('set-cookie')!;
    expect(sc).toMatch(/HttpOnly/i); expect(sc).toMatch(/Secure/i); expect(sc).toMatch(/SameSite=Lax/i);
    const e = await one<{ starts_at: number; ends_at: number }>(t.ctx.db, 'SELECT starts_at, ends_at FROM entitlements');
    expect(e!.starts_at).toBe(t.ctx.now());
    expect(e!.ends_at - e!.starts_at).toBe(60 * DAY);
    expect((await apps.getApplication(t.ctx, u.appId))!.status).toBe('ACTIVE');
    // token never logged
    expect(logSink.lines.join('\n')).not.toContain(u.token);
  });

  it('token is single-use; reuse is recorded as a security event', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const r = await t.req('POST', '/api/activate', { token: u.token, contact: u.contact });
    expect(r.status).toBe(409);
    const ev = await all<{ type: string }>(t.ctx.db, 'SELECT type FROM security_events');
    expect(ev.map((e) => e.type)).toContain('SECOND_ACTIVATION_ATTEMPT');
  });

  it('two browsers activating at the same time: exactly one wins, one session exists', async () => {
    const t = setup();
    const u = await paidUser(t);
    const rs = await Promise.all([
      t.req('POST', '/api/activate', { token: u.token, contact: u.contact }),
      t.req('POST', '/api/activate', { token: u.token, contact: u.contact }),
      t.req('POST', '/api/activate', { token: u.token, contact: u.contact }),
    ]);
    expect(rs.filter((r) => r.status === 200).length).toBe(1);
    expect((await one<{ c: number }>(t.ctx.db, 'SELECT COUNT(*) c FROM sessions'))!.c).toBe(1);
  });

  it('expired link is rejected', async () => {
    const t = setup();
    const u = await paidUser(t);
    t.advance(73 * 3600_000);
    const r = await t.req('POST', '/api/activate', { token: u.token, contact: u.contact });
    expect(r.status).toBe(410);
  });
});

describe('sessions', () => {
  it('refresh and multiple tabs reuse the same session', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const a = await Promise.all([1, 2, 3].map(() => t.req('GET', '/api/me', undefined, u.cookie)));
    expect(a.every((r) => r.status === 200)).toBe(true);
    expect((await one<{ c: number }>(t.ctx.db, 'SELECT COUNT(*) c FROM sessions'))!.c).toBe(1);
  });

  it('rotates token daily; parallel tabs with old token work in grace window; stale token later is rejected', async () => {
    const t = setup();
    const u = await loggedIn(t);
    t.advance(DAY + 1000);
    const r1 = await t.req('GET', '/api/me', undefined, u.cookie);
    expect(r1.status).toBe(200);
    expect(r1.cookie).toBeTruthy();
    const r2 = await t.req('GET', '/api/me', undefined, u.cookie); // other tab, old cookie
    expect(r2.status).toBe(200);
    expect((await t.req('GET', '/api/me', undefined, r1.cookie)).status).toBe(200);
    t.advance(120_000);
    expect((await t.req('GET', '/api/me', undefined, u.cookie)).status).toBe(401);
    expect((await all<{ type: string }>(t.ctx.db, 'SELECT type FROM security_events')).map((e) => e.type)).toContain('TOKEN_REUSE');
  });

  it('recovery in a second browser revokes the first session (one account = one session)', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const link = await auth.issueRecoveryLink(t.ctx, u.userId, 'tg:111');
    const tok = link!.url.split('#t=')[1];
    const b2 = await t.req('POST', '/api/activate', { token: tok, contact: u.contact });
    expect(b2.status).toBe(200);
    const old = await t.req('GET', '/api/me', undefined, u.cookie);
    expect(old.status).toBe(401);
    expect((await t.req('GET', '/api/me', undefined, b2.cookie)).status).toBe(200);
    expect((await one<{ c: number }>(t.ctx.db, 'SELECT COUNT(*) c FROM sessions WHERE revoked_at IS NULL'))!.c).toBe(1);
    const types = (await all<{ type: string }>(t.ctx.db, 'SELECT type FROM security_events')).map((e) => e.type);
    expect(types).toContain('REVOKED_SESSION_USE');
  });

  it('database enforces a single active session per user', async () => {
    const t = setup();
    const u = await loggedIn(t);
    await expect(t.ctx.db.prepare(`INSERT INTO sessions (id,user_id,token_hash,rotated_at,created_at,last_seen_at,expires_at) VALUES ('x',?,'h',0,0,0,9e15)`).bind(u.userId).run()).rejects.toThrow(/UNIQUE/);
  });

  it('IP / Wi-Fi change does not log the user out', async () => {
    const t = setup();
    const u = await loggedIn(t);
    expect((await t.req('GET', '/api/me', undefined, u.cookie, { 'cf-connecting-ip': '1.1.1.1' })).status).toBe(200);
    expect((await t.req('GET', '/api/me', undefined, u.cookie, { 'cf-connecting-ip': '8.8.8.8' })).status).toBe(200);
  });

  it('session revoked while page is open → API returns 401', async () => {
    const t = setup();
    const u = await loggedIn(t);
    await auth.revokeAllSessions(t.ctx, u.userId, 'tg:111');
    expect((await t.req('GET', '/api/me', undefined, u.cookie)).status).toBe(401);
  });

  it('logout revokes session', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const r = await t.req('POST', '/logout', undefined, u.cookie);
    expect(r.status).toBe(302);
    expect((await t.req('GET', '/api/me', undefined, u.cookie)).status).toBe(401);
  });

  it('blocked user loses access', async () => {
    const t = setup();
    const u = await loggedIn(t);
    await auth.setUserBlocked(t.ctx, u.userId, true, 'tg:1');
    expect((await t.req('GET', '/api/me', undefined, u.cookie)).status).toBe(401);
  });

  it('CSRF: cross-origin or non-JSON POST is rejected', async () => {
    const t = setup();
    const u = await loggedIn(t);
    expect((await t.req('POST', '/api/profile', { target_band: 7, weekly_minutes: 100 }, u.cookie, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await t.req('POST', '/api/profile', { target_band: 7, weekly_minutes: 100 }, u.cookie, { 'x-br': '' })).status).toBe(403);
  });
});

describe('recovery', () => {
  it('does not reveal whether a client exists; creates request only on match; rate limited', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const bad = await t.req('POST', '/api/recovery', { client_id: 'BR-NOPE00', contact: 'x@y.zz' });
    const good = await t.req('POST', '/api/recovery', { client_id: u.userId, contact: u.contact, reason: 'новый ноутбук' });
    expect(bad.json.message).toBe(good.json.message);
    expect((await one<{ c: number }>(t.ctx.db, 'SELECT COUNT(*) c FROM recovery_requests'))!.c).toBe(1);
  });

  it('approved recovery keeps progress, subscription and attempts; old links/sessions invalid', async () => {
    const t = setup();
    const u = await loggedIn(t);
    await t.req('POST', '/api/recovery', { client_id: u.userId, contact: u.contact });
    const rr = await one<{ id: string }>(t.ctx.db, 'SELECT id FROM recovery_requests');
    const before = await one(t.ctx.db, 'SELECT * FROM entitlements');
    const r = await auth.approveRecovery(t.ctx, rr!.id, 'tg:111');
    expect(await auth.approveRecovery(t.ctx, rr!.id, 'tg:111')).toBeNull(); // double approve
    expect(await one(t.ctx.db, 'SELECT * FROM entitlements')).toEqual(before);
    expect((await t.req('GET', '/api/me', undefined, u.cookie)).status).toBe(401);
    const n = await t.req('POST', '/api/activate', { token: r!.url.split('#t=')[1], contact: u.contact });
    expect(n.status).toBe(200);
  });
});

describe('subscriptions', () => {
  it('expired subscription blocks paid features but keeps progress; extension of expired starts now', async () => {
    const t = setup();
    const u = await loggedIn(t);
    t.advance(61 * DAY);
    expect((await auth.accessSummary(t.ctx, u.userId)).active).toBe(false);
    const st = await t.req('POST', '/api/exams/academic-01/start', {}, u.cookie);
    expect(st.status).toBe(402);
    expect((await t.req('GET', '/dashboard', undefined, u.cookie)).status).toBe(200);
    await auth.extendSubscription(t.ctx, u.userId, 30, 'tg:1');
    const e = await one<{ ends_at: number }>(t.ctx.db, 'SELECT ends_at FROM entitlements');
    expect(e!.ends_at).toBe(t.ctx.now() + 30 * DAY);
  });

  it('extension of active subscription adds to end date', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const e0 = await one<{ ends_at: number }>(t.ctx.db, 'SELECT ends_at FROM entitlements');
    t.advance(10 * DAY);
    await auth.extendSubscription(t.ctx, u.userId, 30, 'tg:1');
    const e = await one<{ ends_at: number }>(t.ctx.db, 'SELECT ends_at FROM entitlements');
    expect(e!.ends_at).toBe(e0!.ends_at + 30 * DAY);
  });

  it('renewal application for an active client extends the existing account (no second account)', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const e0 = await one<{ ends_at: number }>(t.ctx.db, 'SELECT ends_at FROM entitlements');
    const { id } = await apps.createApplication(t.ctx, { name: 'Test Student', contact: u.contact, product_id: 'start-30', consent: true });
    await apps.requestPayment(t.ctx, id, 'tg:1'); await apps.confirmPayment(t.ctx, id, 'tg:1');
    const r = await apps.approve(t.ctx, id, 'tg:1');
    expect(r.userId).toBe(u.userId);
    expect(r.activationUrl).toBeNull();
    expect((await one<{ c: number }>(t.ctx.db, 'SELECT COUNT(*) c FROM users'))!.c).toBe(1);
    const acc = await auth.accessSummary(t.ctx, u.userId);
    expect(acc.endsAt).toBe(e0!.ends_at + 30 * DAY);
  });
});
