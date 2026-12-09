import { z } from 'zod';
import type { Ctx } from '../ctx';
import { all, isUniqueViolation, one, run, stmt } from '../lib/db';
import { shortId } from '../lib/crypto';
import { err } from '../lib/errors';
import { log } from '../lib/log';
import { ACADEMIC_01, type ExamContent } from '../content/exam-academic-01';
import { auditStmt } from './audit';
import { activeEntitlements } from './auth';
import { securityEvent } from './security';
import { getSetting } from './settings';
import { assessResponse, type Assessment } from './ai';
import { recordMistake, recordPractice } from './learning';

export const EXAMS: Record<string, { version: number; content: ExamContent }> = { 'academic-01': { version: 1, content: ACADEMIC_01 } };
export const SAVE_GRACE_MS = 30_000;
export type AttemptStatus = 'CREATED' | 'IN_PROGRESS' | 'SUBMITTED' | 'ASSESSMENT_PENDING' | 'COMPLETED' | 'EXPIRED' | 'INVALIDATED';
export interface Attempt { id: string; user_id: string; exam_version_id: string; entitlement_id: string; status: AttemptStatus; answers: string; answers_version: number; started_at: number; deadline_at: number; submitted_at: number | null; result: string | null; updated_at: number }
type Answers = Record<string, { v: string; seq: number }>;

/** Exam versions are immutable rows; an attempt pins the version it started with. */
export async function ensureExamVersion(ctx: Ctx, examId: string) {
  const e = EXAMS[examId];
  if (!e) throw err('NOT_FOUND', 'Экзамен не найден.', 404);
  const id = `${examId}@${e.version}`;
  await run(ctx.db, 'INSERT OR IGNORE INTO exam_versions (id,exam_id,version,title,content,created_at) VALUES (?,?,?,?,?,?)',
    id, examId, e.version, e.content.title, JSON.stringify(e.content), ctx.now());
  return id;
}
async function versionContent(ctx: Ctx, versionId: string): Promise<ExamContent> {
  const r = await one<{ content: string }>(ctx.db, 'SELECT content FROM exam_versions WHERE id=?', versionId);
  if (!r) throw err('NOT_FOUND', 'Версия экзамена не найдена.', 404);
  return JSON.parse(r.content);
}
/** Client-safe view: answer key and explanations are never sent during an attempt. */
export function publicContent(c: ExamContent) { return { title: c.title, durationMin: c.durationMin, sections: c.sections }; }

export async function startOrResume(ctx: Ctx, userId: string, examId: string): Promise<Attempt> {
  const vid = await ensureExamVersion(ctx, examId);
  const open = await one<Attempt>(ctx.db, `SELECT a.* FROM exam_attempts a JOIN exam_versions v ON v.id=a.exam_version_id WHERE a.user_id=? AND v.exam_id=? AND a.status IN ('CREATED','IN_PROGRESS') ORDER BY a.started_at DESC LIMIT 1`, userId, examId);
  if (open) return (await expireIfOverdue(ctx, open)) ?? open;
  if (!(await getSetting(ctx.db, 'exams_open'))) throw err('MAINTENANCE', 'Начало новых экзаменов временно приостановлено. Уже начатые попытки продолжаются.', 503);
  const ent = (await activeEntitlements(ctx, userId)).find((e) => e.exam_attempts_used < e.exam_attempts_total);
  if (!ent) throw err('NO_ATTEMPTS', 'Нет доступных попыток или подписка неактивна.', 402);
  const c = await versionContent(ctx, vid);
  const now = ctx.now();
  const id = shortId('EA', 10);
  try {
    // Insert + consume one attempt atomically. CHECK(used<=total) and the open-attempt unique index protect races.
    await ctx.db.batch([
      stmt(ctx.db, `INSERT INTO exam_attempts (id,user_id,exam_version_id,entitlement_id,status,started_at,deadline_at,updated_at) VALUES (?,?,?,?, 'IN_PROGRESS', ?,?,?)`,
        id, userId, vid, ent.id, now, now + c.durationMin * 60_000, now),
      stmt(ctx.db, 'UPDATE entitlements SET exam_attempts_used=exam_attempts_used+1 WHERE id=?', ent.id),
      auditStmt(ctx.db, now, `user:${userId}`, 'exam.start', id, { version: vid }),
    ]);
  } catch (e) {
    if (isUniqueViolation(e)) { const again = await one<Attempt>(ctx.db, `SELECT * FROM exam_attempts WHERE user_id=? AND exam_version_id=? AND status IN ('CREATED','IN_PROGRESS')`, userId, vid); if (again) return again; }
    if (/CHECK constraint/i.test(String(e))) throw err('NO_ATTEMPTS', 'Нет доступных попыток.', 402);
    throw e;
  }
  return (await one<Attempt>(ctx.db, 'SELECT * FROM exam_attempts WHERE id=?', id))!;
}

