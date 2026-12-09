import { describe, it, expect } from 'vitest';
import { setup, paidUser, ADMIN } from './helpers';
import * as apps from '../src/domain/applications';
import { processOutbox } from '../src/domain/outbox';
import { one, all, run } from '../src/lib/db';
import { setSetting } from '../src/domain/settings';

describe('application state machine', () => {
  it('allows only valid transitions', () => {
    expect(apps.canTransition('PENDING', 'AWAITING_PAYMENT')).toBe(true);
    expect(apps.canTransition('PENDING', 'ACTIVE')).toBe(false);
    expect(apps.canTransition('REJECTED', 'PAID')).toBe(false);
    expect(apps.canTransition('PAID', 'APPROVED')).toBe(true);
  });

  it('creates application with price snapshot; price change does not affect it', async () => {
    const t = setup();
    const r = await t.req('POST', '/api/applications', { name: 'Aru', contact: 'Aru@Example.com', product_id: 'full-60', consent: true, target_band: '7' });
    expect(r.status).toBe(200);
    await run(t.ctx.db, `UPDATE products SET price_minor=999 WHERE id='full-60'`);
    const a = await apps.getApplication(t.ctx, r.json.id);
    expect(a!.price_minor).toBe(3500000);
    expect(a!.contact).toBe('aru@example.com');
    expect(a!.status).toBe('PENDING');
  });

  it('rejects approval before payment and rejects invalid transitions', async () => {
    const t = setup();
    const { id } = await apps.createApplication(t.ctx, { name: 'A B', contact: 'a@b.cc', product_id: 'full-60', consent: true });
    await expect(apps.approve(t.ctx, id, 'tg:1')).rejects.toThrow(/Оплата не подтверждена/);
    await apps.reject(t.ctx, id, 'tg:1');
    await expect(apps.requestPayment(t.ctx, id, 'tg:1')).rejects.toThrow(/недопустим/);
  });

  it('double payment confirmation and double approval create exactly one account and one entitlement', async () => {
    const t = setup();
    const { id } = await apps.createApplication(t.ctx, { name: 'A B', contact: 'x@y.zz', product_id: 'full-60', consent: true });
    await apps.requestPayment(t.ctx, id, 'tg:1');
    await apps.confirmPayment(t.ctx, id, 'tg:1');
    expect((await apps.confirmPayment(t.ctx, id, 'tg:1')).already).toBe(true);
    const [r1, r2] = await Promise.all([apps.approve(t.ctx, id, 'tg:1'), apps.approve(t.ctx, id, 'tg:1')]);
    const r3 = await apps.approve(t.ctx, id, 'tg:1');
    expect([r1.already, r2.already].filter((x) => !x).length).toBe(1);
    expect(r3.already).toBe(true);
    expect((await one<{ c: number }>(t.ctx.db, 'SELECT COUNT(*) c FROM users'))!.c).toBe(1);
    expect((await one<{ c: number }>(t.ctx.db, 'SELECT COUNT(*) c FROM entitlements'))!.c).toBe(1);
    expect((await one<{ c: number }>(t.ctx.db, 'SELECT COUNT(*) c FROM activation_tokens'))!.c).toBe(1);
    expect((await apps.getApplication(t.ctx, id))!.status).toBe('ACTIVATION_PENDING');
  });

  it('free grant is a separate explicit action', async () => {
    const t = setup();
    const { id } = await apps.createApplication(t.ctx, { name: 'A B', contact: 'f@y.zz', product_id: 'start-30', consent: true });
    const r = await apps.approve(t.ctx, id, 'tg:1', { free: true });
    expect(r.activationUrl).toMatch(/#t=/);
    expect((await apps.getApplication(t.ctx, id))!.free_grant).toBe(1);
  });

  it('refund revokes rights but keeps history', async () => {
    const t = setup();
    const u = await paidUser(t);
    await apps.refund(t.ctx, u.appId, 'tg:1');
    const e = await one<{ revoked_at: number }>(t.ctx.db, 'SELECT revoked_at FROM entitlements WHERE application_id=?', u.appId);
    expect(e!.revoked_at).toBeTruthy();
    expect((await one<{ status: string }>(t.ctx.db, 'SELECT status FROM payments WHERE application_id=?', u.appId))!.status).toBe('REFUNDED');
    expect((await one<{ c: number }>(t.ctx.db, 'SELECT COUNT(*) c FROM audit_log WHERE target=?', u.appId))!.c).toBeGreaterThan(3);
  });

  it('maintenance: applications closed returns clear error', async () => {
    const t = setup();
    await setSetting(t.ctx.db, 'applications_open', false, 0);
    const r = await t.req('POST', '/api/applications', { name: 'Aru', contact: 'a@b.cc', product_id: 'full-60', consent: true });
    expect(r.status).toBe(503);
    expect(r.json.error).toMatch(/временно/);
  });

  it('validation errors do not leak internals', async () => {
    const t = setup();
    const r = await t.req('POST', '/api/applications', { name: 'A', contact: '', product_id: 'full-60' });
    expect(r.status).toBe(400);
    expect(r.json.code).toBe('VALIDATION');
  });
});

describe('transactional outbox', () => {
  it('application is saved even when Telegram is down; delivered later; no duplicates; bounded retries', async () => {
    const t = setup();
    t.tg.down = true;
    const r = await t.req('POST', '/api/applications', { name: 'Aru', contact: 'a@b.cc', product_id: 'full-60', consent: true });
    expect(r.status).toBe(200);
    await new Promise((res) => setTimeout(res, 20));
    expect(await apps.getApplication(t.ctx, r.json.id)).toBeTruthy();
    const row = await one<{ status: string; attempts: number }>(t.ctx.db, 'SELECT status, attempts FROM outbox');
    expect(row!.status).toBe('PENDING');
    t.tg.down = false;
    t.advance(10 * 60_000);
    const res = await processOutbox(t.ctx);
    expect(res.sent).toBe(1);
    expect(t.tg.sent.filter((s) => s.text.includes(r.json.id)).length).toBe(1);
    expect((await processOutbox(t.ctx)).sent).toBe(0);
    expect(t.tg.sent[0].chatId).toBe(ADMIN);
  });

  it('gives up after MAX_ATTEMPTS', async () => {
    const t = setup();
    t.tg.down = true;
    await apps.createApplication(t.ctx, { name: 'Aru', contact: 'a@b.cc', product_id: 'full-60', consent: true });
    for (let i = 0; i < 20; i++) { t.advance(7 * 3600_000); await processOutbox(t.ctx); }
    const row = await one<{ status: string; attempts: number }>(t.ctx.db, 'SELECT status, attempts FROM outbox');
    expect(row!.status).toBe('FAILED');
    expect(row!.attempts).toBe(8);
  });

  it('dedup key prevents duplicate notifications', async () => {
    const t = setup();
    const { enqueueStmt } = await import('../src/domain/outbox');
    await t.ctx.db.batch([enqueueStmt(t.ctx.db, 1, '111', 'k1', { text: 'a' }), enqueueStmt(t.ctx.db, 1, '111', 'k1', { text: 'a' })]);
    expect((await all(t.ctx.db, 'SELECT * FROM outbox')).length).toBe(1);
  });
});
