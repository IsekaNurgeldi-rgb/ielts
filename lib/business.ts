import "server-only";
import { createHash,createHmac,randomBytes,randomUUID } from "node:crypto";
import { cookies,headers } from "next/headers";
import { ApiError,appOrigin,isPreview,service,type User } from "./auth";
import { add,mutate,select,sqlite,type KeyRow } from "./store";
import type { Audit,BrowserSession,Client,Commercial,Payment } from "./business-types";

const BROWSER_COOKIE="br_session";
const SESSION_AGE=365*86400;
const hash=(token:string)=>createHash("sha256").update(token).digest("hex");
const newToken=()=>randomBytes(32).toString("base64url");
const iso=()=>new Date().toISOString();
export function digestKey(value:string) {
  const pepper=process.env.BANDROOM_KEY_PEPPER||(isPreview()?"bandroom-local-only":"");
  if(pepper.length<16) throw new ApiError(503,"Activation is not configured.");
  return createHmac("sha256",pepper).update(value.trim().toUpperCase().replace(/[^A-Z0-9]/g,"")).digest("hex");
}
async function setBrowser(token:string) {
  const secure=(!isPreview()&&process.env.NODE_ENV==="production")||appOrigin().startsWith("https://")||(await headers()).get("x-forwarded-proto")==="https";
  (await cookies()).set(BROWSER_COOKIE,token,{httpOnly:true,secure,sameSite:"lax",path:"/",maxAge:SESSION_AGE});
}
export async function browserToken() {
  const token=(await cookies()).get(BROWSER_COOKIE)?.value;
  return token&&/^[A-Za-z0-9_-]{43}$/.test(token)?hash(token):null;
}
async function getKey(digest:string) {return (await select("access_keys",{digest},1))[0]||null;}
export async function browserIdentity():Promise<User|null> {
  const digest=await browserToken();
  if(!digest) return null;
  const [session]=await select("browser_sessions",{digest},1);
  if(!session||session.revoked_at||Date.parse(session.expires_at)<=Date.now()) return null;
  const client=(await select("clients",{id:session.client_id},1))[0];
  if(!client||client.blocked_at) return null;
  const key=session.key_digest?await getKey(session.key_digest):null;
  if(session.key_digest&&(!key||key.revoked_at||Date.parse(key.expires_at)<=Date.now())) return null;
  return {id:session.client_id,email:null,admin:false,preview:isPreview(),session,key};
}
export async function guestSession():Promise<User> {
  const token=newToken();
  const client:Client={id:randomUUID(),name:"",contact:"",created_at:iso(),blocked_at:null};
  await add("clients",client);
  const session={digest:hash(token),client_id:client.id,key_digest:null,created_at:iso(),expires_at:new Date(Date.now()+SESSION_AGE*1000).toISOString(),revoked_at:null};
  await add("browser_sessions",session);
  await setBrowser(token);
  return {id:client.id,email:null,admin:false,preview:isPreview(),session,key:null};
}
export async function activateBrowser(value:string) {
  const token=newToken();
  const digest=digestKey(value);
  const tokenDigest=hash(token);
  const expiry=new Date(Date.now()+SESSION_AGE*1000).toISOString();
  const existing=await browserToken();
  let outcome:{status:string;scopes?:Commercial["scopes"]};
  if(!isPreview()) {
    const {data,error}=await service().rpc("br_claim",{code_digest:digest,token_digest:tokenDigest,token_expiry:expiry,existing_token:existing});
    if(error) throw new ApiError(503,"Activation is temporarily unavailable.");
    outcome=data;
  } else {
    const db=sqlite();
    db.exec("begin immediate");
    try {
      const fetch=(collection:string,item:string)=>db.prepare("select data from records where collection=? and item=?").get(collection,item);
      const row=fetch("access_keys",digest);
      const key=row?JSON.parse(row.data as string) as KeyRow:null;
      const clientRow=key?.commercial?fetch("clients",key.commercial.client_id):null;
      const client=clientRow?JSON.parse(clientRow.data as string) as Client:null;
      if(!key||!key.commercial||key.revoked_at||Date.parse(key.expires_at)<=Date.now()||!client||client.blocked_at) outcome={status:"invalid"};
      else if(key.commercial.activated_at) {
        const session=existing?fetch("browser_sessions",existing):null;
        const active=session?JSON.parse(session.data as string) as BrowserSession:null;
        outcome=active?.key_digest===digest&&!active.revoked_at&&Date.parse(active.expires_at)>Date.now()?{status:"existing",scopes:key.commercial.scopes}:{status:"used"};
      } else {
        const session:BrowserSession={digest:tokenDigest,client_id:client.id,key_digest:digest,created_at:iso(),expires_at:expiry,revoked_at:null};
        const commercial={...key.commercial,activated_at:iso()};
        db.prepare("insert into records values('browser_sessions',?,?)").run(tokenDigest,JSON.stringify(session));
        db.prepare("update records set data=? where collection='access_keys' and item=?").run(JSON.stringify({...key,commercial,redeemed_at:iso(),redeemed_by:client.id}),digest);
        for(const scope of commercial.scopes) {
          const entitlementId=`${client.id}:${scope.examId}`;
          db.prepare("insert or replace into records values('entitlements',?,?)").run(entitlementId,JSON.stringify({user_id:client.id,exam_id:scope.examId,active:true}));
        }
        outcome={status:"active",scopes:commercial.scopes};
      }
      db.exec("commit");
    } catch(error) {db.exec("rollback");throw error;}
  }
  if(outcome.status==="used") throw new ApiError(409,"This access code has already been activated.");
  if(outcome.status==="active") await setBrowser(token);
  if(outcome.status!=="active"&&outcome.status!=="existing") throw new ApiError(400,"The activation key is invalid, expired or revoked.");
  return {examId:outcome.scopes?.[0]?.examId,scopes:outcome.scopes};
}
export async function audit(user:User,action:string,subject:string) {
  const row:Audit={id:randomUUID(),actor:user.id,action,subject,created_at:iso()};
  await add("admin_audit_logs",row);
}
export async function createClientRecord(user:User,name:string,contact:string,id?:string) {
  if(id) {
    const changed=await mutate("clients",{id},{name,contact});
    if(!changed) throw new ApiError(404,"Client not found.");
    await audit(user,"client.update",id);
    return changed;
  }
  const client:Client={id:randomUUID(),name,contact,created_at:iso(),blocked_at:null};
  await add("clients",client);
  await audit(user,"client.create",client.id);
  return client;
}
export async function payment(user:User,clientId:string,amount:number,currency:string,memo:string,date:string) {
  if(!(await select("clients",{id:clientId},1))[0]) throw new ApiError(404,"Client not found.");
  const row:Payment={id:randomUUID(),client_id:clientId,amount_minor:amount,currency,memo,paid_at:date,recorded_by:user.id,created_at:iso()};
  await add("payments",row);await audit(user,"payment.record",row.id);return row;
}
export async function createKey(user:User,commercial:Commercial,expiresAt:string,label:string) {
  const [client]=await select("clients",{id:commercial.client_id},1);
  const [paid]=await select("payments",{id:commercial.payment_id,client_id:commercial.client_id},1);
  if(!client||client.blocked_at||!paid) throw new ApiError(400,"Select a client and a recorded payment for this key.");
  const key="BR-"+randomBytes(16).toString("hex").toUpperCase().match(/.{1,8}/g)!.join("-");
  const digest=digestKey(key);
  await add("access_keys",{digest,exam_id:commercial.scopes[0].examId,expires_at:expiresAt,created_at:iso(),revoked_at:null,redeemed_by:null,redeemed_at:null,label,commercial});
  await audit(user,"access.issue",digest.slice(0,12));
  return {key,expires_at:expiresAt};
}
async function revokeSessions(filters:Partial<BrowserSession>) {
  const sessions=await select("browser_sessions",filters,1000);
  await Promise.all(sessions.map(row=>mutate("browser_sessions",{digest:row.digest},{revoked_at:iso()})));
}
export async function control(user:User,action:"block"|"unblock"|"revokeSession"|"revokeKey"|"reset"|"extend",id:string,expiresAt?:string) {
  if(action==="block"||action==="unblock") {
    const entry=await mutate("clients",{id},{blocked_at:action==="block"?iso():null});
    if(!entry) throw new ApiError(404,"Client not found.");
    if(action==="block") await revokeSessions({client_id:id,revoked_at:null});
  } else if(action==="revokeSession") {
    if(!await mutate("browser_sessions",{digest:id},{revoked_at:iso()})) throw new ApiError(404,"Session not found.");
  } else {
    const key=await getKey(id);
    if(!key?.commercial) throw new ApiError(404,"Key not found.");
    if(action==="reset") {
      if(!isPreview()) {
        const {error}=await service().rpc("br_reset_key",{key_id:id});
        if(error) throw new ApiError(503,"The activation could not be reset.");
      } else {
        const db=sqlite();
        db.exec("begin immediate");
        try {
          db.prepare("update records set data=json_set(data,'$.revoked_at',?) where collection='browser_sessions' and json_extract(data,'$.key_digest')=? and json_extract(data,'$.revoked_at') is null").run(iso(),id);
          key.commercial={...key.commercial,activated_at:null};
          db.prepare("update records set data=? where collection='access_keys' and item=?").run(JSON.stringify({...key,redeemed_at:null,redeemed_by:null,revoked_at:null}),id);
          db.exec("commit");
        } catch(error) {db.exec("rollback");throw error;}
      }
    } else if(action==="revokeKey") {
      await mutate("access_keys",{digest:id},{revoked_at:iso()});
      await revokeSessions({key_digest:id,revoked_at:null});
    } else if(expiresAt) await mutate("access_keys",{digest:id},{expires_at:expiresAt});
  }
  await audit(user,`access.${action}`,id.length===64?id.slice(0,12):id);
}
export async function eraseClient(user:User,id:string) {
  if(!await mutate("clients",{id},{name:"",contact:"",blocked_at:iso()})) throw new ApiError(404,"Client not found.");
  await revokeSessions({client_id:id,revoked_at:null});
  if(isPreview()) {
    const db=sqlite();
    db.prepare("delete from records where (collection='profiles' and item=?) or (collection in ('exam_attempts','entitlements','ai_conversations') and json_extract(data,'$.user_id')=?)").run(id,id);
  } else {
    const storage=service().storage.from("bandroom-recordings");
    const {data:folders,error}=await storage.list(id,{limit:1000});
    if(error) throw new ApiError(503,"Private recordings could not be listed.");
    for(const folder of folders||[]) {
      const {data:files,error:listError}=await storage.list(`${id}/${folder.name}`);
      if(listError) throw new ApiError(503,"Private recordings could not be listed.");
      if(files?.length) {
        const {error:removeError}=await storage.remove(files.map(file=>`${id}/${folder.name}/${file.name}`));
        if(removeError) throw new ApiError(503,"Private recordings could not be removed.");
      }
    }
    const {error:eraseError}=await service().rpc("br_erase_client",{uid:id});
    if(eraseError) throw new ApiError(503,"Data could not be erased.");
  }
  await audit(user,"client.erase",id);
}
export async function commercialSnapshot() {
  const [clients,payments,sessions,auditLogs,usage,aiEvents]=await Promise.all([
    select("clients",{},500,"created_at"),select("payments",{},500,"created_at"),
    select("browser_sessions",{},500,"created_at"),select("admin_audit_logs",{},300,"created_at"),
    select("request_limits",{},1000,"day"),
    isPreview()?Promise.resolve([]):service().from("ai_usage_events").select("id,feature,model,status,input_tokens,output_tokens,created_at").order("created_at",{ascending:false}).limit(300).then(result=>result.data||[]),
  ]);
  return {aiEvents,clients:clients.filter(row=>row.name),payments,sessions:sessions.map(({digest,...session})=>({...session,id:digest})),auditLogs,usage:usage.filter(entry=>entry.scope!=="activation")};
}