export async function getOwnAttempt(ctx: Ctx, userId: string, attemptId: string) {
  const a = await one<Attempt>(ctx.db, 'SELECT * FROM exam_attempts WHERE id=?', attemptId);
  if (!a) throw err('NOT_FOUND', 'Попытка не найдена.', 404);
  if (a.user_id !== userId) { await securityEvent(ctx, 'UNAUTHORIZED_ACCESS', userId, { resource: 'attempt' }); throw err('NOT_FOUND', 'Попытка не найдена.', 404); }
  return (await expireIfOverdue(ctx, a)) ?? a;
}
export async function attemptView(ctx: Ctx, a: Attempt) {
  const c = await versionContent(ctx, a.exam_version_id);
  return { id: a.id, status: a.status, deadlineAt: a.deadline_at, serverNow: ctx.now(), version: a.answers_version, answers: JSON.parse(a.answers) as Answers, exam: publicContent(c) };
}

const patchSchema = z.record(z.string().regex(/^[A-Z]\d{1,2}$/), z.object({ v: z.string().max(12_000), seq: z.number().int().nonnegative() })).refine((o) => Object.keys(o).length <= 60);

/**
 * Autosave. Per-field client sequence numbers make it safe against reordering: a stale request
 * never overwrites a newer value. Whole-row compare-and-set on answers_version handles concurrency.
 */
export async function saveAnswers(ctx: Ctx, userId: string, attemptId: string, rawPatch: unknown) {
  const patch = patchSchema.parse(rawPatch);
  for (let i = 0; i < 5; i++) {
    const a = await getOwnAttempt(ctx, userId, attemptId);
    if (a.status !== 'IN_PROGRESS' && a.submitted_at && a.submitted_at > a.deadline_at) throw err('TIME_UP', 'Время вышло. Попытка отправлена автоматически.', 410);
    if (a.status !== 'IN_PROGRESS') throw err('NOT_IN_PROGRESS', 'Попытка уже завершена.', 409);
    if (ctx.now() > a.deadline_at + SAVE_GRACE_MS) { await submit(ctx, userId, attemptId); throw err('TIME_UP', 'Время вышло. Попытка отправлена автоматически.', 410); }
    const c = await versionContent(ctx, a.exam_version_id);
    const valid = new Set(c.sections.flatMap((s) => [...(s.questions ?? []).map((q) => q.id), ...(s.tasks ?? []).map((t) => t.id)]));
    const cur = JSON.parse(a.answers) as Answers;
    let changed = false;
    for (const [k, val] of Object.entries(patch)) {
      if (!valid.has(k)) continue;
      if (!cur[k] || val.seq > cur[k].seq) { cur[k] = val; changed = true; }
    }
    if (!changed) return { version: a.answers_version, answers: cur };
    const ok = await run(ctx.db, `UPDATE exam_attempts SET answers=?, answers_version=answers_version+1, updated_at=? WHERE id=? AND answers_version=? AND status='IN_PROGRESS'`,
      JSON.stringify(cur), ctx.now(), a.id, a.answers_version);
    if (ok) return { version: a.answers_version + 1, answers: cur };
  }
  throw err('CONFLICT', 'Конфликт сохранения. Повторите.', 409);
}

