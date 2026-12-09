// BANDROOM CONTROL CENTER — Telegram admin bot (webhook mode).
import type { Ctx } from '../ctx';
import { all, one, run } from '../lib/db';
import { safeEqual } from '../lib/crypto';
import { AppError } from '../lib/errors';
import { log } from '../lib/log';
import { adminIds, rootAdminIds } from '../domain/admins';
import * as apps from '../domain/applications';
import { approveRecovery, extendSubscription, issueRecoveryLink, rejectRecovery, revokeAllSessions, setUserBlocked, accessSummary } from '../domain/auth';
import { securityEvent } from '../domain/security';
import { getAll, setSetting, type SettingKey } from '../domain/settings';
import { restoreAttempt } from '../domain/exams';
import { auditStmt } from '../domain/audit';
import { createOp, consumeOp, loadOp } from './ops';
import type { Keyboard } from './api';

const PAGE = 5;
type View = { text: string; kb: Keyboard };
interface TgUpdate {
  update_id: number;
  message?: { message_id: number; text?: string; chat: { id: number; type: string }; from?: { id: number } };
  callback_query?: { id: string; data?: string; from: { id: number }; message?: { message_id: number; chat: { id: number; type: string } } };
}

export function verifyWebhookSecret(ctx: Ctx, header: string | null | undefined) {
  const s = ctx.env.TELEGRAM_WEBHOOK_SECRET;
  return !!s && !!header && safeEqual(header, s);
}

/** Entry point for one Telegram update. Idempotent per update_id. */
export async function handleUpdate(ctx: Ctx, u: TgUpdate): Promise<void> {
  if (typeof u.update_id !== 'number') return;
  const fresh = await run(ctx.db, 'INSERT OR IGNORE INTO tg_updates (update_id,received_at) VALUES (?,?)', u.update_id, ctx.now());
  if (!fresh) return; // duplicate delivery
  const from = u.message?.from?.id ?? u.callback_query?.from.id;
  const chat = u.message?.chat ?? u.callback_query?.message?.chat;
  if (!from || !chat) return;
  const admin = String(from);
  // Every update: admin id from the allow-list AND a private chat with that same admin.
  if (!(await adminIds(ctx)).includes(admin) || chat.type !== 'private' || String(chat.id) !== admin) {
    await securityEvent(ctx, 'UNAUTHORIZED_TELEGRAM', null, { telegram_user: admin, chat_type: chat.type });
    if (u.callback_query) await ctx.tg.answerCallback(u.callback_query.id, 'Нет доступа');
    return;
  }
  try {
    if (u.message) await onMessage(ctx, admin, u.message.text ?? '');
    else if (u.callback_query) await onCallback(ctx, admin, u.callback_query);
  } catch (e) {
    const msg = e instanceof AppError ? e.message : 'Внутренняя ошибка. Действие не выполнено.';
    if (!(e instanceof AppError)) log('error', 'telegram.handler_error', { error: String(e) });
    if (u.callback_query) await ctx.tg.answerCallback(u.callback_query.id, msg.slice(0, 190));
    else await ctx.tg.sendMessage(admin, `⚠️ ${msg}`);
  }
}

async function onMessage(ctx: Ctx, admin: string, text: string) {
  const st = await one<{ awaiting: string | null }>(ctx.db, 'SELECT awaiting FROM tg_admin_state WHERE admin_id=?', admin);
  if (text.startsWith('/')) await setAwaiting(ctx, admin, null);
  if (text === '/start' || text === '/menu') return send(ctx, admin, await mainMenu(ctx, admin));
  if (text.startsWith('/find ')) return send(ctx, admin, await clientSearch(ctx, admin, text.slice(6).trim(), 0));
  if (text === '/health') return send(ctx, admin, await health(ctx, admin));
  if (st?.awaiting && !text.startsWith('/')) {
    const [kind, arg] = st.awaiting.split('|');
    await setAwaiting(ctx, admin, null);
    if (kind === 'search') return send(ctx, admin, await clientSearch(ctx, admin, text.trim(), 0));
    if (kind === 'extend') {
      const days = Number(text.trim());
      await extendSubscription(ctx, arg, days, `tg:${admin}`);
      return send(ctx, admin, await clientCard(ctx, admin, arg, `✅ Продлено на ${days} дн.`));
    }
    if (kind === 'restore') {
      const [attemptId] = [arg];
      await restoreAttempt(ctx, attemptId, text.trim().slice(0, 300), `tg:${admin}`);
      return send(ctx, admin, { text: `✅ Попытка ${attemptId} восстановлена. Причина записана в журнал.`, kb: [[await btn(ctx, admin, '🏠 Меню', 'menu')]] });
    }
    if (kind === 'addadmin') {
      if (!/^\d{3,15}$/.test(text.trim())) return send(ctx, admin, { text: 'Нужен числовой Telegram User ID.', kb: [[await btn(ctx, admin, '🏠 Меню', 'menu')]] });
      return send(ctx, admin, { text: `Добавить администратора ${text.trim()}? Это критическое действие.`, kb: [[await btn(ctx, admin, '✅ Подтвердить', 'addadmin_do', [text.trim()]), await btn(ctx, admin, 'Отмена', 'menu')]] });
    }
  }
  return send(ctx, admin, await mainMenu(ctx, admin));
}

