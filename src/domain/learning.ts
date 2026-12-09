import type { Ctx } from '../ctx';
import { DAY } from '../ctx';
import { all, one, run } from '../lib/db';
import { shortId } from '../lib/crypto';
import { getAll } from './settings';
import { LESSONS, topicLesson } from '../content/academy';

export async function recordPractice(ctx: Ctx, userId: string, topic: string, skill: string, correct: boolean, isCheck = false) {
  await run(ctx.db, 'INSERT INTO practice_results (id,user_id,topic,skill,correct,is_check,created_at) VALUES (?,?,?,?,?,?,?)',
    shortId('PR', 12), userId, topic, skill, correct ? 1 : 0, isCheck ? 1 : 0, ctx.now());
}

export interface Mistake { skill: string; taskType: string; itemKey: string; userAnswer: string; correct: string | null; explanation: string | null; topic: string; lessonId: string | null }
export async function recordMistake(ctx: Ctx, userId: string, m: Mistake) {
  const now = ctx.now();
  await run(ctx.db, `INSERT INTO error_notebook (id,user_id,skill,task_type,item_key,user_answer,correct_answer,explanation,topic,lesson_id,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(user_id,item_key) DO UPDATE SET repeat_count=repeat_count+1, user_answer=excluded.user_answer, fixed=0, updated_at=excluded.updated_at`,
    shortId('EN', 12), userId, m.skill, m.taskType, m.itemKey, m.userAnswer.slice(0, 500), m.correct, m.explanation, m.topic, m.lessonId ?? topicLesson(m.topic), now, now);
}
export async function markFixed(ctx: Ctx, userId: string, itemKey: string) {
  await run(ctx.db, 'UPDATE error_notebook SET fixed=1, updated_at=? WHERE user_id=? AND item_key=?', ctx.now(), userId, itemKey);
}

export type MasteryStatus = 'NOT_STARTED' | 'LEARNING' | 'PRACTISING' | 'NEEDS_REVIEW' | 'MASTERED';
export interface Mastery { topic: string; status: MasteryStatus; attempts: number; accuracy: number; reason: string }

/** Mastery from multiple signals — never from a single correct answer. Internal metric, not an IELTS band. */
export function computeMastery(rows: { correct: number; is_check: number; created_at: number }[], openErrors: number, now: number,
  cfg: { mastery_min_items: number; mastery_threshold: number; review_after_days: number }, topic: string): Mastery {
  const n = rows.length;
  if (!n) return { topic, status: 'NOT_STARTED', attempts: 0, accuracy: 0, reason: 'Тема ещё не начата.' };
  const recent = rows.slice(-10);
  const acc = recent.reduce((s, r) => s + r.correct, 0) / recent.length;
  const checks = rows.filter((r) => r.is_check);
  const checkAcc = checks.length ? checks.slice(-5).reduce((s, r) => s + r.correct, 0) / Math.min(5, checks.length) : 0;
  const last = rows[n - 1].created_at;
  const stale = now - last > cfg.review_after_days * DAY;
  const base = { topic, attempts: n, accuracy: Math.round(acc * 100) / 100 };
  if (n < Math.ceil(cfg.mastery_min_items / 2)) return { ...base, status: 'LEARNING', reason: `Выполнено ${n} заданий — нужно больше практики для надёжной оценки.` };
  if (openErrors >= 3) return { ...base, status: 'NEEDS_REVIEW', reason: `Повторяющиеся ошибки по теме (${openErrors} неисправленных).` };
  if (stale && acc >= cfg.mastery_threshold) return { ...base, status: 'NEEDS_REVIEW', reason: `Последняя практика была более ${cfg.review_after_days} дней назад — пора повторить.` };
  if (n >= cfg.mastery_min_items && acc >= cfg.mastery_threshold && checks.length >= 2 && checkAcc >= cfg.mastery_threshold)
    return { ...base, status: 'MASTERED', reason: `Точность ${Math.round(acc * 100)}% на последних заданиях и пройдены контрольные упражнения.` };
  if (acc < 0.5 && n >= cfg.mastery_min_items) return { ...base, status: 'NEEDS_REVIEW', reason: `Точность ${Math.round(acc * 100)}% — ниже 50%, рекомендуем вернуться к теории.` };
  return { ...base, status: 'PRACTISING', reason: `Точность ${Math.round(acc * 100)}%. Для освоения: ≥${Math.round(cfg.mastery_threshold * 100)}% и минимум 2 контрольных задания.` };
}

export async function masteryForUser(ctx: Ctx, userId: string): Promise<Mastery[]> {
  const cfg = await getAll(ctx.db);
  const rows = await all<{ topic: string; correct: number; is_check: number; created_at: number }>(ctx.db,
    'SELECT topic,correct,is_check,created_at FROM practice_results WHERE user_id=? ORDER BY created_at', userId);
  const errs = await all<{ topic: string; c: number }>(ctx.db, 'SELECT topic, SUM(repeat_count) c FROM error_notebook WHERE user_id=? AND fixed=0 GROUP BY topic', userId);
  const byTopic = new Map<string, typeof rows>();
  for (const r of rows) byTopic.set(r.topic, [...(byTopic.get(r.topic) ?? []), r]);
  return [...byTopic.entries()].map(([t, rs]) => computeMastery(rs, errs.find((e) => e.topic === t)?.c ?? 0, ctx.now(), cfg, t));
}

