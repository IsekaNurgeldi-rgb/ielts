import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { z } from 'zod';
import type { Ctx, Env } from './ctx';
import { AppError } from './lib/errors';
import { log } from './lib/log';
import { all, one, run } from './lib/db';
import { shortId } from './lib/crypto';
import * as apps from './domain/applications';
import * as auth from './domain/auth';
import * as exams from './domain/exams';
import * as academy from './domain/academy';
import { tutorChat } from './domain/ai';
import { buildPlan, masteryForUser } from './domain/learning';
import { getAll, getSetting } from './domain/settings';
import { notifyAdminsStmts } from './domain/outbox';
import { rateLimit } from './domain/security';
import { handleUpdate, verifyWebhookSecret } from './telegram/bot';
import { LESSONS, publicLesson } from './content/academy';
import { page, STYLE } from './views/layout';
import * as P from './views/pages';
import { CLIENT_JS } from './views/client.gen';

type Vars = { ctx: Ctx; user: auth.User; sessionId: string };
type C = Context<{ Bindings: Env; Variables: Vars }>;
export type CtxFactory = (env: Env, executionCtx?: { waitUntil(p: Promise<unknown>): void }) => Ctx;

const COOKIE = 'br_s';

export function createApp(makeCtx: CtxFactory) {
  const app = new Hono<{ Bindings: Env; Variables: Vars }>();

  // ---- Security headers, timing and context ----
  app.use('*', async (c, next) => {
    const t0 = Date.now();
    let ec: { waitUntil(p: Promise<unknown>): void } | undefined;
    try { ec = c.executionCtx; } catch { ec = undefined; }
    c.set('ctx', makeCtx(c.env, ec));
    await next();
    c.header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    c.header('Referrer-Policy', 'no-referrer');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (c.env.APP_ENV === 'production' || c.env.APP_ENV === 'staging') c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    if (!c.req.path.startsWith('/static/')) c.header('Cache-Control', 'no-store');
    const ms = Date.now() - t0;
    if (c.res.status >= 500 || ms > 1500) log(c.res.status >= 500 ? 'error' : 'warn', 'http.request', { method: c.req.method, path: routePattern(c.req.path), status: c.res.status, ms });
  });

  // CSRF: state-changing API calls must be same-origin JSON with the custom header.
  app.use('*', async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD' && c.req.path !== '/telegram/webhook') {
      // With Referrer-Policy: no-referrer, browsers send "Origin: null" on form posts; then Sec-Fetch-Site decides.
      const origin = c.req.header('origin');
      const site = c.req.header('sec-fetch-site');
      if (origin && origin !== 'null' && hostOf(origin) !== new URL(c.req.url).host) return c.text('Запрос отклонён.', 403);
      if (origin === 'null' && site !== 'same-origin') return c.text('Запрос отклонён.', 403);
      if (site && site !== 'same-origin' && site !== 'none') return c.text('Запрос отклонён.', 403);
    }
    await next();
  });
  app.use('/api/*', async (c, next) => {
    if (c.req.method !== 'GET') {
      if (c.req.header('x-br') !== '1' || !(c.req.header('content-type') ?? '').includes('application/json')) return c.json({ ok: false, error: 'Запрос отклонён.' }, 403);
    }
    await next();
  });

  app.onError((e, c) => {
    if (e instanceof AppError) {
      return c.req.path.startsWith('/api/') ? c.json({ ok: false, code: e.code, error: e.message }, e.status as 400)
        : c.html(page('Ошибка', P.message('Не получилось', e.message, ['/dashboard', 'В кабинет']), { user: c.get('user') }), e.status as 400);
    }
    if (e instanceof z.ZodError) return c.json({ ok: false, code: 'VALIDATION', error: 'Проверьте правильность заполнения полей.' }, 400);
    const dbDown = /D1_ERROR|database/i.test(String(e));
    log('error', dbDown ? 'db.error' : 'http.unhandled', { path: routePattern(c.req.path), error: String((e as Error).message ?? e).slice(0, 300) });
    const msg = dbDown ? 'Сервис временно недоступен. Ваши данные не потеряны — попробуйте через минуту.' : 'Внутренняя ошибка. Попробуйте ещё раз.';
    return c.req.path.startsWith('/api/') ? c.json({ ok: false, code: 'INTERNAL', error: msg }, 503) : c.html(page('Ошибка', P.message('Временная ошибка', msg)), 503);
  });

  // ---- Static ----
  app.get('/static/app.js', (c) => c.body(CLIENT_JS, 200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=300' }));
  app.get('/static/style.css', (c) => c.body(STYLE, 200, { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'public, max-age=300' }));
  app.get('/healthz', async (c) => { await one(c.get('ctx').db, 'SELECT 1 x'); return c.json({ ok: true }); });
  app.get('/robots.txt', (c) => c.text('User-agent: *\nDisallow: /activate\nDisallow: /api/\nDisallow: /dashboard\n'));

  // ---- Public pages ----
  app.get('/', async (c) => { const ctx = c.get('ctx'); return c.html(page('IELTS подготовка', P.home(await apps.listProducts(ctx), await getSetting(ctx.db, 'applications_open')))); });
  app.get('/apply', async (c) => c.html(page('Заявка', P.apply(await apps.listProducts(c.get('ctx'))))));
  app.get('/apply/done', (c) => c.html(page('Заявка отправлена', P.applyDone((c.req.query('id') ?? '').replace(/[^A-Z0-9]/g, '')))));
  app.get('/activate', (c) => c.html(page('Активация', P.activate(), { noindex: true })));
  app.get('/recover', (c) => c.html(page('Восстановление доступа', P.recover())));
  app.get('/privacy', (c) => c.html(page('Конфиденциальность', P.privacy())));

  // ---- Public API ----
  app.get('/api/products', async (c) => c.json(await apps.listProducts(c.get('ctx'))));
  app.post('/api/applications', async (c) => {
    const ctx = c.get('ctx');
    const body = await c.req.json();
    if (body.target_band === '') delete body.target_band;
    const input = apps.applicationInput.parse(body);
    if (!(await rateLimit(ctx, `apply:${c.req.header('cf-connecting-ip') ?? 'local'}`, 5, 3600_000))) return c.json({ ok: false, error: 'Слишком много заявок. Попробуйте позже.' }, 429);
    const r = await apps.createApplication(ctx, input);
    kickOutbox(c);
    return c.json({ ok: true, id: r.id });
  });
  app.post('/api/activate/inspect', async (c) => {
    const { token } = z.object({ token: z.string().min(20).max(100) }).parse(await c.req.json());
    return c.json(await auth.inspectToken(c.get('ctx'), token));
  });
  app.post('/api/activate', async (c) => {
    const { token, contact } = z.object({ token: z.string().min(20).max(100), contact: z.string().min(3).max(120) }).parse(await c.req.json());
    const r = await auth.activate(c.get('ctx'), token, contact);
    await setSession(c, r.sessionToken);
    kickOutbox(c);
    return c.json({ ok: true });
  });
  app.post('/api/recovery', async (c) => {
    const b = z.object({ client_id: z.string().min(3).max(20), contact: z.string().min(3).max(120), reason: z.string().max(300).optional() }).parse(await c.req.json());
    await auth.requestRecovery(c.get('ctx'), b.client_id, b.contact, b.reason ?? '', c.req.header('cf-connecting-ip') ?? 'local');
    kickOutbox(c);
    return c.json({ ok: true, message: 'Если данные совпадают с заявкой, запрос передан администратору. Ожидайте новую ссылку.' });
  });

  // ---- Telegram webhook ----
  app.post('/telegram/webhook', async (c) => {
    const ctx = c.get('ctx');
    if (!verifyWebhookSecret(ctx, c.req.header('x-telegram-bot-api-secret-token'))) return c.text('forbidden', 403);
    const update = await c.req.json();
    await handleUpdate(ctx, update);
    kickOutbox(c);
    return c.text('ok');
  });

  // ---- Authenticated area ----
  const requireAuth = async (c: C, next: () => Promise<void>) => {
    const ctx = c.get('ctx');
    const r = await auth.authenticate(ctx, getCookie(c, COOKIE));
    if (!r) {
      if (getCookie(c, COOKIE)) deleteCookie(c, COOKIE, { path: '/' });
      if (c.req.path.startsWith('/api/')) return c.json({ ok: false, code: 'UNAUTHENTICATED', error: 'Сессия завершена. Восстановите доступ.' }, 401);
      return c.html(page('Вход', P.message('Нужен вход', 'Сессия не найдена или завершена (например, вход выполнен в другом браузере). Используйте персональную ссылку или восстановите доступ.', ['/recover', 'Восстановить доступ'])), 401);
    }
    if (r.rotatedToken) await setSession(c, r.rotatedToken);
    c.set('user', r.user); c.set('sessionId', r.sessionId);
    await next();
  };
  for (const p of ['/dashboard', '/exams', '/exams/*', '/attempt/*', '/results/*', '/academy', '/academy/*', '/notebook', '/tutor', '/logout']) app.use(p, requireAuth);
  app.use('/api/attempts/*', requireAuth); app.use('/api/exams/*', requireAuth); app.use('/api/lessons/*', requireAuth);
  for (const p of ['/api/tutor', '/api/support', '/api/profile', '/api/vocab', '/api/me']) app.use(p, requireAuth);

  const U = (c: C) => ({ name: c.get('user').name });

  app.get('/dashboard', async (c) => {
    const ctx = c.get('ctx'); const u = c.get('user');
    const [access, results, plan, mastery, errors, vocab, aiCount] = await Promise.all([
      auth.accessSummary(ctx, u.id),
      all<{ id: string; submitted_at: number | null; status: string; result: string | null }>(ctx.db, `SELECT id, submitted_at, status, result FROM exam_attempts WHERE user_id=? AND status NOT IN ('CREATED','IN_PROGRESS') ORDER BY started_at DESC LIMIT 10`, u.id),
      buildPlan(ctx, u.id), masteryForUser(ctx, u.id),
      one<{ c: number }>(ctx.db, 'SELECT COUNT(*) c FROM error_notebook WHERE user_id=? AND fixed=0', u.id),
      all<{ word: string; note: string | null }>(ctx.db, 'SELECT word, note FROM vocabulary WHERE user_id=? ORDER BY created_at DESC LIMIT 50', u.id),
      one<{ c: number }>(ctx.db, 'SELECT COUNT(*) c FROM ai_messages WHERE user_id=?', u.id),
    ]);
    return c.html(page('Кабинет', P.dashboard({ user: u, access, results, plan, mastery, errors: errors?.c ?? 0, vocab, aiCount: aiCount?.c ?? 0 }), { user: U(c) }));
  });
  app.get('/api/me', async (c) => {
    const ctx = c.get('ctx'); const u = c.get('user');
    return c.json({ id: u.id, name: u.name, target_band: u.target_band, access: await auth.accessSummary(ctx, u.id), plan: await buildPlan(ctx, u.id) });
  });
  app.post('/api/profile', async (c) => {
    const b = z.object({ target_band: z.coerce.number().min(4).max(9).multipleOf(0.5), weekly_minutes: z.coerce.number().int().min(30).max(3000) }).parse(await c.req.json());
    await run(c.get('ctx').db, 'UPDATE users SET target_band=?, weekly_minutes=? WHERE id=?', b.target_band, b.weekly_minutes, c.get('user').id);
    return c.json({ ok: true, message: 'Сохранено. Обновите страницу, чтобы увидеть новый план.' });
  });
  app.post('/api/vocab', async (c) => {
    const b = z.object({ word: z.string().trim().min(1).max(80), note: z.string().max(300).optional() }).parse(await c.req.json());
    const ctx = c.get('ctx');
    await run(ctx.db, 'INSERT INTO vocabulary (id,user_id,word,note,created_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id,word) DO UPDATE SET note=excluded.note', shortId('VO', 12), c.get('user').id, b.word, b.note ?? null, ctx.now());
    return c.json({ ok: true, message: 'Добавлено в словарь.' });
  });
  app.post('/api/support', async (c) => {
    const b = z.object({ topic: z.string().trim().min(2).max(80), message: z.string().trim().min(2).max(2000), attempt_id: z.string().max(20).optional() }).parse(await c.req.json());
    const ctx = c.get('ctx'); const u = c.get('user'); const id = shortId('TK', 8);
    if (!(await rateLimit(ctx, `support:${u.id}`, 10, 86_400_000))) return c.json({ ok: false, error: 'Слишком много обращений за сутки.' }, 429);
    if (b.attempt_id) await exams.getOwnAttempt(ctx, u.id, b.attempt_id);
    await ctx.db.batch([
      ctx.db.prepare(`INSERT INTO support_tickets (id,user_id,topic,message,attempt_id,status,created_at) VALUES (?,?,?,?,?,'OPEN',?)`).bind(id, u.id, b.topic, b.message, b.attempt_id ?? null, ctx.now()),
      ...await notifyAdminsStmts(ctx, `ticket:${id}`, { text: `💬 Обращение ${id} от ${u.name} (${u.id})\nТема: ${b.topic}\n${b.message.slice(0, 500)}`, buttons: [[{ text: 'Поддержка', op: 'support' }]] }),
    ]);
    kickOutbox(c);
    return c.json({ ok: true, message: `Обращение ${id} отправлено.` });
  });
  app.post('/logout', async (c) => { await auth.logout(c.get('ctx'), c.get('sessionId')); deleteCookie(c, COOKIE, { path: '/' }); return c.redirect('/'); });

  // ---- Exams ----
  app.get('/exams', async (c) => { const a = await auth.accessSummary(c.get('ctx'), c.get('user').id); return c.html(page('Экзамены', P.examsList(a.attemptsLeft, a.active), { user: U(c) })); });
  app.get('/exams/:examId', (c) => c.redirect('/exams'));
  app.post('/exams/:examId/start', async (c) => {
    const a = await exams.startOrResume(c.get('ctx'), c.get('user').id, c.req.param('examId'));
    return c.redirect(a.status === 'IN_PROGRESS' ? `/attempt/${a.id}` : `/results/${a.id}`, 303);
  });
  app.post('/api/exams/:examId/start', async (c) => { const a = await exams.startOrResume(c.get('ctx'), c.get('user').id, c.req.param('examId')); return c.json({ ok: true, id: a.id, status: a.status }); });
  app.get('/attempt/:id', async (c) => { await exams.getOwnAttempt(c.get('ctx'), c.get('user').id, c.req.param('id')); return c.html(page('Экзамен', P.attempt(c.req.param('id')), { user: U(c) })); });
  app.get('/api/attempts/:id', async (c) => {
    const ctx = c.get('ctx'); const a = await exams.getOwnAttempt(ctx, c.get('user').id, c.req.param('id'));
    return c.json(await exams.attemptView(ctx, a));
  });
  app.put('/api/attempts/:id/answers', async (c) => c.json({ ok: true, ...await exams.saveAnswers(c.get('ctx'), c.get('user').id, c.req.param('id'), await c.req.json()) }));
  app.post('/api/attempts/:id/submit', async (c) => {
    const ctx = c.get('ctx');
    await exams.getOwnAttempt(ctx, c.get('user').id, c.req.param('id'));
    const r = await exams.submit(ctx, c.get('user').id, c.req.param('id'));
    if (r.status === 'ASSESSMENT_PENDING') background(c, exams.runAssessment(ctx, c.req.param('id')));
    return c.json({ ok: true, ...r });
  });
  app.get('/results/:id', async (c) => {
    const a = await exams.getOwnAttempt(c.get('ctx'), c.get('user').id, c.req.param('id'));
    if (a.status === 'IN_PROGRESS') return c.redirect(`/attempt/${a.id}`);
    return c.html(page('Результат', P.results(a), { user: U(c) }));
  });

  // ---- Academy ----
  app.get('/academy', async (c) => {
    const ctx = c.get('ctx'); const u = c.get('user');
    const acc = await auth.accessSummary(ctx, u.id);
    const done = new Set((await all<{ lesson_id: string }>(ctx.db, 'SELECT lesson_id FROM lesson_progress WHERE user_id=? AND completed_at IS NOT NULL', u.id)).map((r) => r.lesson_id));
    return c.html(page('Academy', P.academy(acc.active ? acc.courses : [], (await getAll(ctx.db)).disabled_courses, done), { user: U(c) }));
  });
  app.get('/academy/:course/:lesson', async (c) => {
    const ctx = c.get('ctx'); const u = c.get('user');
    await academy.assertCourseAccess(ctx, u.id, c.req.param('course'));
    const l = academy.findLesson(c.req.param('course'), c.req.param('lesson'));
    return c.html(page(l.title, P.lesson(publicLesson(l) as never, await academy.lessonStatus(ctx, u.id, l.id)), { user: U(c) }));
  });
  app.post('/api/lessons/:course/:lesson/:block/:item', async (c) => {
    const block = c.req.param('block');
    if (block !== 'guided' && block !== 'independent') return c.json({ ok: false, error: 'Неверный блок.' }, 400);
    const { answer } = z.object({ answer: z.string().max(200) }).parse(await c.req.json());
    return c.json({ ok: true, ...await academy.answerItem(c.get('ctx'), c.get('user').id, c.req.param('course'), c.req.param('lesson'), block, c.req.param('item'), answer) });
  });
  app.post('/api/lessons/:course/:lesson/check', async (c) => {
    const { answers } = z.object({ answers: z.record(z.string().max(20), z.string().max(200)) }).parse(await c.req.json());
    return c.json({ ok: true, ...await academy.submitCheck(c.get('ctx'), c.get('user').id, c.req.param('course'), c.req.param('lesson'), answers) });
  });

  // ---- Notebook, tutor ----
  app.get('/notebook', async (c) => {
    const rows = await all<Parameters<typeof P.notebook>[0][number]>(c.get('ctx').db, 'SELECT * FROM error_notebook WHERE user_id=? ORDER BY fixed, updated_at DESC LIMIT 300', c.get('user').id);
    return c.html(page('Журнал ошибок', P.notebook(rows), { user: U(c) }));
  });
  app.get('/tutor', async (c) => {
    const ctx = c.get('ctx');
    const msgs = (await all<{ role: string; content: string }>(ctx.db, 'SELECT role, content FROM ai_messages WHERE user_id=? ORDER BY created_at DESC LIMIT 40', c.get('user').id)).reverse();
    return c.html(page('AI Tutor', P.tutor(msgs, await getSetting(ctx.db, 'ai_enabled')), { user: U(c) }));
  });
  app.post('/api/tutor', async (c) => {
    const ctx = c.get('ctx'); const u = c.get('user');
    const acc = await auth.accessSummary(ctx, u.id);
    if (!acc.active) return c.json({ ok: false, error: 'Подписка неактивна.' }, 402);
    const { message } = z.object({ message: z.string().min(1).max(4000) }).parse(await c.req.json());
    return c.json({ ok: true, ...await tutorChat(ctx, u.id, message) });
  });

  app.notFound((c) => c.req.path.startsWith('/api/') ? c.json({ ok: false, error: 'Не найдено.' }, 404) : c.html(page('Не найдено', P.message('Страница не найдена', 'Проверьте адрес.', ['/', 'На главную'])), 404));
  return app;
}

function hostOf(u: string) { try { return new URL(u).host; } catch { return '\u0000invalid'; } }
function routePattern(p: string) { return p.replace(/\/(EA|AP|BR-)[A-Z0-9]+/g, '/:id'); }

async function setSession(c: C, token: string) {
  const days = await getSetting(c.get('ctx').db, 'session_days');
  setCookie(c, COOKIE, token, { httpOnly: true, secure: c.env.APP_ENV !== 'development' && c.env.APP_ENV !== 'test', sameSite: 'Lax', path: '/', maxAge: days * 86400 });
}
function background(c: C, p: Promise<unknown>) {
  const safe = p.catch((e) => log('error', 'background.failed', { error: String(e) }));
  try { c.executionCtx.waitUntil(safe); } catch { /* node/test: promise runs detached */ }
}
function kickOutbox(c: C) {
  // Deliver soon without blocking the response; cron retries anything that fails.
  background(c, import('./domain/outbox').then((m) => m.processOutbox(c.get('ctx'), 10)));
}

export { LESSONS };