async function onCallback(ctx: Ctx, admin: string, cq: NonNullable<TgUpdate['callback_query']>) {
  const op = cq.data ? await loadOp(ctx, cq.data, admin) : null;
  if (!op) return void ctx.tg.answerCallback(cq.id, 'Кнопка недействительна');
  if ('expired' in op) return void ctx.tg.answerCallback(cq.id, 'Кнопка устарела, откройте меню заново');
  const view = await dispatch(ctx, admin, op.action, op.args, op.id);
  await ctx.tg.answerCallback(cq.id, view.toast);
  if (cq.message) {
    // Update the same message instead of producing duplicates.
    const r = await ctx.tg.editMessage(admin, cq.message.message_id, view.text, view.kb);
    if (!r.ok) await ctx.tg.sendMessage(admin, view.text, view.kb);
  } else await ctx.tg.sendMessage(admin, view.text, view.kb);
}

const actor = (a: string) => `tg:${a}`;
async function btn(ctx: Ctx, admin: string, text: string, action: string, args: string[] = []) {
  return { text, callback_data: await createOp(ctx, admin, action, args) };
}
async function send(ctx: Ctx, admin: string, v: View) { await ctx.tg.sendMessage(admin, v.text, v.kb); }
async function setAwaiting(ctx: Ctx, admin: string, awaiting: string | null) {
  await run(ctx.db, 'INSERT INTO tg_admin_state (admin_id,awaiting,updated_at) VALUES (?,?,?) ON CONFLICT(admin_id) DO UPDATE SET awaiting=excluded.awaiting, updated_at=excluded.updated_at', admin, awaiting, ctx.now());
}
const fmtDate = (ms: number | null) => ms ? new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : '—';