export interface PlanItem { kind: 'diagnostic' | 'lesson' | 'review' | 'exam' | 'checkpoint'; title: string; why: string; href: string; minutes: number }

/** Adaptive plan from real data only. With too little data it proposes a diagnostic instead of inventing weaknesses. */
export async function buildPlan(ctx: Ctx, userId: string): Promise<{ items: PlanItem[]; skillBands: Record<string, number | null>; note: string }> {
  const user = await one<{ target_band: number | null; weekly_minutes: number }>(ctx.db, 'SELECT target_band, weekly_minutes FROM users WHERE id=?', userId);
  const last = await one<{ result: string }>(ctx.db, `SELECT result FROM exam_attempts WHERE user_id=? AND status IN ('COMPLETED','ASSESSMENT_PENDING') ORDER BY submitted_at DESC LIMIT 1`, userId);
  const res = last ? JSON.parse(last.result) : null;
  const skillBands: Record<string, number | null> = {};
  for (const s of ['listening', 'reading', 'writing', 'speaking']) skillBands[s] = typeof res?.[s]?.band === 'number' ? res[s].band : null;
  const mastery = await masteryForUser(ctx, userId);
  const done = new Set((await all<{ lesson_id: string }>(ctx.db, 'SELECT lesson_id FROM lesson_progress WHERE user_id=? AND completed_at IS NOT NULL', userId)).map((r) => r.lesson_id));
  const items: PlanItem[] = [];
  const budget = user?.weekly_minutes ?? 180;
  if (!res && mastery.length === 0) {
    items.push({ kind: 'diagnostic', title: 'Диагностика: пробный экзамен BANDROOM Academic Mock 01', why: 'Данных о вашем уровне пока нет. Диагностика покажет реальные слабые места — без неё рекомендации были бы догадками.', href: '/exams/academic-01', minutes: 120 });
    for (const l of LESSONS.filter((l) => !done.has(l.id)).slice(0, 2)) items.push({ kind: 'lesson', title: l.title, why: 'Базовый урок, полезный перед диагностикой.', href: `/academy/${l.course}/${l.id}`, minutes: l.minutes });
    return { items, skillBands, note: 'План станет персональным после первой диагностики.' };
  }
  const target = user?.target_band ?? 6.5;
  const gaps = Object.entries(skillBands).filter(([, b]) => b !== null).map(([s, b]) => ({ s, gap: target - (b as number) })).sort((a, b) => b.gap - a.gap);
  for (const m of mastery.filter((m) => m.status === 'NEEDS_REVIEW')) {
    const lid = topicLesson(m.topic);
    items.push({ kind: 'review', title: `Повторение: ${topicTitle(m.topic)}`, why: m.reason, href: lid ? `/academy/${LESSONS.find((l) => l.id === lid)!.course}/${lid}` : '/notebook', minutes: 20 });
  }
  for (const g of gaps.filter((g) => g.gap > 0)) {
    const l = LESSONS.find((l) => l.course === g.s && !done.has(l.id));
    if (l) items.push({ kind: 'lesson', title: l.title, why: `${cap(g.s)}: последний результат ${skillBands[g.s]} при цели ${target}.`, href: `/academy/${l.course}/${l.id}`, minutes: l.minutes });
  }
  const openErr = await one<{ c: number }>(ctx.db, 'SELECT COUNT(*) c FROM error_notebook WHERE user_id=? AND fixed=0', userId);
  if (openErr?.c) items.push({ kind: 'review', title: `Разбор ошибок (${openErr.c})`, why: 'Неисправленные ошибки из журнала — повторная практика закрепляет навык.', href: '/notebook', minutes: 15 });
  if (items.length < 2) for (const l of LESSONS.filter((l) => !done.has(l.id)).slice(0, 2)) items.push({ kind: 'lesson', title: l.title, why: 'Следующий непройденный урок.', href: `/academy/${l.course}/${l.id}`, minutes: l.minutes });
  items.push({ kind: 'checkpoint', title: 'Контрольная точка: повторный пробный экзамен', why: 'Повторная диагностика после изучения тем покажет, изменилось ли что-то. Результат не гарантирован.', href: '/exams', minutes: 120 });
  let total = 0;
  const fitted = items.filter((i) => { total += i.minutes; return total <= budget || i.kind !== 'lesson'; });
  return { items: fitted, skillBands, note: `Учебное время в неделю: ${budget} мин. Цель: ${target}. План обновляется после каждого значимого результата.` };
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export function topicTitle(t: string) {
  const m: Record<string, string> = { 'listening.numbers': 'числа и время в Listening', 'listening.detail': 'детали в Listening', 'listening.spelling': 'написание имён', 'listening.distractors': 'дистракторы в Listening',
    'reading.tfng': 'True/False/Not Given', 'reading.matching': 'поиск информации по абзацам', 'reading.detail': 'точные детали в Reading', 'reading.main_idea': 'главная мысль текста',
    'writing.task2_structure': 'структура эссе Task 2', 'speaking.part2_structure': 'структура ответа Speaking Part 2', 'grammar.articles': 'артикли', 'vocab.collocations': 'коллокации' };
  return m[t] ?? t;
}
