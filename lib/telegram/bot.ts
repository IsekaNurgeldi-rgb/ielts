import "server-only";
import { ApiError } from "../auth";
import { add,mutate,select } from "../store";
import { telegram,type Keyboard } from "./api";
import { adminIds,botActor } from "./admins";
import { createOp,consumeOp,loadOp } from "./ops";
import { APP_STATUSES,type AppStatus,type OutMsg } from "../ops-types";
import * as apps from "../applications";
import { planById,money,PLANS } from "../plans";
import { control,eraseClient } from "../business";
import { processOutbox } from "../outbox";
import { settings,updateSettings } from "../settings";

type Btn={text:string;op:string};
type Update={update_id:number;message?:{chat:{id:number};from?:{id:number};text?:string};callback_query?:{id:string;from:{id:number};data?:string;message?:{chat:{id:number};message_id:number}}};
const PAGE=6;
const STATUS_RU:Record<AppStatus,string>={PENDING:"Новая",AWAITING_PAYMENT:"Ждёт оплату",PAID:"Оплачена",APPROVED:"Одобрена",ACTIVATION_PENDING:"Ждёт активации",ACTIVE:"Активна",REJECTED:"Отклонена",CANCELLED:"Отменена",EXPIRED:"Истекла",REFUNDED:"Возврат"};
const back:Btn[]=[{text:"⬅️ Меню",op:"menu"}];

/** Turn logical buttons ("action|arg|arg") into opaque callback ids bound to this admin. */
export async function renderButtons(adminId:string,rows:Btn[][]):Promise<Keyboard>{
  const out:Keyboard=[];
  for(const row of rows){const r=[];for(const b of row){const [action,...args]=b.op.split("|");r.push({text:b.text,callback_data:await createOp(adminId,action,args)});}out.push(r);}
  return out;
}
const isAdmin=(id:number|undefined)=>id!==undefined&&adminIds().includes(String(id));

/** Webhook entry point. Idempotent by update_id. Unknown senders get no information. */
export async function handleUpdate(update:Update){
  if(!Number.isSafeInteger(update?.update_id)) return {ok:false};
  // insert without "ignore": a unique-key violation means this update was already handled
  const fresh=await add("tg_updates",{id:String(update.update_id),created_at:new Date().toISOString()}).then(()=>true,()=>false);
  if(!fresh) return {ok:true,duplicate:true};
  const cb=update.callback_query;const msg=update.message;
  const from=cb?.from.id??msg?.from?.id;
  if(!isAdmin(from)){
    if(cb) await telegram().answerCallback(cb.id,"Нет доступа");
    else if(msg) await securityNotice(from);
    return {ok:true};
  }
  const adminId=String(from);
  try{
    if(cb){
      const data=cb.data??"";
      const view=await dispatchCallback(adminId,data);
      await telegram().answerCallback(cb.id,view.toast);
      if(view.msg&&cb.message) {
        const kb=view.msg.buttons?await renderButtons(adminId,view.msg.buttons):undefined;
        const r=await telegram().editMessage(String(cb.message.chat.id),cb.message.message_id,view.msg.text,kb);
        if(!r.ok) await telegram().sendMessage(String(cb.message.chat.id),view.msg.text,kb);
      }
    } else if(msg?.text){
      const view=await dispatchText(adminId,msg.text.trim());
      await send(adminId,view);
    }
  }catch(error){
    const text=error instanceof ApiError?error.message:"Внутренняя ошибка. Попробуйте ещё раз.";
    if(!(error instanceof ApiError)) console.error("BANDROOM bot error",(error as Error).message);
    if(cb) await telegram().answerCallback(cb.id,text.slice(0,180)); else await send(adminId,{text:`⚠️ ${text}`,buttons:[back]});
  }
  return {ok:true};
}
async function send(adminId:string,msg:OutMsg){await telegram().sendMessage(adminId,msg.text,msg.buttons?await renderButtons(adminId,msg.buttons):undefined);}
async function securityNotice(from:number|undefined){
  const day=new Date().toISOString().slice(0,13);
  await add("security_events",{id:crypto.randomUUID(),client_id:null,type:"telegram.unauthorized",detail:{from:from??null,hour:day},severity:"WARN",resolved:false,created_at:new Date().toISOString()}).catch(()=>{});
}