async function dispatch(ctx: Ctx, admin: string, action: string, a: string[], opId: string): Promise<View & { toast?: string }> {
  const back = async (label = '🏠 Меню') => [await btn(ctx, admin, label, 'menu')];
  const confirmOnce = async () => { if (!(await consumeOp(ctx, opId))) throw new AppError('USED', 'Это подтверждение уже использовано', 409); };
  switch (action) {
    case 'menu': return mainMenu(ctx, admin);
    case 'apps': return appList(ctx, admin, a[0] ?? 'new', Number(a[1] ?? 0));
    case 'app': return appCard(ctx, admin, a[0]);
    case 'app_payreq': await apps.requestPayment(ctx, a[0], actor(admin)); return { ...await appCard(ctx, admin, a[0]), toast: 'Ожидаем оплату' };
    case 'app_paid': { const r = await apps.confirmPayment(ctx, a[0], actor(admin)); return { ...await appCard(ctx, admin, a[0]), toast: r.already ? 'Оплата уже подтверждена' : 'Оплата подтверждена' }; }
    case 'app_free_ask': return { text: `Выдать БЕСПЛАТНЫЙ доступ по заявке ${a[0]} без оплаты?`, kb: [[await btn(ctx, admin, '✅ Да, бесплатно', 'app_free', [a[0]]), await btn(ctx, admin, 'Отмена', 'app', [a[0]])]] };
    case 'app_approve':
    case 'app_free': {
      if (action === 'app_free') await confirmOnce();
      const r = await apps.approve(ctx, a[0], actor(admin), { free: action === 'app_free', startMode: (a[1] as 'IMMEDIATE') ?? 'ON_ACTIVATION' });
      const card = await appCard(ctx, admin, a[0]);
      if (r.already) return { ...card, toast: 'Уже одобрено — повторный доступ не создан' };
      const extra = r.activationUrl
        ? `\n\n🔗 Персональная одноразовая ссылка (передайте клиенту лично):\n${r.activationUrl}\n\nСсылка показывается один раз и хранится только в виде хеша.`
        : '\n\nДоступ продлён существующему аккаунту.';
      return { text: card.text + extra, kb: card.kb, toast: 'Одобрено' };
    }
    case 'app_reject': await apps.reject(ctx, a[0], actor(admin)); return appCard(ctx, admin, a[0]);
    case 'app_cancel': await apps.cancel(ctx, a[0], actor(admin)); return appCard(ctx, admin, a[0]);
    case 'app_refund_ask': return { text: `Оформить возврат по заявке ${a[0]}? Доступ по ней будет отозван, история сохранится.`, kb: [[await btn(ctx, admin, '✅ Да, возврат', 'app_refund', [a[0]]), await btn(ctx, admin, 'Отмена', 'app', [a[0]])]] };
    case 'app_refund': await confirmOnce(); await apps.refund(ctx, a[0], actor(admin)); return { ...await appCard(ctx, admin, a[0]), toast: 'Возврат оформлен' };
    case 'clients': return clientSearch(ctx, admin, '', Number(a[0] ?? 0));
    case 'search': await setAwaiting(ctx, admin, 'search'); return { text: '🔎 Отправьте имя клиента или Client ID (например BR-ABC123).', kb: [await back()] };
    case 'client': return clientCard(ctx, admin, a[0]);
    case 'extend': await setAwaiting(ctx, admin, `extend|${a[0]}`); return { text: `На сколько дней продлить доступ ${a[0]}? Отправьте число.`, kb: [await back()] };
    case 'block_ask': return { text: `Заблокировать ${a[0]}? Сессия будет отозвана, прогресс сохранится.`, kb: [[await btn(ctx, admin, '⛔ Да, заблокировать', 'block', [a[0]]), await btn(ctx, admin, 'Отмена', 'client', [a[0]])]] };
    case 'newlink_ask': return { text: `Выдать новую ссылку входа для ${a[0]}? Текущая сессия и старые ссылки перестанут работать.`, kb: [[await btn(ctx, admin, '🔗 Да, выдать', 'newlink', [a[0]]), await btn(ctx, admin, 'Отмена', 'client', [a[0]])]] };
    case 'block': await confirmOnce(); await setUserBlocked(ctx, a[0], true, actor(admin)); return clientCard(ctx, admin, a[0], '⛔ Клиент заблокирован, сессии отозваны');
    case 'unblock': await setUserBlocked(ctx, a[0], false, actor(admin)); return clientCard(ctx, admin, a[0], '✅ Разблокирован');
    case 'revoke': await revokeAllSessions(ctx, a[0], actor(admin)); return clientCard(ctx, admin, a[0], '🔒 Сессия отозвана');
    case 'newlink': { await confirmOnce(); const r = await issueRecoveryLink(ctx, a[0], actor(admin)); return clientCard(ctx, admin, a[0], `🔗 Новая одноразовая ссылка (старые и сессии отозваны):\n${r!.url}`); }
    case 'payments': return paymentsView(ctx, admin, Number(a[0] ?? 0));
    case 'subs': return subsView(ctx, admin);
    case 'exams': return examsView(ctx, admin);
    case 'restore': await setAwaiting(ctx, admin, `restore|${a[0]}`); return { text: `Отправьте причину восстановления попытки ${a[0]} (будет записана в журнал).`, kb: [await back()] };
    case 'courses': return coursesView(ctx, admin);
    case 'course_toggle': {
      const s = await getAll(ctx.db); const set = new Set(s.disabled_courses);
      if (set.has(a[0])) set.delete(a[0]); else set.add(a[0]);
      await setSetting(ctx.db, 'disabled_courses', [...set], ctx.now()); return coursesView(ctx, admin);
    }
    case 'security': return securityView(ctx, admin);
    case 'sec_resolve': await run(ctx.db, 'UPDATE security_events SET resolved=1 WHERE id=?', a[0]); return securityView(ctx, admin);
    case 'revoke_all_ask': return { text: '⚠️ Отозвать ВСЕ активные сессии всех клиентов? Всем придётся восстановить доступ.', kb: [[await btn(ctx, admin, '⚠️ Да, отозвать все', 'revoke_all_2'), await btn(ctx, admin, 'Отмена', 'security')]] };
    case 'revoke_all_2': await confirmOnce(); return { text: 'Последнее подтверждение: отозвать все сессии?', kb: [[await btn(ctx, admin, '🔴 ПОДТВЕРЖДАЮ', 'revoke_all_do'), await btn(ctx, admin, 'Отмена', 'security')]] };
    case 'revoke_all_do': await confirmOnce(); await revokeAllSessions(ctx, null, actor(admin), 'ADMIN_ALL'); return { text: '🔒 Все сессии отозваны.', kb: [await back()] };
    case 'stats': return statsView(ctx, admin);
    case 'support': return supportView(ctx, admin);
    case 'ticket_done': await run(ctx.db, `UPDATE support_tickets SET status='RESOLVED', resolved_at=? WHERE id=?`, ctx.now(), a[0]); return supportView(ctx, admin);
    case 'rec_ok': {
      const r = await approveRecovery(ctx, a[0], actor(admin));
      if (!r) return { text: 'Запрос уже обработан.', kb: [await back()] };
      return { text: `✅ Восстановление одобрено для ${r.userId}.\nСтарые сессии и ссылки отозваны, прогресс и подписка сохранены.\n\n🔗 Новая ссылка (передайте клиенту лично):\n${r.url}`, kb: [await back()] };
    }
    case 'rec_no': await rejectRecovery(ctx, a[0], actor(admin)); return { text: 'Запрос восстановления отклонён.', kb: [await back()] };
    case 'settings': return settingsView(ctx, admin);
    case 'toggle': return toggleSetting(ctx, admin, a[0] as SettingKey, opId);
    case 'toggle_do': await confirmOnce(); { const s = await getAll(ctx.db); await setSetting(ctx.db, a[0] as SettingKey, !s[a[0] as 'ai_enabled'] as never, ctx.now()); await ctx.db.batch([auditStmt(ctx.db, ctx.now(), actor(admin), 'settings.toggle', a[0])]); } return settingsView(ctx, admin);
    case 'addadmin':
      if (!rootAdminIds(ctx).includes(admin)) throw new AppError('FORBIDDEN', 'Только главный администратор', 403);
      await setAwaiting(ctx, admin, 'addadmin'); return { text: 'Отправьте Telegram User ID нового администратора.', kb: [await back()] };
    case 'addadmin_do': {
      if (!rootAdminIds(ctx).includes(admin)) throw new AppError('FORBIDDEN', 'Только главный администратор', 403);
      await confirmOnce(); const s = await getAll(ctx.db);
      await setSetting(ctx.db, 'extra_admin_ids', [...new Set([...s.extra_admin_ids, a[0]])], ctx.now());
      await ctx.db.batch([auditStmt(ctx.db, ctx.now(), actor(admin), 'admin.add', a[0])]);
      return { text: `✅ Администратор ${a[0]} добавлен.`, kb: [await back()] };
    }
    case 'health': return health(ctx, admin);
    default: return { text: 'Неизвестное действие.', kb: [await back()] };
  }
}

