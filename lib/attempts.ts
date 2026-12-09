import "server-only";
import { randomUUID } from "node:crypto";
import { ApiError,type User } from "./auth";
import { overallBand,seconds,skills,type Skill } from "./exams";
import { grade } from "./grading";
import { manifestFor,publicPaper } from "./papers";
import { activeExam,addAttempt,attempts,findAttempt,profile,runAttempts,updateAttempt } from "./store";
import type { AttemptState, Mode, Result } from "./question";

export function expired(attempt: AttemptState) {
  return attempt.deadline !== null && Date.parse(attempt.deadline)<=Date.now();
}
export async function owned(user:User,id:string) {
  const existing = await findAttempt(user,id);
  if (!existing) throw new ApiError(404,"Attempt not found.");
  const manifest=await manifestFor(existing.examId);
  if(manifest.access==="key"&&!user.key?.commercial?.scopes.some(scope=>scope.examId===existing.examId&&(scope.skill===null||scope.skill===existing.skill))) throw new ApiError(403,"Access to this exam has expired or was withdrawn.");
  return existing;
}
export async function settle(user: User, initial: AttemptState, force = false) {
  let attempt = initial;
  for (let retries=0;retries<4;retries++) {
    if (attempt.finishedAt || (!force && !expired(attempt))) return attempt;
    let result: Result = {raw:null,total:null,band:null};
    if (attempt.skill === "writing") {
      const hasText = ["1","2"].some(key => String(attempt.answers[key] ?? "").trim());
      if (!hasText) result.band = 0;
    }
    if (attempt.skill === "listening" || attempt.skill === "reading") {
      const manifest=await manifestFor(attempt.examId);
      result=grade(manifest.paper,attempt.skill,attempt.answers,manifest.scoring[attempt.skill]);
    }
    const final = await updateAttempt(user,attempt.id,attempt.revision,{finished_at:new Date(Math.min(Date.now(),attempt.deadline?Date.parse(attempt.deadline):Infinity)).toISOString(),result});
    if (final) return final;
    attempt = await owned(user,attempt.id);
  }
  throw new ApiError(409,"The attempt changed. Refresh and try again.");
}
export async function liveExam(user:User) {
  const existing = await activeExam(user);
  if (!existing) return null;
  const active = await settle(user,existing);
  return active.finishedAt ? null : active;
}
export async function requirePracticeAvailable(user: User) {
  if (await liveExam(user)) throw new ApiError(409,"Finish your active exam section before using practice or coaching.");
}
export async function newAttempt(user:User, examId:string, skill:Skill, mode:Mode, full:boolean, previousRunId?:string) {
  const exam=await manifestFor(examId,true);
  if(exam.access==="key"&&!user.key?.commercial?.scopes.some(scope=>scope.examId===examId&&(scope.skill===null||(!full&&scope.skill===skill)))) throw new ApiError(403,"Activate access to this exam or section before starting.");
  const active = await liveExam(user);
  if (active) {
    if (active.examId===examId && active.skill===skill && mode==="exam") return active;
    throw new ApiError(409,"An exam section is already running. Return to it from My Progress.");
  }
  if (mode === "practice") {
    const existing = (await attempts(user)).find(row=>row.mode==="practice" && row.examId===examId && row.skill===skill && !row.finishedAt);
    if (existing) return existing;
  }
  let runId: string | null = null;
  if (mode === "exam" && full) {
    if (previousRunId) {
      const rows = await runAttempts(user,previousRunId);
      if (!rows.length || rows.some(row=>row.examId!==examId || !row.finishedAt)) throw new ApiError(409,"Complete the current section first.");
      if (rows.some(row=>row.skill===skill)) return rows.find(row=>row.skill===skill)!;
      if (skill!==skills[rows.length]) throw new ApiError(409,"Start the next section in order.");
      runId = previousRunId;
    } else {
      if (skill!=="listening") throw new ApiError(400,"A full mock starts with Listening.");
      runId = randomUUID();
    }
  }
  const now = Date.now();
  const state: AttemptState = {id:randomUUID(),examId,skill,mode,runId,startedAt:new Date(now).toISOString(),
    deadline:mode==="exam"?new Date(now+(skill==="listening"?90:seconds[skill])*1000).toISOString():null,listeningAt:null,finishedAt:null,
    answers:{},flags:[],notes:"",highlights:{},result:null,revision:0};
  try { await addAttempt(user,state,exam.access==="key"&&mode==="exam"&&!previousRunId); }
  catch (error) {
    if (error instanceof ApiError && error.status===409) {
      const found = (await attempts(user)).find(row=>!row.finishedAt && row.examId===examId && row.mode===mode && row.skill===skill);
      if (found) return found;
    }
    throw error;
  }
  return state;
}
export async function attemptView(user: User,id:string) {
  const attempt = await settle(user,await owned(user,id));
  const running = await liveExam(user);
  const blocked = Boolean(running && running.id !== attempt.id);
  if (blocked && !attempt.finishedAt) throw new ApiError(409,"Finish your active exam section to resume this practice.");
  const run = attempt.runId ? (await runAttempts(user,attempt.runId)).map(({id,skill,finishedAt,result})=>({id,skill,finishedAt,band:result?.band ?? null})) : [];
  if (blocked) throw new ApiError(409,"Finish your active exam section before opening review.");
  const manifest=await manifestFor(attempt.examId);
  const {source}=manifest;
  const history=attempt.finishedAt?await attempts(user):[];
  const priorIds=[...new Set(history.filter(row=>row.runId&&row.runId!==attempt.runId&&row.startedAt<attempt.startedAt).map(row=>row.runId))];
  const prior=priorIds.map(id=>history.filter(row=>row.runId===id)).find(group=>group.length===4&&group.every(row=>row.result?.band!=null));
  return {attempt,run,paper:attempt.finishedAt?null:publicPaper(manifest,attempt.skill,attempt.mode),serverNow:Date.now(),
    source:source.license==="original"?source.note:[source.publisher,source.collection,source.testNumber?`Test ${source.testNumber}`:null,source.year?`published ${source.year}`:null].filter(Boolean).join(" · "),
    sourceUrl:source.url,target:attempt.finishedAt?(await profile(user)).target:undefined,previousBand:prior?overallBand(prior.map(row=>row.result!.band!)):null,
    watermark:user.key?`BR · ${user.id.slice(0,8).toUpperCase()}`:undefined,
    audioDurations:manifest.listeningAudio.map(part=>part.seconds),examTitle:manifest.title,
  };
}
export async function startListening(user:User,id:string) {
  for(let i=0;i<4;i++) {
    const attempt = await settle(user,await owned(user,id));
    if (attempt.skill!=="listening" || attempt.finishedAt) throw new ApiError(409,"This listening attempt has ended.");
    if (attempt.mode==="practice") {await requirePracticeAvailable(user);return attempt;}
    if (attempt.listeningAt) return attempt;
    const now = Date.now();
    const update = await updateAttempt(user,id,attempt.revision,{listening_at:new Date(now).toISOString(),deadline:new Date(now+((await manifestFor(attempt.examId)).listeningAudio.reduce((sum,row)=>sum+row.seconds,120))*1000).toISOString()});
    if (update) return update;
  }
  throw new ApiError(409,"The audio session changed. Try again.");
}
