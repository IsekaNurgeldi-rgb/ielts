import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ApiError,type User } from "./auth";
import { add,mutate,select } from "./store";
import { createClientRecord,createKey,payment,control,digestKey } from "./business";
import { catalogue } from "./papers";
import { planById,money } from "./plans";
import { notifyAdmins } from "./outbox";
import { settings } from "./settings";
import type { Application,AppStatus } from "./ops-types";

export const TRANSITIONS:Record<AppStatus,AppStatus[]>={
  PENDING:["AWAITING_PAYMENT","APPROVED","REJECTED","CANCELLED"], // APPROVED only as an explicit free grant
  AWAITING_PAYMENT:["PAID","REJECTED","CANCELLED","EXPIRED"],
  PAID:["APPROVED","REFUNDED"],
  APPROVED:["ACTIVATION_PENDING","REFUNDED"],
  ACTIVATION_PENDING:["ACTIVE","REFUNDED","EXPIRED"],
  ACTIVE:["REFUNDED","EXPIRED"],
  REJECTED:[],CANCELLED:[],EXPIRED:[],REFUNDED:[],
};
export const canTransition=(from:AppStatus,to:AppStatus)=>TRANSITIONS[from].includes(to);
export const applicationInput=z.object({
  name:z.string().trim().min(2).max(80),contact:z.string().trim().min(5).max(120),
  target:z.number().min(4).max(9).multipleOf(.5).nullable().default(null),plan:z.string().max(30),
  comment:z.string().trim().max(500).default(""),consent:z.literal(true),
});
export const normalizeContact=(value:string)=>{const t=value.trim().toLowerCase();return t.includes("@")?t:t.replace(/[^\d+]/g,"");};
const iso=()=>new Date().toISOString();

export async function getApplication(id:string){return (await select("applications",{id},1))[0]||null;}
export async function listApplications(statuses:AppStatus[]|null,offset:number,limit:number){
  const rows=await select("applications",{},1000,"created_at");
  return rows.filter(row=>!statuses||statuses.includes(row.status)).slice(offset,offset+limit);
}

/** Public: create an application with a price snapshot. The admin notification goes through the outbox. */
export async function createApplication(input:z.infer<typeof applicationInput>){
  const s=await settings() as {applications_open?:boolean};
  if(s.applications_open===false) throw new ApiError(503,"Приём заявок временно остановлен.");
  const plan=planById(input.plan);
  if(!plan) throw new ApiError(400,"Тариф не найден.");
  const now=iso();
  const row:Application={id:randomUUID(),name:input.name,contact:normalizeContact(input.contact),target:input.target,comment:input.comment,plan_id:plan.id,
    price_minor:plan.price_minor,currency:plan.currency,days:plan.days,remaining:plan.remaining,subscription:plan.subscription,
    status:"PENDING",version:0,free_grant:false,client_id:null,payment_id:null,key_digest:null,approved_by:null,approved_at:null,created_at:now,updated_at:now};
  await add("applications",row);
  await notifyAdmins(`app:new:${row.id}`,{text:`🆕 Новая заявка ${short(row.id)}\nИмя: ${row.name}\nТариф: ${plan.nameRu} — ${money(plan.price_minor,plan.currency)}\nЦель: ${row.target??"—"}`,buttons:[[{text:"Открыть заявку",op:`app|${row.id}`}]]});
  return {id:row.id};
}
export const short=(id:string)=>id.slice(0,8).toUpperCase();

/** Compare-and-set transition guarded by the state machine and the row version. */
async function transition(app:Application,to:AppStatus,patch:Partial<Application>={}){
  if(!canTransition(app.status,to)) throw new ApiError(409,`Переход ${app.status} → ${to} недопустим.`);
  const changed=await mutate("applications",{id:app.id,status:app.status,version:app.version},{...patch,status:to,version:app.version+1,updated_at:iso()});
  if(!changed) throw new ApiError(409,"Заявка уже изменена. Обновите данные.");
  return changed;
}
async function must(id:string){const app=await getApplication(id);if(!app) throw new ApiError(404,"Заявка не найдена.");return app;}

export async function requestPayment(id:string){return transition(await must(id),"AWAITING_PAYMENT");}
export async function reject(id:string){return transition(await must(id),"REJECTED");}
export async function cancel(id:string){return transition(await must(id),"CANCELLED");}

/** Manual payment confirmation. Idempotent: a second confirmation creates nothing. */
export async function confirmPayment(actor:User,id:string){
  const app=await must(id);
  if(app.status!=="AWAITING_PAYMENT") return {already:["PAID","APPROVED","ACTIVATION_PENDING","ACTIVE"].includes(app.status),app};
  return {already:false,app:await transition(app,"PAID",{approved_by:actor.email})};
}

/**
 * Approve: exactly one winner (CAS PAID|PENDING → APPROVED), then create client, payment record and a one-time
 * access code with the existing BANDROOM key system. The code is returned once and stored only as a digest.
 */
export async function approve(actor:User,id:string,free=false):Promise<{already:boolean;code?:string;app:Application}>{
  const app=await must(id);
  if(["APPROVED","ACTIVATION_PENDING","ACTIVE"].includes(app.status)&&app.key_digest) return {already:true,app};
  if(app.status==="PENDING"&&!free) throw new ApiError(409,"Оплата не подтверждена. Для бесплатного доступа используйте отдельное действие.");
  let current=app;
  if(app.status!=="APPROVED") {
    try {current=await transition(app,"APPROVED",{approved_by:actor.email,approved_at:iso(),free_grant:free});}
    catch(error){const now=await getApplication(id);if(now&&["APPROVED","ACTIVATION_PENDING","ACTIVE"].includes(now.status)) return {already:true,app:now};throw error;}
  }
  // From here only the CAS winner runs. If a step fails the application stays APPROVED and can be retried.
  const client=current.client_id?{id:current.client_id}:await createClientRecord(actor,current.name,current.contact);
  if(!current.client_id) current=(await mutate("applications",{id},{client_id:client.id}))!;
  const pay=current.payment_id?{id:current.payment_id}:await payment(actor,client.id,current.price_minor,current.currency,free?"Бесплатный доступ (выдан администратором)":`Заявка ${short(id)}`,iso());
  if(!current.payment_id) current=(await mutate("applications",{id},{payment_id:pay.id}))!;
  const scopes=(await catalogue()).filter(exam=>exam.access==="key").map(exam=>({examId:exam.id,skill:null}));
  if(!scopes.length) throw new ApiError(409,"Нет опубликованных экзаменов, требующих активации.");
  const key=await createKey(actor,{client_id:client.id,payment_id:pay.id,scopes,remaining:current.remaining,used:0,activated_at:null,subscription:current.subscription},
    new Date(Date.now()+current.days*86400000).toISOString(),`Заявка ${short(id)}`);
  const done=await mutate("applications",{id,status:"APPROVED"},{status:"ACTIVATION_PENDING",key_digest:digestKey(key.key),version:current.version+1,updated_at:iso()});
  return {already:false,code:key.key,app:done??current};
}

/** Refund: revoke the access code (and its sessions); keep the payment and audit history. */
export async function refund(actor:User,id:string){
  const app=await must(id);
  const changed=await transition(app,"REFUNDED");
  if(app.key_digest) await control(actor,"revokeKey",app.key_digest);
  return changed;
}