async function mainMenu(ctx: Ctx, admin: string): Promise<View> {
  const n = await one<{ c: number }>(ctx.db, `SELECT COUNT(*) c FROM applications WHERE status IN ('PENDING','AWAITING_PAYMENT','PAID')`);
  const b = (t: string, a: string, args: string[] = []) => btn(ctx, admin, t, a, args);
  return {
    text: `🎛 BANDROOM CONTROL CENTER\n\nЗаявок в работе: ${n?.c ?? 0}\nВыберите раздел:`,
    kb: [
      [await b(`🆕 Новые заявки (${n?.c ?? 0})`, 'apps', ['new', '0'])],
      [await b('👤 Клиенты', 'clients', ['0']), await b('💳 Оплаты', 'payments', ['0'])],
      [await b('📅 Подписки', 'subs'), await b('📝 Экзамены', 'exams')],
      [await b('🎓 Курсы', 'courses'), await b('🛡 Безопасность', 'security')],
      [await b('📊 Статистика', 'stats'), await b('💬 Поддержка', 'support')],
      [await b('⚙️ Настройки', 'settings'), await b('🩺 Состояние системы', 'health')],
    ],
  };
}

async function appList(ctx: Ctx, admin: string, filter: string, page: number): Promise<View> {
  const statuses: apps.AppStatus[] | null = filter === 'new' ? ['PENDING', 'AWAITING_PAYMENT', 'PAID'] : null;
  const rows = await apps.listApplications(ctx, statuses, page * PAGE, PAGE + 1);
  const kb: Keyboard = [];
  for (const r of rows.slice(0, PAGE)) kb.push([await btn(ctx, admin, `${r.id} · ${r.name} · ${r.status}`, 'app', [r.id])]);
  kb.push(await pager(ctx, admin, 'apps', [filter], page, rows.length > PAGE));
  kb.push([await btn(ctx, admin, filter === 'new' ? 'Все заявки' : 'Только новые', 'apps', [filter === 'new' ? 'all' : 'new', '0']), await btn(ctx, admin, '🏠 Меню', 'menu')]);
  return { text: rows.length ? `Заявки (${filter === 'new' ? 'в работе' : 'все'}), стр. ${page + 1}` : 'Заявок нет.', kb };
}
async function pager(ctx: Ctx, admin: string, action: string, pre: string[], page: number, hasNext: boolean) {
  const row = [];
  if (page > 0) row.push(await btn(ctx, admin, '◀️', action, [...pre, String(page - 1)]));
  if (hasNext) row.push(await btn(ctx, admin, '▶️', action, [...pre, String(page + 1)]));
  return row;
}