async function dispatchText(adminId:string,text:string):Promise<OutMsg>{
  const [state]=await select("tg_admin_state",{id:adminId},1);
  if(state?.awaiting&&!text.startsWith("/")){
    await mutate("tg_admin_state",{id:adminId},{awaiting:null,updated_at:new Date().toISOString()});
    const [kind]=state.awaiting.split("|");
    if(kind==="search") return search(text);
    if(kind==="contact") return setContact(adminId,text);
  }
  if(text.startsWith("/find ")) return search(text.slice(6));
  return menu();
}
async function await_(adminId:string,awaiting:string){
  const row={id:adminId,awaiting,updated_at:new Date().toISOString()};
  if(!await mutate("tg_admin_state",{id:adminId},row)) await add("tg_admin_state",row,true);
}

function menu():OutMsg{
  return {text:"🎛 BANDROOM CONTROL CENTER\nВыберите раздел:",buttons:[
    [{text:"🆕 Новые заявки",op:"apps|new|0"},{text:"👥 Клиенты",op:"clients|0"}],
    [{text:"💳 Оплаты",op:"apps|pay|0"},{text:"🔁 Подписки",op:"subs|0"}],
    [{text:"📝 Экзамены",op:"exams"},{text:"🎓 Курсы",op:"courses"}],
    [{text:"🛡 Безопасность",op:"sec|0"},{text:"📊 Статистика",op:"stats"}],
    [{text:"🆘 Поддержка",op:"recov|0"},{text:"⚙️ Настройки",op:"settings"}],
    [{text:"🩺 Состояние системы",op:"health"},{text:"🔎 Поиск",op:"search"}],
  ]};
}
const pager=(prefix:string,page:number,more:boolean):Btn[]=>[...(page>0?[{text:"◀️",op:`${prefix}|${page-1}`}]:[]),...(more?[{text:"▶️",op:`${prefix}|${page+1}`}]:[]),...back];

type View={msg?:OutMsg;toast?:string};
async function dispatchCallback(adminId:string,id:string):Promise<View>{
  const op=await loadOp(adminId,id);
  if(!op) return {toast:"Кнопка устарела. Откройте меню заново.",msg:menu()};
  const [a,b,c]=op.args;const n=(v?:string)=>Math.max(0,Number(v)||0);
  const actor=botActor(adminId);
  switch(op.action){
    case "menu": return {msg:menu()};
    case "apps": return {msg:await appList(a,n(b))};
    case "app": return {msg:await appView(a)};
    case "clients": return {msg:await clientList(n(a))};
    case "client": return {msg:await clientView(a)};
    case "subs": return {msg:await subsList(n(a))};
    case "sec": return {msg:await secList(n(a))};
    case "recov": return {msg:await recovList(n(a))};
    case "exams": return {msg:await examsView()};
    case "courses": return {msg:{text:"🎓 Курсы\n"+PLANS.map(p=>`• ${p.nameRu}: ${money(p.price_minor,p.currency)}, ${p.days} дн.`).join("\n")+"\n\nЦены меняются в lib/plans.ts.",buttons:[back]}};
    case "stats": return {msg:await stats()};
    case "health": return {msg:await health()};
    case "settings": return {msg:await settingsView()};
    case "search": await await_(adminId,"search"); return {msg:{text:"🔎 Отправьте имя, контакт или номер заявки.",buttons:[back]}};
    case "setcontact": await await_(adminId,"contact"); return {msg:{text:"Отправьте новый контакт поддержки.",buttons:[back]}};
    case "toggleapps": { const s=await settings() as Record<string,unknown>; const {id:_id,...rest}=s; void _id; await updateSettings(actor,{...rest,applications_open:s.applications_open===false} as never); return {toast:"Сохранено",msg:await settingsView()}; }
    case "ask": return {msg:confirmView(a,b,c)};
    case "do": {
      // confirmations are single-use
      if(!await consumeOp(adminId,id)) return {toast:"Уже выполнено"};
      return runAction(actor,a,b);
    }
    case "pay": await apps.requestPayment(a); return {toast:"Ожидаем оплату",msg:await appView(a)};
  }
  return {msg:menu()};
}

