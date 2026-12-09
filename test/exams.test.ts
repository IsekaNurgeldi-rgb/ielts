import { describe, it, expect } from 'vitest';
import { setup, loggedIn, GOOD_WRITING, GOOD_SPEAKING } from './helpers';
import { one, all } from '../src/lib/db';
import * as exams from '../src/domain/exams';
import { setSetting } from '../src/domain/settings';
import { EXAMS } from '../src/domain/exams';

const start = (t: any, cookie: string) => t.req('POST', '/api/exams/academic-01/start', {}, cookie);

describe('exam attempts', () => {
  it('reopening the exam resumes the same attempt and does not consume another', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const a = await start(t, u.cookie); const b = await start(t, u.cookie);
    expect(a.json.id).toBe(b.json.id);
    expect((await one<{ exam_attempts_used: number }>(t.ctx.db, 'SELECT exam_attempts_used FROM entitlements'))!.exam_attempts_used).toBe(1);
  });

  it('answer key is never sent to the client during an attempt', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const a = await start(t, u.cookie);
    const r = await t.req('GET', `/api/attempts/${a.json.id}`, undefined, u.cookie);
    expect(r.text).not.toContain('okafor');
    expect(r.text).not.toContain('"key"');
    expect(r.text).not.toContain('freight trains run at night'); // explanation text
  });

  it('autosave: stale request arriving after a newer one cannot overwrite', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const id = (await start(t, u.cookie)).json.id;
    await t.req('PUT', `/api/attempts/${id}/answers`, { L1: { v: 'new', seq: 20 } }, u.cookie);
    const r = await t.req('PUT', `/api/attempts/${id}/answers`, { L1: { v: 'old', seq: 10 }, L2: { v: '35', seq: 11 } }, u.cookie);
    expect(r.json.answers.L1.v).toBe('new');
    expect(r.json.answers.L2.v).toBe('35');
  });

  it('autosave: concurrent saves of different fields all persist (CAS retry)', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const id = (await start(t, u.cookie)).json.id;
    await Promise.all(['L1', 'L2', 'L3', 'L4'].map((k, i) => t.req('PUT', `/api/attempts/${id}/answers`, { [k]: { v: 'x' + i, seq: i + 1 } }, u.cookie)));
    const a = await one<{ answers: string }>(t.ctx.db, 'SELECT answers FROM exam_attempts');
    expect(Object.keys(JSON.parse(a!.answers)).sort()).toEqual(['L1', 'L2', 'L3', 'L4']);
  });

  it('server time is authoritative: saves after deadline are rejected and the attempt is auto-submitted', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const id = (await start(t, u.cookie)).json.id;
    t.advance(121 * 60_000);
    const r = await t.req('PUT', `/api/attempts/${id}/answers`, { L1: { v: '7.15', seq: 1 } }, u.cookie);
    expect(r.status).toBe(410);
    expect((await one<{ status: string }>(t.ctx.db, 'SELECT status FROM exam_attempts'))!.status).toBe('COMPLETED');
  });

  it('double submit grades once', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const id = (await start(t, u.cookie)).json.id;
    await t.req('PUT', `/api/attempts/${id}/answers`, { L1: { v: '7:15', seq: 1 }, L5: { v: 'Okafor', seq: 2 }, R9: { v: 'NOT GIVEN', seq: 3 } }, u.cookie);
    const [a, b] = await Promise.all([t.req('POST', `/api/attempts/${id}/submit`, {}, u.cookie), t.req('POST', `/api/attempts/${id}/submit`, {}, u.cookie)]);
    expect(a.status).toBe(200); expect(b.status).toBe(200);
    const r = JSON.parse((await one<{ result: string }>(t.ctx.db, 'SELECT result FROM exam_attempts'))!.result);
    expect(r.listening.raw).toBe(2);
    expect(r.reading.raw).toBe(1);
    const practice = await one<{ c: number }>(t.ctx.db, 'SELECT COUNT(*) c FROM practice_results');
    expect(practice!.c).toBe(23); // one record per question, not doubled
    const errs = await one<{ c: number }>(t.ctx.db, 'SELECT COUNT(*) c FROM error_notebook');
    expect(errs!.c).toBe(20);
  });

  it('another user cannot open my attempt or result', async () => {
    const t = setup();
    const a = await loggedIn(t, 'a@a.aa');
    const b = await loggedIn(t, 'b@b.bb');
    const id = (await start(t, a.cookie)).json.id;
    expect((await t.req('GET', `/api/attempts/${id}`, undefined, b.cookie)).status).toBe(404);
    expect((await t.req('GET', `/results/${id}`, undefined, b.cookie)).status).toBe(404);
    expect((await t.req('PUT', `/api/attempts/${id}/answers`, { L1: { v: 'x', seq: 1 } }, b.cookie)).status).toBe(404);
    expect((await all<{ type: string }>(t.ctx.db, 'SELECT type FROM security_events')).map((e) => e.type)).toContain('UNAUTHORIZED_ACCESS');
  });

  it('exam updated during attempt: running attempt keeps its pinned version', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const id = (await start(t, u.cookie)).json.id;
    const orig = EXAMS['academic-01'];
    EXAMS['academic-01'] = { version: 2, content: { ...orig.content, title: 'CHANGED', key: { ...orig.content.key, L1: ['zzz'] } } };
    try {
      await t.req('PUT', `/api/attempts/${id}/answers`, { L1: { v: '7.15', seq: 1 } }, u.cookie);
      const v = await t.req('GET', `/api/attempts/${id}`, undefined, u.cookie);
      expect(v.json.exam.title).toBe('BANDROOM Academic Mock 01');
      await t.req('POST', `/api/attempts/${id}/submit`, {}, u.cookie);
      const r = JSON.parse((await one<{ result: string }>(t.ctx.db, 'SELECT result FROM exam_attempts'))!.result);
      expect(r.listening.raw).toBe(1);
    } finally { EXAMS['academic-01'] = orig; }
  });

  it('attempt limits are enforced atomically', async () => {
    const t = setup();
    const u = await loggedIn(t, 'm@m.mm', 'start-30'); // 1 attempt
    const id = (await start(t, u.cookie)).json.id;
    await t.req('POST', `/api/attempts/${id}/submit`, {}, u.cookie);
    const r = await start(t, u.cookie);
    expect(r.status).toBe(402);
  });

  it('maintenance: new exams blocked, active attempt continues', async () => {
    const t = setup();
    const u = await loggedIn(t);
    const id = (await start(t, u.cookie)).json.id;
    await setSetting(t.ctx.db, 'exams_open', false, 0);
    expect((await t.req('PUT', `/api/attempts/${id}/answers`, { L1: { v: 'a', seq: 1 } }, u.cookie)).status).toBe(200);
    expect((await start(t, u.cookie)).json.id).toBe(id);
    await t.req('POST', `/api/attempts/${id}/submit`, {}, u.cookie);
    expect((await start(t, u.cookie)).status).toBe(503);
  });

  it('admin restore gives the attempt credit back and logs the reason', async () => {
    const t = setup();
    const u = await loggedIn(t, 'r@r.rr', 'start-30');
    const id = (await start(t, u.cookie)).json.id;
    await exams.restoreAttempt(t.ctx, id, 'сбой браузера', 'tg:111');
    expect((await one<{ exam_attempts_used: number }>(t.ctx.db, 'SELECT exam_attempts_used FROM entitlements'))!.exam_attempts_used).toBe(0);
    expect((await one<{ detail: string }>(t.ctx.db, `SELECT detail FROM audit_log WHERE action='exam.restore'`))!.detail).toContain('сбой браузера');
    await expect(exams.restoreAttempt(t.ctx, id, 'again', 'tg:111')).rejects.toThrow();
  });
});