async function appCard(ctx: Ctx, admin: string, id: string): Promise<View> {
  const a = await apps.getApplication(ctx, id);
  if (!a) return { text: 'Заявка не найдена.', kb: [[await btn(ctx, admin, '🏠 Меню', 'menu')]] };
  const pay = await one<{ status: string }>(ctx.db, 'SELECT status FROM payments WHERE application_id=?', id);
  const b = (t: string, act: string, args = [id]) => btn(ctx, admin, t, act, args);
  const kb: Keyboard = [];
  if (a.status === 'PENDING') kb.push([await b('💳 Запросить оплату', 'app_payreq'), await b('🎁 Бесплатный доступ', 'app_free_ask')]);
  if (a.status === 'AWAITING_PAYMENT') kb.push([await b('✅ Оплата получена', 'app_paid')]);
  if (a.status === 'PAID') kb.push([await b('✅ Одобрить (старт при активации)', 'app_approve')], [await b('✅ Одобрить (старт сейчас)', 'app_approve', [id, 'IMMEDIATE'])]);
  if (['PENDING', 'AWAITING_PAYMENT'].includes(a.status)) kb.push([await b('❌ Отклонить', 'app_reject'), await b('🚫 Отменить', 'app_cancel')]);
  if (['PAID', 'ACTIVATION_PENDING', 'ACTIVE'].includes(a.status) && !a.free_grant) kb.push([await b('↩️ Возврат', 'app_refund_ask')]);
  if (a.user_id) kb.push([await b('👤 Клиент', 'client', [a.user_id])]);
  kb.push([await btn(ctx, admin, '⬅️ Заявки', 'apps', ['new', '0']), await btn(ctx, admin, '🏠 Меню', 'menu')]);
  return {
    text: `📄 Заявка ${a.id}\nСтатус: ${a.status}\nИмя: ${a.name}\nКонтакт: ${a.contact}\nЦель: ${a.target_band ?? '—'}\nТариф: ${a.product_id}\nЦена (зафиксирована): ${apps.fmtMoney(a.price_minor, a.currency)}\nСрок: ${a.access_days} дн. · Попыток: ${a.exam_attempts}\nОплата: ${pay?.status ?? '—'}${a.free_grant ? ' (бесплатный доступ)' : ''}\nСоздана: ${fmtDate(a.created_at)}\nОдобрена: ${fmtDate(a.approved_at)} ${a.approved_by ?? ''}\nКомментарий: ${a.comment ?? '—'}`,
    kb,
  };
}