const CONFIRM:Record<string,string>={paid:"Подтвердить получение оплаты?",approve:"Одобрить и выдать код доступа?",free:"Выдать БЕСПЛАТНЫЙ доступ без оплаты?",reject:"Отклонить заявку?",refund:"Оформить возврат и отозвать доступ?",block:"Заблокировать клиента и завершить его сессии?",unblock:"Разблокировать клиента?",reset:"Сбросить активацию (клиент войдёт заново тем же кодом)?",erase:"Удалить личные данные клиента? Это необратимо.",recok:"Одобрить восстановление (сброс активации)?",recno:"Отклонить запрос восстановления?"};
function confirmView(action:string,target:string,backOp:string):OutMsg{
  return {text:`❓ ${CONFIRM[action]??"Подтвердите действие"}`,buttons:[[{text:"✅ Да",op:`do|${action}|${target}`},{text:"✖️ Нет",op:backOp||"menu"}]]};
}
async function runAction(actor:ReturnType<typeof botActor>,action:string,target:string):Promise<View>{
  switch(action){
    case "paid": {const r=await apps.confirmPayment(actor,target);return {toast:r.already?"Уже подтверждено":"Оплата подтверждена",msg:await appView(target)};}
    case "approve": case "free": {
      const r=await apps.approve(actor,target,action==="free");
      if(r.already) return {toast:"Уже одобрено",msg:await appView(target)};
      return {msg:{text:`✅ Доступ выдан.\n\nКод доступа (показывается один раз, перешлите клиенту лично):\n${r.code}\n\nКлиент вводит его на странице /activate.`,buttons:[[{text:"Открыть заявку",op:`app|${target}`}],back]}};
    }
    case "reject": await apps.reject(target); return {toast:"Отклонено",msg:await appView(target)};
    case "refund": await apps.refund(actor,target); return {toast:"Возврат оформлен",msg:await appView(target)};
    case "block": case "unblock": await control(actor,action,target); return {toast:"Готово",msg:await clientView(target)};
    case "reset": {const [k]=await select("access_keys",{},1000).then(rows=>rows.filter(r=>r.commercial?.client_id===target&&!r.revoked_at));if(!k) throw new ApiError(404,"Активный код не найден.");await control(actor,"reset",k.digest);return {toast:"Активация сброшена",msg:await clientView(target)};}
    case "erase": await eraseClient(actor,target); return {toast:"Данные удалены",msg:await clientList(0)};
    case "recok": case "recno": {
      const req=await mutate("recovery_requests",{id:target,status:"PENDING"},{status:action==="recok"?"APPROVED":"REJECTED",decided_by:actor.email,decided_at:new Date().toISOString()});
      if(!req) return {toast:"Уже обработано"};
      if(action==="recok") return runAction(actor,"reset",req.client_id);
      return {toast:"Отклонено",msg:await recovList(0)};
    }
  }
  throw new ApiError(400,"Неизвестное действие.");
}