describe('writing/speaking assessment', () => {
  async function submitted(t: any) {
    const u = await loggedIn(t);
    const id = (await start(t, u.cookie)).json.id;
    await t.req('PUT', `/api/attempts/${id}/answers`, { W1: { v: 'The table shows...', seq: 1 }, W2: { v: 'Universities...', seq: 2 }, S1: { v: 'I prefer mornings', seq: 3 } }, u.cookie);
    t.ai.replies = ['not json', 'still not json']; // AI returns invalid JSON → no fake score
    await t.req('POST', `/api/attempts/${id}/submit`, {}, u.cookie);
    await new Promise((r) => setTimeout(r, 30));
    return { u, id };
  }
  it('invalid AI JSON: bounded retry, no fake score, status stays pending', async () => {
    const t = setup();
    const { id } = await submitted(t);
    const a = await one<{ status: string; result: string }>(t.ctx.db, 'SELECT status, result FROM exam_attempts WHERE id=?', id);
    expect(a!.status).toBe('ASSESSMENT_PENDING');
    expect(JSON.parse(a!.result).writing).toBeUndefined();
    expect(t.ai.calls).toBe(2);
  });
  it('valid AI JSON → COMPLETED, speaking pronunciation marked not assessed', async () => {
    const t = setup();
    const { id } = await submitted(t);
    t.ai.replies = [GOOD_WRITING, GOOD_WRITING, GOOD_SPEAKING];
    expect(await exams.runAssessment(t.ctx, id)).toBe(true);
    const r = JSON.parse((await one<{ result: string }>(t.ctx.db, 'SELECT result FROM exam_attempts WHERE id=?', id))!.result);
    expect(r.writing.band).toBe(6);
    expect(r.speaking.tasks.S1.pronunciation).toBe('NOT_ASSESSED');
    expect(r.speaking.tasks.S1.calibrated).toBe(false);
  });
  it('AI provider down → clear error stored, L/R kept', async () => {
    const t = setup();
    const { id } = await submitted(t);
    t.ai.replies = [new Error('503'), new Error('503')];
    expect(await exams.runAssessment(t.ctx, id)).toBe(false);
    const r = JSON.parse((await one<{ result: string }>(t.ctx.db, 'SELECT result FROM exam_attempts WHERE id=?', id))!.result);
    expect(r.assessmentError).toBeTruthy();
    expect(r.listening).toBeTruthy();
  });
});

describe('scoring helpers', () => {
  it('band conversion and overall rounding', () => {
    expect(exams.bandFromRaw(10, 10, 'listening')).toBe(9);
    expect(exams.bandFromRaw(0, 10, 'listening')).toBe(0);
    expect(exams.roundOverall(6.25)).toBe(6.5);
    expect(exams.roundOverall(6.75)).toBe(7);
    expect(exams.roundOverall(6.125)).toBe(6);
    expect(exams.normalizeAnswer(' £35. ')).toBe('35');
  });
});