async function clientSearch(ctx: Ctx, admin: string, q: string, page: number): Promise<View> {
  const like = `%${q.replace(/[%_]/g, '')}%`;
  const rows = await all<{ id: string; name: string; status: string }>(ctx.db,
    `SELECT id,name,status FROM users WHERE (?='' OR name LIKE ? OR id = ?) ORDER BY created_at DESC LIMIT ? OFFSET ?`, q, like, q.toUpperCase(), PAGE + 1, page * PAGE);
  const kb: Keyboard = [];
  for (const r of rows.slice(0, PAGE)) kb.push([await btn(ctx, admin, `${r.id} · ${r.name} · ${r.status}`, 'client', [r.id])]);
  if (!q) kb.push(await pager(ctx, admin, 'clients', [], page, rows.length > PAGE));
  kb.push([await btn(ctx, admin, '🔎 Поиск', 'search'), await btn(ctx, admin, '🏠 Меню', 'menu')]);
  return { text: rows.length ? `👤 Клиенты${q ? ` по запросу «${q}»` : ''}` : 'Клиенты не найдены.', kb };
}

async function clientCard(ctx: Ctx, admin: string, id: string, note = ''): Promise<View> {
  const u = await one<{ id: string; name: string; status: string; target_band: number | null; activated_at: number | null }>(ctx.db, 'SELECT * FROM users WHERE id=?', id);
  if (!u) return { text: 'Клиент не найден.', kb: [[await btn(ctx, admin, '🏠 Меню', 'menu')]] };
  const acc = await accessSummary(ctx, id);
  const sess = await one<{ c: number }>(ctx.db, 'SELECT COUNT(*) c FROM sessions WHERE user_id=? AND revoked_at IS NULL', id);
  const ev = await one<{ c: number }>(ctx.db, `SELECT COUNT(*) c FROM security_events WHERE user_id=? AND resolved=0 AND severity!='INFO'`, id);
  const b = (t: string, act: string) => btn(ctx, admin, t, act, [id]);
  return {
    text: `${note ? note + '\n\n' : ''}👤 ${u.name} (${u.id})\nСтатус: ${u.status}\nЦель: ${u.target_band ?? '—'}\nАктивирован: ${fmtDate(u.activated_at)}\nДоступ: ${acc.active ? 'активен до ' + fmtDate(acc.endsAt) : 'нет активной подписки'}\nКурсы: ${acc.courses.join(', ') || '—'}\nПопыток экзамена: ${acc.attemptsLeft}\nАктивная сессия: ${sess?.c ? 'да' : 'нет'}\nОткрытых сигналов безопасности: ${ev?.c ?? 0}`,
    kb: [
      [await b('➕ Продлить', 'extend'), await b('🔒 Отозвать сессию', 'revoke')],
      [await b('🔗 Новая ссылка входа', 'newlink_ask')],
      [u.status === 'BLOCKED' ? await b('✅ Разблокировать', 'unblock') : await b('⛔ Заблокировать', 'block_ask')],
      [await btn(ctx, admin, '⬅️ Клиенты', 'clients', ['0']), await btn(ctx, admin, '🏠 Меню', 'menu')],
    ],
  };
}

