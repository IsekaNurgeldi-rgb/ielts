import "server-only";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { ApiError, isPreview, service, type User } from "./auth";
import type { Client,Payment,BrowserSession,Commercial,Audit,Conversation } from "./business-types";
import type { Settings } from "./settings";
import type { StoredExam } from "./manifest";
import type { AttemptState } from "./question";
import type { Application,OutboxRow,TgOp,TgState,TgUpdate,RecoveryRequest,SecurityEvent } from "./ops-types";

type AttemptRow = {
  id: string; user_id: string; exam_id: string; skill: AttemptState["skill"]; mode: AttemptState["mode"]; run_id: string | null;
  started_at: string; deadline: string | null; listening_at: string | null; finished_at: string | null;
  answers: AttemptState["answers"]; flags: number[]; notes: string; highlights: AttemptState["highlights"]; result: AttemptState["result"]; revision: number;
};
export type Profile = {id: string; email: string | null; target: number; vocabulary: string[]; created_at?: string};
export type KeyRow = {digest: string; exam_id: string; expires_at: string; created_at: string; revoked_at: string | null; redeemed_by: string | null; redeemed_at: string | null; label: string; commercial?: Commercial};
type Entitlement = {user_id: string; exam_id: string; active: boolean};
type Limit = {subject: string; scope: string; day: string; count: number};
type Tables = {platform_settings:Settings;clients:Client;payments:Payment;browser_sessions:BrowserSession;admin_audit_logs:Audit;ai_conversations:Conversation;exams:StoredExam;exam_attempts: AttemptRow; profiles: Profile; access_keys: KeyRow; entitlements: Entitlement; request_limits: Limit;applications:Application;tg_outbox:OutboxRow;tg_updates:TgUpdate;tg_ops:TgOp;tg_admin_state:TgState;recovery_requests:RecoveryRequest;security_events:SecurityEvent};
type Table = keyof Tables;
type RecordRow = Tables[Table];
let connection: DatabaseSync | undefined;
export function sqlite() {
  if (!connection) {
    const directory = process.env.BANDROOM_DATA_DIR || join(process.cwd(), "data");
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    connection = new DatabaseSync(join(directory, "bandroom.sqlite"), {timeout: 3000});
    connection.exec(`
      PRAGMA journal_mode = WAL;
      create table if not exists records (collection text not null, item text not null, data text not null, primary key(collection, item));
      create unique index if not exists active_exam on records(json_extract(data,'$.user_id'))
        where collection='exam_attempts' and json_extract(data,'$.mode')='exam' and json_extract(data,'$.finished_at') is null;
      create unique index if not exists active_practice on records(json_extract(data,'$.user_id'),json_extract(data,'$.exam_id'),json_extract(data,'$.skill'))
        where collection='exam_attempts' and json_extract(data,'$.mode')='practice' and json_extract(data,'$.finished_at') is null;
      create unique index if not exists mock_section on records(json_extract(data,'$.run_id'),json_extract(data,'$.skill'))
        where collection='exam_attempts' and json_extract(data,'$.run_id') is not null;
    `);
  }
  return connection;
}
export function encodeKey(table: Table, row: Partial<RecordRow>): string {
  if (table === "access_keys" || table === "browser_sessions") return (row as KeyRow | BrowserSession).digest;
  if (table === "entitlements") return `${(row as Entitlement).user_id}:${(row as Entitlement).exam_id}`;
  if (table === "request_limits") {const limit = row as Limit; return `${limit.subject}:${limit.scope}:${limit.day}`;}
  return (row as Profile).id;
}
function where(filters: object) {
  const entries = Object.entries(filters);
  const each = entries.map(([k,v]) => ({field: `$.${k}`, value: typeof v === "boolean" ? Number(v) : v}));
  return { clause: each.map(() => " and json_extract(data, ?) is ?").join(""), params: each.flatMap(entry => [entry.field, entry.value]) };
}
function dbError(error: {code?: string; message: string}) {
  if (error.code === "23505" || /UNIQUE constraint failed/i.test(error.message)) throw new ApiError(409, "This record already exists.");
  console.error("BANDROOM storage error", error.code);
  throw new ApiError(503, "The database is temporarily unavailable.");
}
export async function select<T extends Table>(table: T, filters: Partial<Tables[T]> = {}, limit = 500, order?: keyof Tables[T] & string) {
  if (isPreview()) {
    const {clause,params} = where(filters);
    const ordering = order ? " order by json_extract(data, ?) desc" : "";
    return sqlite().prepare(`select data from records where collection=?${clause}${ordering} limit ?`)
      .all(table, ...params, ...(order ? [`$.${order}`] : []), limit)
      .map(row => JSON.parse(row.data as string) as Tables[T]);
  }
  let query = service().from(table).select("*");
  for (const [key,value] of Object.entries(filters)) query = value === null ? query.is(key, null) : query.eq(key, value);
  if (order) query = query.order(order, {ascending:false});
  const {data,error} = await query.limit(limit);
  if (error) dbError(error);
  return data as Tables[T][];
}
export async function add<T extends Table>(table: T, value: Tables[T], ignore = false) {
  if (isPreview()) {
    try { sqlite().prepare(`insert ${ignore ? "or ignore" : ""} into records (collection,item,data) values(?,?,?)`).run(table, encodeKey(table,value),JSON.stringify(value)); }
    catch (error) { dbError(error as Error); }
    return;
  }
  const query = service().from(table);
  const {error} = ignore ? await query.upsert(value,{ignoreDuplicates:true}) : await query.insert(value);
  if (error) dbError(error);
}
export async function mutate<T extends Table>(table:T, filters: Partial<Tables[T]>, patch: Partial<Tables[T]>) {
  if (isPreview()) {
    const {clause,params} = where(filters);
    // json_patch removes null keys, so use json_set to preserve nullable fields.
    const entries = Object.entries(patch);
    const fields = entries.map(() => "?, json(?)").join(", ");
    const values = entries.flatMap(([k,v])=>[`$.${k}`,JSON.stringify(v)]);
    const row = sqlite().prepare(`update records set data=json_set(data, ${fields}) where collection=?${clause} returning data`).get(...values,table,...params);
    return row ? JSON.parse(row.data as string) as Tables[T] : null;
  }
  let query = service().from(table).update<Record<string, unknown>>(patch);
  for (const [key,value] of Object.entries(filters)) query = value === null ? query.is(key, null) : query.eq(key, value);
  const {data,error} = await query.select().maybeSingle();
  if (error) dbError(error);
  return data as Tables[T] | null;
}
function attemptState(row: AttemptRow): AttemptState {
  const {id,exam_id,skill,mode,run_id,started_at,deadline,listening_at,finished_at,answers,flags,notes,highlights,result,revision} = row;
  return {id,examId:exam_id,skill,mode,runId:run_id,startedAt:started_at,deadline,listeningAt:listening_at,finishedAt:finished_at,answers,flags,notes,highlights,result,revision};
}
export async function addAttempt(user: User, state: AttemptState, reserve: boolean) {
  const row: AttemptRow = {
    id:state.id,user_id:user.id,exam_id:state.examId,skill:state.skill,mode:state.mode,run_id:state.runId,
    started_at:state.startedAt,deadline:state.deadline,listening_at:state.listeningAt,finished_at:state.finishedAt,
    answers:state.answers,flags:state.flags,notes:state.notes,highlights:state.highlights,result:state.result,revision:state.revision,
  };
  if (user.session?.key_digest && user.key?.commercial?.scopes.some(scope=>scope.examId===state.examId&&(!scope.skill||scope.skill===state.skill))) {
    if(!isPreview()) {
      const {data,error}=await service().rpc("br_insert_attempt",{token:user.session.digest,payload:row,consume:reserve});
      if(error) dbError(error);
      if(!data) throw new ApiError(403,"The access has expired or has no attempts left.");
      return;
    }
    const db=sqlite();
    db.exec("begin immediate");
    try {
      const sessionRow=db.prepare("select data from records where collection='browser_sessions' and item=?").get(user.session.digest);
      const keyRow=db.prepare("select data from records where collection='access_keys' and item=?").get(user.session.key_digest);
      const session=sessionRow?JSON.parse(sessionRow.data as string) as BrowserSession:null;
      const key=keyRow?JSON.parse(keyRow.data as string) as KeyRow:null;
      const clientRow=db.prepare("select data from records where collection='clients' and item=?").get(user.id);
      const client=clientRow?JSON.parse(clientRow.data as string) as Client:null;
      if(!session||!key||!key.commercial||!client||client.blocked_at||session.revoked_at||key.revoked_at||
        Date.parse(session.expires_at)<=Date.now()||Date.parse(key.expires_at)<=Date.now()||
        (reserve&&key.commercial.remaining!==null&&key.commercial.remaining===0)) throw new ApiError(403,"The access has expired or has no attempts left.");
      const allowed=key.commercial.scopes.some(scope=>scope.examId===state.examId&&(scope.skill===null||(!state.runId&&scope.skill===state.skill)));
      if(!allowed) throw new ApiError(403,"This exam is outside your access.");
      db.prepare("insert into records values('exam_attempts',?,?)").run(row.id,JSON.stringify(row));
      if(reserve) {
        const commercial=key.commercial;
        key.commercial={...commercial,remaining:commercial.remaining===null?null:commercial.remaining-1,used:commercial.used+1};
        db.prepare("update records set data=? where collection='access_keys' and item=?").run(JSON.stringify(key),key.digest);
      }
      db.exec("commit");
    } catch(error) {
      db.exec("rollback");
      if(error instanceof ApiError) throw error;
      dbError(error as Error);
    }
    return;
  }
  await add("exam_attempts",row);
}
export async function attempts(user: User, limit = 120) {
  return (await select("exam_attempts",{user_id:user.id},limit,"started_at")).map(attemptState);
}
export async function findAttempt(user: User, id: string) {
  const [row] = await select("exam_attempts",{id,user_id:user.id},1);
  return row ? attemptState(row) : null;
}
export async function activeExam(user: User) {
  const [row] = await select("exam_attempts",{user_id:user.id,mode:"exam",finished_at:null},1);
  return row ? attemptState(row) : null;
}
export async function runAttempts(user: User, runId: string) {
  return (await select("exam_attempts",{user_id:user.id,run_id:runId},4)).map(attemptState);
}
export async function updateAttempt(user: User, id: string, revision: number, patch: Omit<Partial<AttemptRow>,"id"|"user_id"|"revision">) {
  const row = await mutate("exam_attempts",{id,user_id:user.id,revision},{...patch,revision:revision+1});
  return row ? attemptState(row) : null;
}
export async function profile(user: User) {
  const [stored] = await select("profiles",{id:user.id},1);
  if (stored) return stored;
  const initial = {id:user.id,email:user.email,target:7,vocabulary:[],created_at:new Date().toISOString()};
  await add("profiles",initial,true);
  return (await select("profiles",{id:user.id},1))[0] || initial;
}
export async function updateProfile(user: User, patch: Pick<Partial<Profile>,"target"|"vocabulary">) {
  await profile(user);
  return mutate("profiles",{id:user.id},patch);
}
export async function adminSnapshot() {
  const [clients, keys, submissions, access] = await Promise.all([
    select("profiles",{},100,"created_at"),select("access_keys",{},100,"created_at"),
    select("exam_attempts",{},100,"started_at"),select("entitlements",{},300),
  ]);
  return {clients,keys:keys.map(({digest,...entry})=>({...entry,id:digest})),submissions:submissions.map(({id,user_id,exam_id,skill,mode,run_id,finished_at,result})=>({id,user_id,exam_id,skill,mode,run_id,finished_at,band:result?.band ?? null,raw:result?.raw ?? null})),access};
}
export async function quota(user: User,scope: string,allowance: number) {
  if (!isPreview()) {
    const {data,error} = await service().rpc("br_quota",{uid:user.id,feature:scope,allowance});
    if (error) dbError(error);
    return Boolean(data);
  }
  const day = new Date().toISOString().slice(0,10);
  const row = {subject:user.id,scope,day,count:1};
  const changed = sqlite().prepare(`
    insert into records values('request_limits',?,?)
    on conflict(collection,item) do update set data=json_set(data,'$.count',json_extract(data,'$.count')+1)
    where json_extract(data,'$.count') < ?`).run(encodeKey("request_limits",row),JSON.stringify(row),allowance);
  return Boolean(changed.changes);
}

export async function dueAttempts(){
 const now=new Date().toISOString();
 if(isPreview()) {
  const rows=sqlite().prepare(`select data from records where collection='exam_attempts'
    and json_extract(data,'$.finished_at') is null and json_extract(data,'$.deadline') <= ?
    order by json_extract(data,'$.deadline') limit 80`).all(now);
  return rows.map(row=>JSON.parse(row.data as string) as AttemptRow).map(row=>({userId:row.user_id,attempt:attemptState(row)}));
 }
 const {data,error}=await service().from("exam_attempts").select("*").is("finished_at",null).lte("deadline",now).order("deadline").limit(80);
 if(error) dbError(error);
 return (data as AttemptRow[]).map(row=>({userId:row.user_id,attempt:attemptState(row)}));
}
