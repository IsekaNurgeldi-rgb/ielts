// Regression tests for findings of the independent security review (see docs/SECURITY_REPORT.md).
import { describe, it, expect } from 'vitest';
import { setup, paidUser, loggedIn, ADMIN } from './helpers';
import { one } from '../src/lib/db';
import * as apps from '../src/domain/applications';
import { accessSummary } from '../src/domain/auth';

const DAY = 86_400_000;
let uid = 9000;
const hook = (t: any, body: unknown) => t.req('POST', '/telegram/webhook', body, undefined, { 'x-telegram-bot-api-secret-token': 'whsecret-123' });
const cb = (data: string) => ({ update_id: ++uid, callback_query: { id: 'q' + uid, data, from: { id: Number(ADMIN) }, message: { message_id: 7, chat: { id: Number(ADMIN), type: 'private' } } } });

describe('security review regressions', () => {
  it('SR-1: refunding a plan also removes its time from a stacked renewal', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const { id } = await apps.createApplication(t.ctx, { name: 'Test Student', contact: u.contact, product_id: 'start-30', consent: true });
    await apps.requestPayment(t.ctx, id, 'tg:1'); await apps.confirmPayment(t.ctx, id, 'tg:1'); await apps.approve(t.ctx, id, 'tg:1');
    expect((await accessSummary(t.ctx, u.userId)).endsAt).toBe(t.ctx.now() + 90 * DAY);
    await apps.refund(t.ctx, u.appId, 'tg:1');
    expect((await accessSummary(t.ctx, u.userId)).endsAt).toBe(t.ctx.now() + 30 * DAY);
  });

  it('SR-2: an application with someone else\'s contact cannot take over a pending (not activated) account', async () => {
    const t = setup();
    const victim = await paidUser(t, 'victim@x.kz');
    const attacker = await paidUser(t, 'victim@x.kz');
    expect(attacker.userId).not.toBe(victim.userId);
    // victim's own link still works
    const r = await t.req('POST', '/api/activate', { token: victim.token, contact: 'victim@x.kz' });
    expect(r.status).toBe(200);
  });

  it('SR-3: public application endpoint is rate limited per IP', async () => {
    const t = setup();
    const body = { name: 'Spam Bot', contact: 's@s.ss', product_id: 'full-60', consent: true };
    const codes = [];
    for (let i = 0; i < 7; i++) codes.push((await t.req('POST', '/api/applications', body, undefined, { 'cf-connecting-ip': '5.5.5.5' })).status);
    expect(codes.filter((c) => c === 429).length).toBe(2);
    expect((await t.req('POST', '/api/applications', body, undefined, { 'cf-connecting-ip': '6.6.6.6' })).status).toBe(200);
  });

  it('SR-4: free grant needs a confirmation that cannot be replayed', async () => {
    const t = setup();
    const { id } = await apps.createApplication(t.ctx, { name: 'Free Test', contact: 'fr@x.kz', product_id: 'full-60', consent: true });
    const { createOp } = await import('../src/telegram/ops');
    await hook(t, cb(await createOp(t.ctx, ADMIN, 'app_free_ask', [id])));
    expect(t.tg.edits.at(-1)!.text).toMatch(/БЕСПЛАТНЫЙ/);
    expect((await apps.getApplication(t.ctx, id))!.status).toBe('PENDING');
    const yes = t.tg.edits.at(-1)!.kb!.flat().find((b) => /Да/.test(b.text))!.callback_data;
    await hook(t, cb(yes));
    expect((await apps.getApplication(t.ctx, id))!.status).toBe('ACTIVATION_PENDING');
    await hook(t, cb(yes));
    expect(t.tg.answers.at(-1)!.text).toMatch(/уже использовано/);
  });

  it('SR-6: cross-site form POST to non-API routes is rejected', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const r = await t.req('POST', '/exams/academic-01/start', undefined, u.cookie, { 'sec-fetch-site': 'same-site' });
    expect(r.status).toBe(403);
    expect((await one<{ c: number }>(t.ctx.db, 'SELECT COUNT(*) c FROM exam_attempts'))!.c).toBe(0);
  });
});

describe('CSRF edge cases', () => {
  it('form POST with Origin: null is accepted only when Sec-Fetch-Site is same-origin; malformed Origin → 403, not 500', async () => {
    const t = setup();
    const u = await loggedIn(t);
    expect((await t.req('POST', '/exams/academic-01/start', undefined, u.cookie, { origin: 'null', 'sec-fetch-site': 'same-origin' })).status).toBe(303);
    expect((await t.req('POST', '/logout', undefined, u.cookie, { origin: 'null' })).status).toBe(403);
    expect((await t.req('POST', '/logout', undefined, u.cookie, { origin: '%%%' })).status).toBe(403);
  });
});