async function appList(kind:string,page:number):Promise<OutMsg>{
  const filter:AppStatus[]=kind==="new"?["PENDING"]:kind==="pay"?["AWAITING_PAYMENT","PAID"]:[...APP_STATUSES];
  const rows=await apps.listApplications(filter,page*PAGE,PAGE+1);
  const title=kind==="new"?"🆕 Новые заявки":"💳 Оплаты";
  return {text:rows.length?`${title} (стр. ${page+1})`:`${title}: пусто.`,buttons:[...rows.slice(0,PAGE).map(r=>[{text:`${apps.short(r.id)} · ${r.name} · ${STATUS_RU[r.status]}`,op:`app|${r.id}`}]),pager(`apps|${kind}`,page,rows.length>PAGE)]};
}
async function appView(id:string):Promise<OutMsg>{
  const a=await apps.getApplication(id);
  if(!a) return {text:"Заявка не найдена.",buttons:[back]};
  const plan=planById(a.plan_id);
  const lines=[`📄 Заявка ${apps.short(a.id)}`,`Статус: ${STATUS_RU[a.status]}`,`Имя: ${a.name}`,`Контакт: ${a.contact}`,`Тариф: ${plan?.nameRu??a.plan_id} — ${money(a.price_minor,a.currency)}`,`Цель: ${a.target??"—"}`,a.comment?`Комментарий: ${a.comment}`:"",`Создана: ${a.created_at.slice(0,16).replace("T"," ")}`].filter(Boolean);
  const self=`app|${a.id}`;const ask=(text:string,action:string)=>({text,op:`ask|${action}|${a.id}|${self}`});
  const rows:Btn[][]=[];
  if(a.status==="PENDING") rows.push([{text:"💳 Запросить оплату",op:`pay|${a.id}`}],[ask("🎁 Бесплатно","free"),ask("❌ Отклонить","reject")]);
  if(a.status==="AWAITING_PAYMENT") rows.push([ask("✅ Оплата получена","paid")],[ask("❌ Отклонить","reject")]);
  if(a.status==="PAID"||a.status==="APPROVED") rows.push([ask("🔑 Одобрить и выдать код","approve")]);
  if(["PAID","APPROVED","ACTIVATION_PENDING","ACTIVE"].includes(a.status)) rows.push([ask("↩️ Возврат","refund")]);
  if(a.client_id) rows.push([{text:"👤 Клиент",op:`client|${a.client_id}`}]);
  rows.push(back);
  return {text:lines.join("\n"),buttons:rows};
}
async function clientList(page:number):Promise<OutMsg>{
  const rows=(await select("clients",{},1000,"created_at")).filter(c=>c.name).slice(page*PAGE,page*PAGE+PAGE+1);
  return {text:rows.length?`👥 Клиенты (стр. ${page+1})`:"👥 Клиентов пока нет.",buttons:[...rows.slice(0,PAGE).map(c=>[{text:`${c.blocked_at?"⛔ ":""}${c.name}`,op:`client|${c.id}`}]),pager("clients",page,rows.length>PAGE)]};
}
async function clientView(id:string):Promise<OutMsg>{
  const [c]=await select("clients",{id},1);
  if(!c) return {text:"Клиент не найден.",buttons:[back]};
  const keys=(await select("access_keys",{},1000)).filter(k=>k.commercial?.client_id===id);
  const active=keys.find(k=>!k.revoked_at&&Date.parse(k.expires_at)>Date.now());
  const self=`client|${id}`;const ask=(text:string,action:string)=>({text,op:`ask|${action}|${id}|${self}`});
  return {text:[`👤 ${c.name||"(удалён)"}`,`Контакт: ${c.contact||"—"}`,`Статус: ${c.blocked_at?"заблокирован":"активен"}`,`Доступ до: ${active?active.expires_at.slice(0,10):"нет активного"}`,`Активирован: ${active?.commercial?.activated_at?"да":"нет"}`].join("\n"),
    buttons:[[c.blocked_at?ask("🔓 Разблокировать","unblock"):ask("⛔ Заблокировать","block")],[ask("🔁 Сбросить активацию","reset")],[ask("🗑 Удалить данные","erase")],back]};
}
async function subsList(page:number):Promise<OutMsg>{
  const rows=(await select("access_keys",{},1000,"created_at")).filter(k=>k.commercial?.subscription&&!k.revoked_at).slice(page*PAGE,page*PAGE+PAGE+1);
  const clients=new Map((await select("clients",{},1000)).map(c=>[c.id,c.name]));
  return {text:rows.length?"🔁 Подписки\n"+rows.slice(0,PAGE).map(k=>`• ${clients.get(k.commercial!.client_id)??"?"} — до ${k.expires_at.slice(0,10)}`).join("\n"):"🔁 Активных подписок нет.",buttons:[pager("subs",page,rows.length>PAGE)]};
}
async function secList(page:number):Promise<OutMsg>{
  const rows=(await select("security_events",{},500,"created_at")).slice(page*PAGE,page*PAGE+PAGE+1);
  return {text:rows.length?"🛡 События безопасности\n"+rows.slice(0,PAGE).map(e=>`• ${e.created_at.slice(0,16).replace("T"," ")} ${e.severity} ${e.type}`).join("\n"):"🛡 Событий нет.",buttons:[pager("sec",page,rows.length>PAGE)]};
}
async function recovList(page:number):Promise<OutMsg>{
  const rows=(await select("recovery_requests",{status:"PENDING"},500,"created_at")).slice(page*PAGE,page*PAGE+PAGE+1);
  const clients=new Map((await select("clients",{},1000)).map(c=>[c.id,c.name]));
  return {text:rows.length?"🆘 Запросы на восстановление доступа":"🆘 Новых обращений нет.",buttons:[...rows.slice(0,PAGE).flatMap(r=>[[{text:`${clients.get(r.client_id)??"?"}: ${r.reason.slice(0,30)}`,op:`client|${r.client_id}`}],[{text:"✅ Сбросить",op:`ask|recok|${r.id}|recov|0`},{text:"❌ Отклонить",op:`ask|recno|${r.id}|recov|0`}]]),pager("recov",page,rows.length>PAGE)]};
}
async function examsView():Promise<OutMsg>{
  const all=await select("exam_attempts",{},2000);
  const done=all.filter(a=>a.finished_at).length;
  return {text:`📝 Экзамены\nПопыток всего: ${all.length}\nЗавершено: ${done}\nВ процессе: ${all.length-done}\n\nОценки платформы — тренировочные, не официальный IELTS.`,buttons:[back]};
}
async function stats():Promise<OutMsg>{
  const [a,c,p]=await Promise.all([select("applications",{},2000),select("clients",{},2000),select("payments",{},2000)]);
  const by=(s:AppStatus)=>a.filter(x=>x.status===s).length;
  const sum=p.reduce((t,x)=>t+x.amount_minor,0);
  return {text:`📊 Статистика\nЗаявок: ${a.length} (новых ${by("PENDING")}, ждут оплату ${by("AWAITING_PAYMENT")}, активных ${by("ACTIVE")+by("ACTIVATION_PENDING")})\nКлиентов: ${c.length}\nОплат записано: ${p.length} на ${money(sum,"KZT")}`,buttons:[back]};
}
async function health():Promise<OutMsg>{
  const pending=(await select("tg_outbox",{status:"PENDING"},500)).length;
  const failed=(await select("tg_outbox",{status:"FAILED"},500)).length;
  const r=await processOutbox(5).catch(()=>({sent:0,failed:0}));
  return {text:`🩺 Состояние системы\nБаза данных: ✅ отвечает\nОчередь уведомлений: ${pending} ждут, ${failed} не доставлены\nТолько что отправлено: ${r.sent}\nВремя сервера: ${new Date().toISOString().slice(0,16).replace("T"," ")} UTC`,buttons:[back]};
}
async function settingsView():Promise<OutMsg>{
  const s=await settings() as {contact?:string;applications_open?:boolean};
  return {text:`⚙️ Настройки\nПриём заявок: ${s.applications_open===false?"⛔ закрыт":"✅ открыт"}\nКонтакт поддержки: ${s.contact||"—"}`,buttons:[[{text:s.applications_open===false?"Открыть приём":"Закрыть приём",op:"toggleapps"}],[{text:"Изменить контакт",op:"setcontact"}],back]};
}
async function setContact(adminId:string,text:string):Promise<OutMsg>{
  const s=await settings() as Record<string,unknown>;const {id:_id,...rest}=s;void _id;
  await updateSettings(botActor(adminId),{...rest,contact:text.slice(0,200)} as never);
  return settingsView();
}
async function search(q:string):Promise<OutMsg>{
  const t=q.trim().toLowerCase();
  if(t.length<2) return {text:"Слишком короткий запрос.",buttons:[back]};
  const [a,c]=await Promise.all([select("applications",{},2000,"created_at"),select("clients",{},2000)]);
  const hitsA=a.filter(x=>x.name.toLowerCase().includes(t)||x.contact.includes(t)||x.id.startsWith(t)).slice(0,5);
  const hitsC=c.filter(x=>x.name&&(x.name.toLowerCase().includes(t)||x.contact.toLowerCase().includes(t))).slice(0,5);
  return {text:hitsA.length||hitsC.length?`🔎 Найдено по «${q.slice(0,40)}»`:"Ничего не найдено.",buttons:[...hitsA.map(x=>[{text:`📄 ${apps.short(x.id)} ${x.name}`,op:`app|${x.id}`}]),...hitsC.map(x=>[{text:`👤 ${x.name}`,op:`client|${x.id}`}]),back]};
}
