import type { Ctx } from '../ctx';
import { one, run } from '../lib/db';
import { err } from '../lib/errors';
import { LESSONS, PASS_SCORE, type Item } from '../content/academy';
import { normalizeAnswer } from './exams';
import { markFixed, recordMistake, recordPractice } from './learning';
import { getSetting } from './settings';
import { securityEvent } from './security';
import { accessSummary } from './auth';

export async function assertCourseAccess(ctx: Ctx, userId: string, courseId: string) {
  if ((await getSetting(ctx.db, 'disabled_courses')).includes(courseId)) throw err('COURSE_DISABLED', 'Курс временно недоступен (технические работы).', 503);
  const acc = await accessSummary(ctx, userId);
  if (!acc.active) throw err('NO_SUBSCRIPTION', 'Подписка неактивна. Продлите доступ, чтобы продолжить. Ваш прогресс сохранён.', 402);
  if (!acc.courses.includes(courseId)) { await securityEvent(ctx, 'UNAUTHORIZED_ACCESS', userId, { resource: `course:${courseId}` }); throw err('NOT_PURCHASED', 'Этот курс не входит в ваш тариф.', 403); }
}
export function findLesson(course: string, id: string) {
  const l = LESSONS.find((x) => x.id === id && x.course === course);
  if (!l) throw err('NOT_FOUND', 'Урок не найден.', 404);
  return l;
}

/** Grade one practice item server-side and record it. */
export async function answerItem(ctx: Ctx, userId: string, course: string, lessonId: string, block: 'guided' | 'independent', itemId: string, answer: string) {
  await assertCourseAccess(ctx, userId, course);
  const l = findLesson(course, lessonId);
  const item = l[block].find((i) => i.id === itemId);
  if (!item) throw err('NOT_FOUND', 'Задание не найдено.', 404);
  const ok = check(item, answer);
  await recordPractice(ctx, userId, item.topic, l.course, ok, false);
  const key = `lesson:${l.id}:${block}:${item.id}`;
  if (!ok) await recordMistake(ctx, userId, { skill: l.course, taskType: block, itemKey: key, userAnswer: answer, correct: item.answer[0], explanation: item.explain, topic: item.topic, lessonId: l.id });
  else await markFixed(ctx, userId, key);
  return { correct: ok, explain: item.explain, answer: item.answer[0] };
}

/** Check quiz: completion requires ≥ PASS_SCORE. Opening a page never completes a lesson. */
export async function submitCheck(ctx: Ctx, userId: string, course: string, lessonId: string, answers: Record<string, string>) {
  await assertCourseAccess(ctx, userId, course);
  const l = findLesson(course, lessonId);
  let correct = 0;
  const items = [];
  for (const it of l.check) {
    const given = String(answers[it.id] ?? '');
    const ok = check(it, given);
    if (ok) correct++;
    items.push({ id: it.id, correct: ok, answer: it.answer[0], explain: it.explain });
    await recordPractice(ctx, userId, it.topic, l.course, ok, true);
    const key = `lesson:${l.id}:check:${it.id}`;
    if (!ok) await recordMistake(ctx, userId, { skill: l.course, taskType: 'check', itemKey: key, userAnswer: given || '(нет ответа)', correct: it.answer[0], explanation: it.explain, topic: it.topic, lessonId: l.id });
    else await markFixed(ctx, userId, key);
  }
  const score = correct / l.check.length;
  const passed = score >= PASS_SCORE;
  const now = ctx.now();
  await run(ctx.db, `INSERT INTO lesson_progress (user_id,lesson_id,best_score,completed_at,updated_at) VALUES (?,?,?,?,?)
    ON CONFLICT(user_id,lesson_id) DO UPDATE SET best_score=MAX(best_score,excluded.best_score), completed_at=COALESCE(completed_at,excluded.completed_at), updated_at=excluded.updated_at`,
    userId, l.id, score, passed ? now : null, now);
  return { score, passed, items, next: l.next };
}
export async function lessonStatus(ctx: Ctx, userId: string, lessonId: string) {
  return one<{ best_score: number; completed_at: number | null }>(ctx.db, 'SELECT best_score, completed_at FROM lesson_progress WHERE user_id=? AND lesson_id=?', userId, lessonId);
}
function check(item: Item, answer: string) { return item.answer.some((a) => normalizeAnswer(a) === normalizeAnswer(answer)); }