export function normalizeAnswer(s: string) {
  return s.toLowerCase().replace(/[£$]/g, '').replace(/\s+/g, ' ').replace(/^[\s.,;:!]+|[\s.,;:!]+$/g, '').trim();
}
export function bandFromRaw(raw: number, total: number, skill: 'listening' | 'reading'): number {
  const s = Math.round((raw / total) * 40); // scale abbreviated section to the 40-item format
  const L: [number, number][] = [[39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5], [11, 4], [8, 3.5], [6, 3], [4, 2.5], [1, 1]];
  const R: [number, number][] = [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [1, 1]];
  for (const [min, band] of skill === 'listening' ? L : R) if (s >= min) return band;
  return 0;
}
/** IELTS overall rounding: x.25 rounds up to x.5, x.75 rounds up to the next whole band. */
export function roundOverall(x: number) { return Math.round(x * 2) / 2; }

/** Idempotent submit: the first call grades, later calls return the stored state. */
export async function submit(ctx: Ctx, userId: string, attemptId: string) {
  const a = await one<Attempt>(ctx.db, 'SELECT * FROM exam_attempts WHERE id=? AND user_id=?', attemptId, userId);
  if (!a) throw err('NOT_FOUND', 'Попытка не найдена.', 404);
  const now = ctx.now();
  const won = await run(ctx.db, `UPDATE exam_attempts SET status='SUBMITTED', submitted_at=?, updated_at=? WHERE id=? AND status='IN_PROGRESS'`, now, now, a.id);
  if (!won) return { status: (await one<{ status: string }>(ctx.db, 'SELECT status FROM exam_attempts WHERE id=?', a.id))!.status };
  const c = await versionContent(ctx, a.exam_version_id);
  const answers = JSON.parse(a.answers) as Answers;
  const result: Record<string, unknown> = { disclaimer: 'Это учебная оценка BANDROOM, а не официальный результат IELTS. Секции сокращены; балл пересчитан на 40-вопросный формат приблизительно.' };
  for (const sec of c.sections) {
    if (!sec.questions) continue;
    let raw = 0;
    const items = [];
    for (const q of sec.questions) {
      const given = answers[q.id]?.v ?? '';
      const ok = (c.key[q.id] ?? []).some((k) => normalizeAnswer(k) === normalizeAnswer(given));
      if (ok) raw++;
      items.push({ id: q.id, ok, given, correct: c.key[q.id]?.[0], explain: c.explain[q.id] });
      await recordPractice(ctx, userId, q.topic, sec.id, ok, true);
      if (!ok) await recordMistake(ctx, userId, { skill: sec.id, taskType: q.type, itemKey: `exam:${a.exam_version_id}:${q.id}`, userAnswer: given || '(нет ответа)', correct: c.key[q.id]?.[0] ?? null, explanation: c.explain[q.id] ?? null, topic: q.topic, lessonId: q.lesson ?? null });
    }
    result[sec.id] = { raw, total: sec.questions.length, band: bandFromRaw(raw, sec.questions.length, sec.id as 'listening'), items };
  }
  const needsAi = c.sections.some((s) => s.tasks?.some((t) => (answers[t.id]?.v ?? '').trim().length > 0));
  await run(ctx.db, 'UPDATE exam_attempts SET status=?, result=?, updated_at=? WHERE id=?', needsAi ? 'ASSESSMENT_PENDING' : 'COMPLETED', JSON.stringify(result), ctx.now(), a.id);
  return { status: needsAi ? 'ASSESSMENT_PENDING' : 'COMPLETED' };
}

