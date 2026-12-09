import { describe, it, expect } from 'vitest';
import { setup, ADMIN } from './helpers';
import { one, all } from '../src/lib/db';
import * as apps from '../src/domain/applications';
import { getSetting } from '../src/domain/settings';
import { HttpTelegramApi } from '../src/telegram/api';

let uid = 1000;
const msg = (text: string, from = ADMIN, chatType = 'private') => ({ update_id: ++uid, message: { message_id: 1, text, chat: { id: Number(from), type: chatType }, from: { id: Number(from) } } });
const cb = (data: string, from = ADMIN) => ({ update_id: ++uid, callback_query: { id: 'cq' + uid, data, from: { id: Number(from) }, message: { message_id: 55, chat: { id: Number(from), type: 'private' } } } });
const hook = (t: any, body: unknown, secret = 'whsecret-123') => t.req('POST', '/telegram/webhook', body, undefined, { 'x-telegram-bot-api-secret-token': secret });
const findBtn = (kb: any, re: RegExp) => kb.flat().find((b: any) => re.test(b.text))?.callback_data;

describe('telegram admin bot', () => {
  it('rejects webhook without valid secret', async () => {
    const t = setup();
    expect((await hook(t, msg('/start'), 'wrong')).status).toBe(403);
    expect((await t.req('POST', '/telegram/webhook', msg('/start'))).status).toBe(403);
    expect(t.tg.sent.length).toBe(0);
  });

  it('/start shows BANDROOM CONTROL CENTER with Russian buttons; callback_data is opaque and short', async () => {
    const t = setup();
    await hook(t, msg('/start'));
    const m = t.tg.sent.at(-1)!;
    expect(m.text).toContain('BANDROOM CONTROL CENTER');
    const labels = m.kb!.flat().map((b) => b.text).join(' ');
    for (const w of ['Новые заявки', 'Клиенты', 'Оплаты', 'Подписки', 'Экзамены', 'Курсы', 'Безопасность', 'Статистика', 'Поддержка', 'Настройки', 'Состояние системы']) expect(labels).toContain(w);
    for (const b of m.kb!.flat()) { expect(b.callback_data.length).toBeLessThanOrEqual(64); expect(b.callback_data).toMatch(/^o[A-Z0-9]+$/); }
  });

  it('unauthorized user and group chats are ignored and logged', async () => {
    const t = setup();
    await hook(t, msg('/start', '999'));
    await hook(t, msg('/start', ADMIN, 'group'));
    await new Promise((r) => setTimeout(r, 20));
    expect(t.tg.sent.some((s) => s.chatId === '999' || s.text.includes('CONTROL CENTER'))).toBe(false);
    // admin gets at most one rate-limited security alert
    expect(t.tg.sent.filter((s) => s.text.includes('Безопасность')).length).toBe(1);
    const ev = await all<{ type: string }>(t.ctx.db, 'SELECT type FROM security_events');
    expect(ev.filter((e) => e.type === 'UNAUTHORIZED_TELEGRAM').length).toBe(2);
  });

  it('unauthorized user pressing an admin button (stolen callback id) is refused', async () => {
    const t = setup();
    await hook(t, msg('/start'));
    const data = t.tg.sent.at(-1)!.kb![0][0].callback_data;
    await hook(t, cb(data, '999'));
    expect(t.tg.answers.at(-1)!.text).toBe('Нет доступа');
    expect(t.tg.edits.length).toBe(0);
  });

  it('duplicate update_id is processed once', async () => {
    const t = setup();
    const u = msg('/start');
    await hook(t, u); await hook(t, u);
    expect(t.tg.sent.length).toBe(1);
  });

  it('full flow via buttons: new application → request payment → paid → approve (edits same message, link shown once)', async () => {
    const t = setup();
    const { id } = await apps.createApplication(t.ctx, { name: 'Dana', contact: 'dana@x.kz', product_id: 'full-60', consent: true });
    await hook(t, msg('/start'));
    await hook(t, cb(findBtn(t.tg.sent.at(-1)!.kb, /Новые заявки/)));
    await hook(t, cb(findBtn(t.tg.edits.at(-1)!.kb, new RegExp(id))));
    expect(t.tg.edits.at(-1)!.text).toContain('Цена (зафиксирована)');
    await hook(t, cb(findBtn(t.tg.edits.at(-1)!.kb, /Запросить оплату/)));
    await hook(t, cb(findBtn(t.tg.edits.at(-1)!.kb, /Оплата получена/)));
    const approveBtn = findBtn(t.tg.edits.at(-1)!.kb, /старт при активации/);
    await hook(t, cb(approveBtn));
    expect(t.tg.edits.at(-1)!.text).toMatch(/https:\/\/br\.test\/activate#t=/);
    await hook(t, cb(approveBtn)); // double click
    expect(t.tg.answers.at(-1)!.text).toMatch(/Уже одобрено/);
    expect((await one<{ c: number }>(t.ctx.db, 'SELECT COUNT(*) c FROM users'))!.c).toBe(1);
    expect(t.tg.edits.every((e) => e.messageId === 55)).toBe(true);
    const audit = await all<{ actor: string }>(t.ctx.db, `SELECT actor FROM audit_log WHERE target=?`, id);
    expect(audit.some((a) => a.actor === `tg:${ADMIN}`)).toBe(true);
  });

  it('client search by name and ID', async () => {
    const t = setup();
    const { id } = await apps.createApplication(t.ctx, { name: 'Aigerim', contact: 'ai@x.kz', product_id: 'full-60', consent: true });
    const r = await apps.approve(t.ctx, id, 'tg:1', { free: true });
    await hook(t, msg('/find Aiger'));
    expect(t.tg.sent.at(-1)!.kb!.flat().some((b) => b.text.includes(r.userId))).toBe(true);
    await hook(t, msg(`/find ${r.userId.toLowerCase()}`));
    expect(t.tg.sent.at(-1)!.kb!.flat().some((b) => b.text.includes('Aigerim'))).toBe(true);
  });

  it('critical setting change requires confirmation; confirmation is single-use', async () => {
    const t = setup();
    await hook(t, msg('/start'));
    await hook(t, cb(findBtn(t.tg.sent.at(-1)!.kb, /Настройки/)));
    await hook(t, cb(findBtn(t.tg.edits.at(-1)!.kb, /AI Tutor/)));
    expect(await getSetting(t.ctx.db, 'ai_enabled')).toBe(true);
    const confirm = findBtn(t.tg.edits.at(-1)!.kb, /Подтвердить/);
    await hook(t, cb(confirm));
    expect(await getSetting(t.ctx.db, 'ai_enabled')).toBe(false);
    await hook(t, cb(confirm));
    expect(await getSetting(t.ctx.db, 'ai_enabled')).toBe(false);
  });

  it('revoke-all requires two confirmations', async () => {
    const t = setup();
    await hook(t, msg('/start'));
    await hook(t, cb(findBtn(t.tg.sent.at(-1)!.kb, /Безопасность/)));
    await hook(t, cb(findBtn(t.tg.edits.at(-1)!.kb, /Отозвать все/)));
    await hook(t, cb(findBtn(t.tg.edits.at(-1)!.kb, /Да, отозвать/)));
    expect(t.tg.edits.at(-1)!.text).toMatch(/Последнее подтверждение/);
    await hook(t, cb(findBtn(t.tg.edits.at(-1)!.kb, /ПОДТВЕРЖДАЮ/)));
    expect(t.tg.edits.at(-1)!.text).toMatch(/Все сессии отозваны/);
  });

  it('extra admin can be added only by a root admin with confirmation', async () => {
    const t = setup();
    await hook(t, msg('/start'));
    await hook(t, cb(findBtn(t.tg.sent.at(-1)!.kb, /Настройки/)));
    await hook(t, cb(findBtn(t.tg.edits.at(-1)!.kb, /Добавить администратора/)));
    await hook(t, msg('222333'));
    await hook(t, cb(findBtn(t.tg.sent.at(-1)!.kb, /Подтвердить/)));
    expect(await getSetting(t.ctx.db, 'extra_admin_ids')).toEqual(['222333']);
    await hook(t, msg('/start', '222333'));
    expect(t.tg.sent.at(-1)!.chatId).toBe('222333');
    expect(t.tg.sent.at(-1)!.kb!.flat().map((b) => b.text).join()).not.toContain('Добавить администратора');
  });

  it('expired callback is refused', async () => {
    const t = setup();
    await hook(t, msg('/start'));
    const d = t.tg.sent.at(-1)!.kb![0][0].callback_data;
    t.advance(25 * 3600_000);
    await hook(t, cb(d));
    expect(t.tg.answers.at(-1)!.text).toMatch(/устарела/);
  });
});

describe('telegram HTTP client', () => {
  it('handles 429 with retry_after and never logs the bot token', async () => {
    const f = (async () => new Response(JSON.stringify({ ok: false, description: 'Too Many', parameters: { retry_after: 7 } }), { status: 429 })) as unknown as typeof fetch;
    const r = await new HttpTelegramApi('123:SECRET', f).sendMessage('1', 'x');
    expect(r.ok).toBe(false); expect(r.retryAfterMs).toBe(7000);
    const f2 = (async () => { throw new Error('connect failed https://api.telegram.org/bot123:SECRET/sendMessage'); }) as unknown as typeof fetch;
    const { logSink } = await import('../src/lib/log');
    await new HttpTelegramApi('123:SECRET', f2).sendMessage('1', 'x');
    expect(logSink.lines.join('\n')).not.toContain('SECRET');
  });
});