async function paymentsView(ctx: Ctx, admin: string, page: number): Promise<View> {
  const rows = await all<{ id: string; application_id: string; amount_minor: number; currency: string; status: string }>(ctx.db,
    'SELECT * FROM payments ORDER BY created_at DESC LIMIT ? OFFSET ?', PAGE + 1, page * PAGE);
  const kb: Keyboard = [];
  for (const p of rows.slice(0, PAGE)) kb.push([await btn(ctx, admin, `${p.id} · ${apps.fmtMoney(p.amount_minor, p.currency)} · ${p.status}`, 'app', [p.application_id])]);
  kb.push(await pager(ctx, admin, 'payments', [], page, rows.length > PAGE));
  kb.push([await btn(ctx, admin, '🏠 Меню', 'menu')]);
  return { text: '💳 Оплаты (ручное подтверждение). Нажмите, чтобы открыть заявку.', kb };
}
async function subsView(ctx: Ctx, admin: string): Promise<View> {
  const now = ctx.now();
  const soon = await all<{ user_id: string; ends_at: number }>(ctx.db, `SELECT user_id, ends_at FROM entitlements WHERE revoked_at IS NULL AND ends_at>? AND ends_at<? ORDER BY ends_at LIMIT 10`, now, now + 7 * 86_400_000);
  const act = await one<{ c: number }>(ctx.db, `SELECT COUNT(DISTINCT user_id) c FROM entitlements WHERE revoked_at IS NULL AND starts_at<=? AND ends_at>?`, now, now);
  const kb: Keyboard = [];
  for (const s of soon) kb.push([await btn(ctx, admin, `${s.user_id} · до ${fmtDate(s.ends_at)}`, 'client', [s.user_id])]);
  kb.push([await btn(ctx, admin, '🏠 Меню', 'menu')]);
  return { text: `📅 Активных подписок: ${act?.c ?? 0}\nИстекают в ближайшие 7 дней: ${soon.length}`, kb };
}
async function examsView(ctx: Ctx, admin: string): Promise<View> {
  const rows = await all<{ id: string; user_id: string; status: string }>(ctx.db, `SELECT id,user_id,status FROM exam_attempts WHERE status IN ('EXPIRED','INVALIDATED','ASSESSMENT_PENDING') ORDER BY updated_at DESC LIMIT 8`);
  const cnt = await all<{ status: string; c: number }>(ctx.db, 'SELECT status, COUNT(*) c FROM exam_attempts GROUP BY status');
  const kb: Keyboard = [];
  for (const r of rows) kb.push([await btn(ctx, admin, `♻️ ${r.id} · ${r.user_id} · ${r.status}`, 'restore', [r.id])]);
  kb.push([await btn(ctx, admin, '🏠 Меню', 'menu')]);
  return { text: `📝 Попытки: ${cnt.map((c) => `${c.status}: ${c.c}`).join(', ') || 'нет'}\nНажмите на попытку, чтобы восстановить её (с указанием причины).`, kb };
}
async function coursesView(ctx: Ctx, admin: string): Promise<View> {
  const { COURSES } = await import('../content/academy');
  const s = await getAll(ctx.db);
  const kb: Keyboard = [];
  for (const c of COURSES) kb.push([await btn(ctx, admin, `${s.disabled_courses.includes(c.id) ? '🔴' : '🟢'} ${c.title}`, 'course_toggle', [c.id])]);
  kb.push([await btn(ctx, admin, '🏠 Меню', 'menu')]);
  return { text: '🎓 Курсы. Нажмите, чтобы временно отключить/включить курс.', kb };
}
async function securityView(ctx: Ctx, admin: string): Promise<View> {
  const ev = await all<{ id: string; user_id: string | null; type: string; created_at: number }>(ctx.db,
    `SELECT id,user_id,type,created_at FROM security_events WHERE resolved=0 AND severity!='INFO' ORDER BY created_at DESC LIMIT 6`);
  const kb: Keyboard = [];
  for (const e of ev) kb.push([await btn(ctx, admin, `✔️ ${e.type} · ${e.user_id ?? '—'}`, 'sec_resolve', [e.id])]);
  kb.push([await btn(ctx, admin, '⚠️ Отозвать все сессии', 'revoke_all_ask')]);
  kb.push([await btn(ctx, admin, '🏠 Меню', 'menu')]);
  return { text: `🛡 Безопасность\nОткрытых сигналов: ${ev.length}${ev.length === 6 ? '+' : ''}\nСигналы — повод проверить ситуацию, а не доказательство нарушения. Нажмите, чтобы отметить как разобранный.`, kb };
}
async function statsView(ctx: Ctx, admin: string): Promise<View> {
  const q = async (sql: string, ...a: unknown[]) => (await one<{ c: number }>(ctx.db, sql, ...a))?.c ?? 0;
  const now = ctx.now();
  return {
    text: `📊 Статистика\nКлиентов: ${await q('SELECT COUNT(*) c FROM users')}\nАктивных подписок: ${await q('SELECT COUNT(DISTINCT user_id) c FROM entitlements WHERE revoked_at IS NULL AND starts_at<=? AND ends_at>?', now, now)}\nЗаявок всего: ${await q('SELECT COUNT(*) c FROM applications')}\nПодтверждённых оплат: ${await q(`SELECT COUNT(*) c FROM payments WHERE status='CONFIRMED'`)}\nЗавершённых экзаменов: ${await q(`SELECT COUNT(*) c FROM exam_attempts WHERE status='COMPLETED'`)}\nЗапросов к AI сегодня: ${await q('SELECT COALESCE(SUM(requests),0) c FROM ai_usage WHERE day=?', new Date(now).toISOString().slice(0, 10))}`,
    kb: [[await btn(ctx, admin, '🏠 Меню', 'menu')]],
  };
}
async function supportView(ctx: Ctx, admin: string): Promise<View> {
  const t = await all<{ id: string; user_id: string; topic: string; message: string; attempt_id: string | null }>(ctx.db, `SELECT * FROM support_tickets WHERE status='OPEN' ORDER BY created_at LIMIT 5`);
  const kb: Keyboard = [];
  for (const x of t) {
    const row = [await btn(ctx, admin, `✔️ Закрыть ${x.id}`, 'ticket_done', [x.id])];
    if (x.attempt_id) row.push(await btn(ctx, admin, '♻️ Попытка', 'restore', [x.attempt_id]));
    kb.push(row);
  }
  kb.push([await btn(ctx, admin, '🏠 Меню', 'menu')]);
  return { text: t.length ? '💬 Открытые обращения:\n\n' + t.map((x) => `${x.id} · ${x.user_id} · ${x.topic}\n${x.message.slice(0, 200)}`).join('\n\n') : '💬 Открытых обращений нет.', kb };
}
const TOGGLES: [SettingKey, string][] = [['applications_open', 'Приём заявок'], ['sales_open', 'Продажи'], ['exams_open', 'Начало новых экзаменов'], ['ai_enabled', 'AI Tutor']];
async function settingsView(ctx: Ctx, admin: string): Promise<View> {
  const s = await getAll(ctx.db);
  const kb: Keyboard = [];
  for (const [k, label] of TOGGLES) kb.push([await btn(ctx, admin, `${s[k] ? '🟢' : '🔴'} ${label}`, 'toggle', [k])]);
  if (rootAdminIds(ctx).includes(admin)) kb.push([await btn(ctx, admin, '👮 Добавить администратора', 'addadmin')]);
  kb.push([await btn(ctx, admin, '🏠 Меню', 'menu')]);
  return { text: `⚙️ Настройки и режим обслуживания\nСсылка активации действует: ${s.activation_ttl_hours} ч\nЛимит AI: ${s.ai_daily_limit}/день, ${s.ai_monthly_limit}/мес\nАктивные экзамены не прерываются при отключении.`, kb };
}
async function toggleSetting(ctx: Ctx, admin: string, key: SettingKey, _opId: string): Promise<View> {
  if (!TOGGLES.some(([k]) => k === key)) throw new AppError('BAD', 'Неизвестная настройка');
  const s = await getAll(ctx.db);
  return { text: `Изменить «${TOGGLES.find(([k]) => k === key)![1]}»: ${s[key] ? 'выключить' : 'включить'}? Это критическая настройка.`,
    kb: [[await btn(ctx, admin, '✅ Подтвердить', 'toggle_do', [key]), await btn(ctx, admin, 'Отмена', 'settings')]] };
}
async function health(ctx: Ctx, admin: string): Promise<View> {
  const t0 = Date.now();
  let dbOk = true; try { await one(ctx.db, 'SELECT 1 x'); } catch { dbOk = false; }
  const ms = Date.now() - t0;
  const ob = await all<{ status: string; c: number }>(ctx.db, 'SELECT status, COUNT(*) c FROM outbox GROUP BY status').catch(() => []);
  const failed = ob.find((o) => o.status === 'FAILED')?.c ?? 0;
  return {
    text: `🩺 Состояние системы\nБаза данных: ${dbOk ? '✅' : '❌'} (${ms} мс)\nОчередь уведомлений: ${ob.map((o) => `${o.status} ${o.c}`).join(', ') || 'пусто'}\n${failed ? '⚠️ Есть недоставленные уведомления' : ''}\nСреда: ${ctx.env.APP_ENV ?? 'development'}\nAI: ${ctx.env.ANTHROPIC_API_KEY ? 'ключ настроен' : 'ключ не настроен'}`,
    kb: [[await btn(ctx, admin, '🔄 Обновить', 'health'), await btn(ctx, admin, '🏠 Меню', 'menu')]],
  };
}