/** Assess Writing/Speaking with the AI adapter. On invalid output nothing fake is stored; status stays pending. */
export async function runAssessment(ctx: Ctx, attemptId: string) {
  const a = await one<Attempt>(ctx.db, `SELECT * FROM exam_attempts WHERE id=? AND status='ASSESSMENT_PENDING'`, attemptId);
  if (!a) return false;
  const c = await versionContent(ctx, a.exam_version_id);
  const answers = JSON.parse(a.answers) as Answers;
  const result = JSON.parse(a.result ?? '{}');
  try {
    for (const sec of c.sections.filter((s) => s.tasks)) {
      const out: Record<string, Assessment | { skipped: true }> = {};
      for (const t of sec.tasks!) {
        const text = answers[t.id]?.v?.trim() ?? '';
        out[t.id] = text ? await assessResponse(ctx, a.user_id, sec.id as 'writing' | 'speaking', t.id, t.prompt, text) : { skipped: true };
      }
      const bands = Object.values(out).filter((x): x is Assessment => 'band' in x).map((x) => x.band);
      // Task 2 carries twice the weight of Task 1 in IELTS Writing.
      let band: number | null = null;
      if (sec.id === 'writing' && 'band' in out.W1! && 'band' in out.W2!) band = Math.round((((out.W1 as Assessment).band + 2 * (out.W2 as Assessment).band) / 3) * 2) / 2;
      else if (bands.length) band = Math.round((bands.reduce((x, y) => x + y, 0) / bands.length) * 2) / 2;
      result[sec.id] = { tasks: out, band, approximate: true };
    }
    const parts = ['listening', 'reading', 'writing', 'speaking'].map((k) => result[k]?.band).filter((b): b is number => typeof b === 'number');
    if (parts.length === 4) result.overall = roundOverall(parts.reduce((x, y) => x + y, 0) / 4);
    await run(ctx.db, `UPDATE exam_attempts SET status='COMPLETED', result=?, updated_at=? WHERE id=? AND status='ASSESSMENT_PENDING'`, JSON.stringify(result), ctx.now(), a.id);
    return true;
  } catch (e) {
    log('warn', 'assessment.failed', { attempt: a.id, error: String((e as Error).message ?? e).slice(0, 200) });
    result.assessmentError = 'AI-оценка временно недоступна. Мы повторим позже; баллы Listening/Reading уже сохранены.';
    await run(ctx.db, 'UPDATE exam_attempts SET result=?, updated_at=? WHERE id=?', JSON.stringify(result), ctx.now(), a.id);
    return false;
  }
}

async function expireIfOverdue(ctx: Ctx, a: Attempt): Promise<Attempt | null> {
  if (a.status === 'IN_PROGRESS' && ctx.now() > a.deadline_at + SAVE_GRACE_MS) {
    await submit(ctx, a.user_id, a.id);
    return one<Attempt>(ctx.db, 'SELECT * FROM exam_attempts WHERE id=?', a.id);
  }
  return null;
}
/** Cron sweep: auto-submit overdue attempts (server time is authoritative) and retry pending assessments. */
export async function sweepAttempts(ctx: Ctx) {
  const overdue = await all<Attempt>(ctx.db, `SELECT * FROM exam_attempts WHERE status='IN_PROGRESS' AND deadline_at<? LIMIT 50`, ctx.now() - SAVE_GRACE_MS);
  for (const a of overdue) await submit(ctx, a.user_id, a.id);
  const pending = await all<{ id: string }>(ctx.db, `SELECT id FROM exam_attempts WHERE status='ASSESSMENT_PENDING' AND updated_at<? LIMIT 5`, ctx.now() - 5 * 60_000);
  for (const p of pending) await runAssessment(ctx, p.id);
}

/** Admin: technical failure → invalidate the attempt and give the attempt credit back. Reason goes to the audit log. */
export async function restoreAttempt(ctx: Ctx, attemptId: string, reason: string, actor: string) {
  if (reason.length < 3) throw err('REASON', 'Укажите причину.');
  const a = await one<Attempt>(ctx.db, 'SELECT * FROM exam_attempts WHERE id=?', attemptId);
  if (!a) throw err('NOT_FOUND', 'Попытка не найдена.', 404);
  if (a.status === 'ASSESSMENT_PENDING') { await runAssessment(ctx, a.id); return; }
  const now = ctx.now();
  const res = await ctx.db.batch([
    stmt(ctx.db, `UPDATE exam_attempts SET status='INVALIDATED', updated_at=? WHERE id=? AND status NOT IN ('INVALIDATED')`, now, a.id),
    stmt(ctx.db, `UPDATE entitlements SET exam_attempts_used=MAX(exam_attempts_used-1,0) WHERE id=? AND EXISTS (SELECT 1 FROM exam_attempts WHERE id=? AND status='INVALIDATED' AND updated_at=?)`, a.entitlement_id, a.id, now),
    auditStmt(ctx.db, now, actor, 'exam.restore', a.id, { reason, prev: a.status }),
  ]);
  if (!res[0].meta.changes) throw err('ALREADY', 'Попытка уже восстановлена.', 409);
}
