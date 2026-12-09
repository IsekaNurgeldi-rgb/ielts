"use client";
import Link from "next/link";
import { useEffect,useState,type FormEvent,type ReactNode } from "react";
import { ArrowUpRight,Check,Clipboard,Plus,Search,ShieldCheck } from "lucide-react";
import { formatBand,skillNames,skills,type Skill } from "@/lib/exams";
import type { Audit,BrowserSession,Client,Commercial,Payment } from "@/lib/business-types";
import type { ExamMeta } from "@/lib/manifest";
import { api,getStatus,type Status } from "./api";
import { ErrorMessage } from "./catalogue";
import { useLanguage } from "./language";
import { PageHeading,PageShell } from "./shell";

type Key={id:string;exam_id:string;label:string;expires_at:string;revoked_at:string|null;redeemed_at:string|null;commercial?:Commercial};
type Paper={slug:string;title:string;published:boolean;license:string};
type Result={id:string;user_id:string;exam_id:string;skill:Skill;mode:string;run_id:string|null;finished_at:string|null;band:number|null;raw:number|null};
type Usage={subject:string;scope:string;day:string;count:number};
function SystemHealth() {
 const {t}=useLanguage();
 const [result,setResult]=useState<Record<string,unknown>|null>(null);
 const [error,setError]=useState("");
 const [pending,setPending]=useState(false);
 async function check() {
  setPending(true);setError("");
  try {setResult(await api<Record<string,unknown>>({action:"health"}));}
  catch {setError(t("Health check failed.", "Проверка не удалась.", "Тексеру сәтсіз аяқталды."));}
  finally {setPending(false);}
 }
 return <section className="paper-panel compact">
  <h2>System Health</h2>
  <button className="button outline" disabled={pending} onClick={()=>void check()}>{pending?t("Checking…","Проверяем…","Тексерілуде…"):t("Check connection","Проверить подключение","Байланысты тексеру")}</button>
  <ErrorMessage>{error}</ErrorMessage>
  {result&&<dl aria-live="polite">{Object.entries(result).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{String(value??"—")}</dd></div>)}</dl>}
 </section>;
}
type Snapshot={asOf:number;aiEvents:{id:string;feature:string;model:string;status:string;input_tokens:number|null;output_tokens:number|null;created_at:string}[];
 clients:Client[];payments:Payment[];sessions:(Omit<BrowserSession,"digest">&{id:string})[];keys:Key[];auditLogs:Audit[];
 papers:Paper[];catalogue:ExamMeta[];submissions:Result[];usage:Usage[];configuration:{origin:string;ai:boolean;contact:string;languages:("en"|"ru"|"kk")[];ai_daily_limit:number};
};
const navigation=[
 ["clients","Clients","Клиенты","Клиенттер"],["keys","Access keys","Ключи","Кіру кілттері"],["sessions","Sessions","Сессии","Сессиялар"],
 ["exams","Exams","Экзамены","Емтихандар"],["results","Results","Результаты","Нәтижелер"],["payments","Payments","Оплаты","Төлемдер"],
 ["usage","AI Usage","Запросы ИИ","ЖИ сұраулары"],["settings","Settings","Настройки","Баптаулар"],
] as const;
type Section=typeof navigation[number][0];
function Grid({head,rows}:{head:string[];rows:{key:string;cells:ReactNode[]}[]}){
 const {t}=useLanguage();
 const [page,setPage]=useState(0);
 const size=10;
 const last=Math.max(0,Math.ceil(rows.length/size)-1);
 const current=Math.min(page,last);
 if(!rows.length)return <p className="empty-state">{t("No records match this view.","В этом разделе пока нет записей.","Бұл бөлімде жазба жоқ.")}</p>;
 return <>
   <div className="admin-table"><table><thead><tr>{head.map((label,index)=><th scope="col" key={index}>{label}</th>)}</tr></thead><tbody>{rows.slice(current*size,(current+1)*size).map(row=><tr key={row.key}>{row.cells.map((cell,index)=><td key={index}>{cell}</td>)}</tr>)}</tbody></table></div>
   {last>0&&<div className="action-row"><button className="button outline" disabled={current===0} onClick={()=>setPage(current-1)}>← {t("Previous","Назад","Алдыңғы")}</button><span className="mono">{current+1} / {last+1}</span><button className="button outline" disabled={current>=last} onClick={()=>setPage(current+1)}>{t("Next","Далее","Келесі")} →</button></div>}
 </>;
}
function metricKey(key:Key,now:number) {
 if(key.revoked_at)return "REVOKED";
 if(Date.parse(key.expires_at)<=now)return "EXPIRED";
 if(!key.redeemed_at)return "CREATED";
 return key.commercial?.remaining===0?"COMPLETED":"ACTIVE";
}
function amount(value:number,currency:string,language:string){
 return new Intl.NumberFormat(language,{style:"currency",currency}).format(value/100);
}
export function Admin(){
 const {lang,t}=useLanguage();
 const [status,setStatus]=useState<Status|null>(null);
 const [data,setData]=useState<Snapshot|null>(null);
 const [section,setSection]=useState<Section>("clients");
 const [search,setSearch]=useState("");
 const [filter,setFilter]=useState("");
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [busy,setBusy]=useState(false);
 const [editing,setEditing]=useState<Client|null>(null);
 const [newKey,setNewKey]=useState("");
 const [clientId,setClientId]=useState("");
 const [selectedExams,setSelectedExams]=useState<string[]>([]);
 const [editSlug,setEditSlug]=useState("");
 const [manifestText,setManifestText]=useState("");
 const [confirm,setConfirm]=useState<{label:string;payload:Record<string,unknown>}|null>(null);
 async function load(){setData(await api<Snapshot>({action:"admin"}));}
 useEffect(()=>{void getStatus().then(next=>{setStatus(next);if(next.user?.admin)return load();}).catch(error=>setError((error as Error).message));},[]);
 async function act(payload:Record<string,unknown>,message?:string){
  setBusy(true);setError("");setNotice("");
  try{
   const result=await api<{key?:string}>(payload);
   if(result.key)setNewKey(result.key);
   await load();setNotice(message||t("Changes saved.","Изменения сохранены.","Өзгерістер сақталды."));setConfirm(null);
   return true;
  }catch(error){setError((error as Error).message);return false;}
  finally{setBusy(false);}
 }
 function dangerous(label:string,payload:Record<string,unknown>){setConfirm({label,payload});}
 const click=(label:string,action:()=>void)=><button type="button" className="button outline admin-action" onClick={action} disabled={busy}>{label}</button>;
 function form(event:FormEvent<HTMLFormElement>,handler:(values:FormData)=>void){event.preventDefault();handler(new FormData(event.currentTarget));}
 const date=(value:string|null)=>value?new Date(value).toLocaleDateString(lang):"—";
 const stamp=(value:string)=>new Date(value).toLocaleString(lang);
 const name=(id:string)=>data?.clients.find(client=>client.id===id)?.name||id.slice(0,8);
 const matches=(...values:(string|undefined|null)[])=>values.join(" ").toLowerCase().includes(search.trim().toLowerCase());
 const pickClient=(value?:string,onChange?:(id:string)=>void)=><label>{t("Client","Клиент","Клиент")}<select name="client" required value={value} onChange={event=>onChange?.(event.target.value)} defaultValue={value===undefined?"":undefined}><option value="">{t("Choose a client","Выберите клиента","Клиентті таңдаңыз")}</option>{data?.clients.map(client=><option key={client.id} value={client.id}>{client.name}</option>)}</select></label>;
 const changeTab=(next:Section)=>{setSection(next);setSearch("");setFilter("");setNotice("");setError("");};
 const revenue=data?Object.entries(data.payments.reduce<Record<string,number>>((all,row)=>({...all,[row.currency]:(all[row.currency]||0)+row.amount_minor}),{})):[];
 const scored=data?.submissions.flatMap(item=>item.band===null?[]:[item.band])||[];
 const completed=(data?.submissions||[]).filter(item=>item.finished_at);
 const completeRuns=[...new Set(completed.flatMap(item=>item.run_id?[item.run_id]:[]))].filter(run=>completed.filter(item=>item.run_id===run).length===4).length;
 return <PageShell><PageHeading eyebrow={t("OWNER WORKSPACE","КАБИНЕТ ВЛАДЕЛЬЦА","ИЕСІНІҢ КАБИНЕТІ")} title={t("ADMINISTRATION","УПРАВЛЕНИЕ","БАСҚАРУ")} description={t("Manage clients, payments, access and exam material.","Управляйте клиентами, оплатами, доступом и экзаменами.","Клиенттерді, төлемдерді, кіру рұқсаттарын және емтихандарды басқарыңыз.")}/>
  <section className="wrap standard-section admin">
   <ErrorMessage>{error}</ErrorMessage>
   {notice&&<p className="success-message" role="status"><Check size={16}/> {notice}</p>}
   {!status?<p role="status">{t("Checking access…","Проверяем доступ…","Рұқсат тексерілуде…")}</p>:!status.user?.admin?
     <div className="paper-panel narrow"><ShieldCheck size={30}/><p>{t("Sign in with an authorised administrator account to open this workspace.","Войдите под учётной записью администратора.","Бұл бөлімді ашу үшін әкімші аккаунтына кіріңіз.")}</p><Link href="/account?return=/admin" className="button primary">{t("SIGN IN","ВОЙТИ","КІРУ")}<ArrowUpRight size={16}/></Link></div>:
     !data?<p role="status">{t("Loading records…","Загружаем данные…","Жазбалар жүктелуде…")}</p>:<>
    <div className="admin-metrics">
      {[ [data.clients.length,t("Clients","Клиенты","Клиенттер")], [data.clients.filter(client=>!client.blocked_at&&data.sessions.some(row=>row.client_id===client.id&&!row.revoked_at&&Date.parse(row.expires_at)>data.asOf&&data.keys.some(key=>key.id===row.key_digest&&!["REVOKED","EXPIRED"].includes(metricKey(key,data.asOf))))).length,t("Active clients","Активные клиенты","Белсенді клиенттер")],
      [data.keys.filter(row=>metricKey(row,data.asOf)==="CREATED").length,t("Unused keys","Неиспользованные ключи","Қолданылмаған кілттер")], [data.keys.filter(row=>row.redeemed_at).length,t("Activated keys","Активированные ключи","Іске қосылған кілттер")],
      [data.keys.filter(row=>row.revoked_at).length,t("Revoked keys","Заблокированные ключи","Кері қайтарылған кілттер")], [completed.length,t("Completed sections","Завершённые разделы","Аяқталған бөлімдер")],
      [completeRuns,t("Completed mocks","Завершённые пробники","Аяқталған сынақтар")],
      [scored.length?formatBand(scored.reduce((a,b)=>a+b,0)/scored.length):"—",t("Average skill band","Средний Band навыка","Дағдының орташа балы")],
      [revenue.map(([currency,value])=>amount(value,currency,lang)).join(" · ")||"—",t("Recorded revenue","Подтверждённая выручка","Тіркелген кіріс")],
      [data.usage.filter(entry=>entry.scope==="ai-global").reduce((sum,row)=>sum+row.count,0),t("AI calls reserved","Зарезервированные вызовы ИИ","ЖИ шақырулары")],
      ].map(([value,label])=><div key={label}><strong>{value}</strong><span>{label}</span></div>)}
    </div>
    <nav className="admin-tabs" aria-label={t("Administration sections","Разделы управления","Басқару бөлімдері")}>
      {navigation.map(([id,en,ru,kk])=><button key={id} className={`button ${section===id?"primary":"outline"}`} aria-pressed={section===id} onClick={()=>changeTab(id)}>{t(en,ru,kk)}</button>)}
    </nav>
    {section!=="settings"&&<div className="admin-filters"><label><Search size={17}/><input aria-label={t("Search records","Поиск по записям","Жазбаларды іздеу")} placeholder={t("Search records","Поиск по записям","Жазбаларды іздеу")} value={search} onChange={event=>setSearch(event.target.value)}/></label>
      {section==="keys"&&<select aria-label={t("Access status","Статус доступа","Кіру күйі")} value={filter} onChange={event=>setFilter(event.target.value)}><option value="">{t("All statuses","Все статусы","Барлық күйлер")}</option>{["CREATED","ACTIVE","EXPIRED","REVOKED","COMPLETED"].map(item=><option key={item}>{item}</option>)}</select>}
      {section==="results"&&<select aria-label={t("Skill","Навык","Дағды")} value={filter} onChange={event=>setFilter(event.target.value)}><option value="">{t("All skills","Все навыки","Барлық дағдылар")}</option>{skills.map(skill=><option key={skill} value={skill}>{t(...skillNames[skill])}</option>)}</select>}
    </div>}
    {section==="clients"&&<>
     <Grid head={[t("Client","Клиент","Клиент"),t("Contact","Контакт","Байланыс"),t("Created","Создан","Жасалған"),t("Actions","Действия","Әрекеттер")]} rows={data.clients.filter(client=>matches(client.name,client.contact)).map(client=>({key:client.id,cells:[
      <span key="client"><b>{client.name}</b>{client.blocked_at&&<span className="access-marker">{t("Blocked","Заблокирован","Бұғатталған")}</span>}</span>,client.contact||"—",date(client.created_at),
      <div className="action-row" key="actions">{click(t("Edit","Редактировать","Өңдеу"),()=>setEditing(client))}
      {click(client.blocked_at?t("Unblock","Разблокировать","Бұғаттан шығару"):t("Block","Заблокировать","Бұғаттау"),()=>dangerous(t("Change the client’s access status?","Изменить доступ клиента?","Клиенттің кіру күйін өзгерту керек пе?"),{action:"control",command:client.blocked_at?"unblock":"block",id:client.id}))}
      {click(t("Erase learner data","Удалить данные ученика","Оқушы деректерін өшіру"),()=>dangerous(t("Erase this client’s profile, recordings, and attempts?","Удалить профиль, записи и попытки этого клиента?","Клиенттің профилін, жазбаларын және талпыныстарын өшіру керек пе?"),{action:"erase",id:client.id}))}</div>
     ]}))}/>
     <form key={editing?.id||"new"} className="paper-panel form-stack admin-form" onSubmit={event=>form(event,async values=>{if(await act({action:"client",id:editing?.id,name:values.get("name"),contact:values.get("contact")})){setEditing(null);if(!editing)(event.target as HTMLFormElement).reset();}})}>
      <h2>{editing?t("Edit client","Редактировать клиента","Клиентті өңдеу"):t("New client","Новый клиент","Жаңа клиент")}</h2>
      <label>{t("Name or reference","Имя или обозначение","Аты немесе белгісі")}<input name="name" required maxLength={100} defaultValue={editing?.name}/></label>
      <label>{t("Contact (optional)","Контакт (необязательно)","Байланыс (міндетті емес)")}<input name="contact" maxLength={180} defaultValue={editing?.contact}/></label>
      <div className="action-row"><button className="button primary" disabled={busy}>{t("SAVE CLIENT","СОХРАНИТЬ КЛИЕНТА","КЛИЕНТТІ САҚТАУ")}<Plus size={16}/></button>{editing&&click(t("Cancel","Отмена","Бас тарту"),()=>setEditing(null))}</div>
     </form>
    </>}
    {section==="keys"&&<>
     {newKey&&<div className="paper-panel"><h2>{t("New key","Новый ключ","Жаңа кілт")}</h2><p className="admin-code mono" role="status">{newKey}</p><button className="button outline" onClick={()=>void navigator.clipboard.writeText(newKey).then(()=>setNotice(t("Copied.","Скопировано.","Көшірілді."))).catch(()=>setError(t("Select and copy the key manually.","Выделите и скопируйте ключ вручную.","Кілтті белгілеп, қолмен көшіріңіз.")))}><Clipboard size={16}/>{t("Copy key","Скопировать ключ","Кілтті көшіру")}</button></div>}
     <Grid head={[t("Client","Клиент","Клиент"),t("Scope","Доступ","Рұқсат"),t("Status","Статус","Күй"),t("Expiry","Срок","Мерзім"),t("Attempts","Попытки","Талпыныстар"),t("Actions","Действия","Әрекеттер")]}
      rows={data.keys.filter(key=>(!filter||metricKey(key,data.asOf)===filter)&&matches(key.exam_id,key.label,name(key.commercial?.client_id||""))).map(key=>({key:key.id,cells:[
       name(key.commercial?.client_id||""),key.commercial?.scopes.map(scope=>scope.examId+(scope.skill?"/"+scope.skill:"")).join(", ")||key.exam_id,
       metricKey(key,data.asOf),date(key.expires_at),key.commercial?.remaining??"∞",<div className="action-row" key="actions">
        {click(t("Revoke","Отозвать","Қайтару"),()=>dangerous(t("Revoke this access key?","Отозвать ключ доступа?","Осы кілтті қайтару керек пе?"),{action:"control",command:"revokeKey",id:key.id}))}
        {click(t("Reset activation","Сбросить активацию","Белсендіруді қалпына келтіру"),()=>dangerous(t("Reset the key and revoke its current browser session?","Сбросить ключ и отозвать текущую сессию браузера?","Кілтті қалпына келтіріп, ағымдағы браузер сессиясын тоқтату керек пе?"),{action:"control",command:"reset",id:key.id}))}
        <form className="action-row" onSubmit={event=>form(event,values=>void act({action:"control",command:"extend",id:key.id,date:new Date(`${values.get("expiry")}T23:59:59`).toISOString()}))}><input aria-label={t("New expiration date","Новый срок","Жаңа мерзім")} name="expiry" type="date" min={new Date().toISOString().slice(0,10)} required/><button className="button outline" disabled={busy}>{t("Set expiry","Установить срок","Мерзімді орнату")}</button></form>
       </div>,
      ]}))}/>
     <form className="paper-panel form-stack admin-form" onSubmit={event=>form(event,values=>{
      const scopes=selectedExams.map(examId=>({examId,skill:values.get(`skill-${examId}`)||null}));
      if(!scopes.length){setError(t("Select at least one exam.","Выберите хотя бы один экзамен.","Кемінде бір емтихан таңдаңыз."));return;}
      void act({action:"issueKey",clientId,paymentId:values.get("payment"),scopes,days:Number(values.get("days")),remaining:values.get("attempts")?Number(values.get("attempts")):null,subscription:values.get("subscription")==="on",label:values.get("label")});
     })}>
      <h2>{t("Issue an access key","Выдать ключ доступа","Кіру кілтін беру")}</h2>{pickClient(clientId,setClientId)}
      <label>{t("Confirmed payment","Подтверждённая оплата","Расталған төлем")}<select name="payment" required defaultValue=""><option value="">{t("Choose a payment","Выберите оплату","Төлемді таңдаңыз")}</option>{data.payments.filter(row=>row.client_id===clientId).map(row=><option key={row.id} value={row.id}>{amount(row.amount_minor,row.currency,lang)} · {date(row.paid_at)}</option>)}</select></label>
      <fieldset className="admin-scope"><legend>{t("Exam permissions","Доступ к экзаменам","Емтиханға рұқсат")}</legend>{data.catalogue.filter(exam=>exam.access==="key").map(exam=><div key={exam.id}><label><input type="checkbox" checked={selectedExams.includes(exam.id)} onChange={event=>setSelectedExams(old=>event.target.checked?[...old,exam.id]:old.filter(id=>id!==exam.id))}/>{exam.title}</label><select name={`skill-${exam.id}`} aria-label={exam.title+" section"}><option value="">{t("Full exam","Полный экзамен","Толық емтихан")}</option>{skills.map(skill=><option key={skill} value={skill}>{t(...skillNames[skill])}</option>)}</select></div>)}</fieldset>
      <label>{t("Valid for (days)","Срок (дней)","Мерзімі (күн)")}<input name="days" type="number" min={1} max={365} defaultValue={30} required/></label>
      <label>{t("Exam attempts (empty for unlimited)","Лимит попыток (пусто — без лимита)","Талпыныс шегі (бос болса, шексіз)")}<input name="attempts" type="number" min={1} max={999}/></label>
      <label className="check-label"><input name="subscription" type="checkbox"/>{t("Subscription period","Период подписки","Жазылым мерзімі")}</label>
      <label>{t("Internal label","Примечание для администратора","Әкімші ескертпесі")}<input name="label" maxLength={100}/></label>
      <button className="button primary" disabled={busy}>{t("GENERATE KEY","СОЗДАТЬ КЛЮЧ","КІЛТ ЖАСАУ")}<Plus size={16}/></button>
     </form>
    </>}
    {section==="sessions"&&<Grid head={[t("Client","Клиент","Клиент"),t("Created","Создана","Жасалған"),t("Status","Статус","Күй"),t("Actions","Действия","Әрекеттер")]} rows={data.sessions.filter(session=>session.key_digest&&matches(name(session.client_id),session.id.slice(0,8))).map(session=>({key:session.id,cells:[name(session.client_id),stamp(session.created_at),
     session.revoked_at?"REVOKED":Date.parse(session.expires_at)<=data.asOf?"EXPIRED":"ACTIVE",
     !session.revoked_at&&click(t("Revoke session","Отозвать сессию","Сессияны тоқтату"),()=>dangerous(t("Close this browser session?","Закрыть сессию браузера?","Осы браузер сессиясын жабу керек пе?"),{action:"control",command:"revokeSession",id:session.id})),
    ]}))}/>}
    {section==="exams"&&<>
      <Grid head={[t("Exam","Экзамен","Емтихан"),t("Licence","Лицензия","Лицензия"),t("Publication","Публикация","Жариялау")]} rows={data.papers.filter(paper=>matches(paper.title,paper.slug)).map(paper=>({key:paper.slug,cells:[
       <span key="paper"><b>{paper.title}</b><br/>{paper.slug}</span>,paper.license,<div key="draft-actions" className="action-row">{click(paper.published?t("Unpublish","Снять с публикации","Жарияланымды алып тастау"):t("Publish","Опубликовать","Жариялау"),
        ()=>dangerous(t("Change the publication status?","Изменить статус публикации?","Жарияланым күйін өзгерту керек пе?"),{action:"publish",slug:paper.slug,published:!paper.published}))}
        {!paper.published&&click(t("Edit draft","Редактировать черновик","Нобайды өңдеу"),()=>void api({action:"adminManifest",slug:paper.slug}).then(manifest=>{setEditSlug(paper.slug);setManifestText(JSON.stringify(manifest,null,2));}).catch(error=>setError((error as Error).message)))}
       </div>,
      ]}))}/>
      <form className="paper-panel form-stack admin-form" onSubmit={event=>form(event,async values=>{
       try{
        const file=values.get("file");
        const raw=file instanceof File&&file.size?await file.text():String(values.get("manifest")||"");
        if(raw.length>3_900_000) throw new Error(t("The manifest is too large.","JSON слишком большой.","JSON тым үлкен."));
        const manifest=JSON.parse(raw);
        if(editSlug&&manifest.slug!==editSlug)throw new Error(t("Keep this draft’s slug when editing.","При редактировании сохраните идентификатор черновика.","Нобайды өңдегенде идентификаторын сақтаңыз."));
        if(await act({action:"import",manifest,published:values.get("published")==="on",replace:Boolean(editSlug)})){setEditSlug("");setManifestText("");}
       }catch(error){setError((error as Error).message);}
      })}>
       <h2>{editSlug?t("Edit exam draft","Редактировать экзамен","Емтихан нобайын өңдеу"):t("Import exam JSON","Импорт экзамена JSON","Емтихан JSON импорттау")}</h2><p>{t("Upload the audio and optional diagrams to the private materials bucket first. Use a new slug when publishing revised content.","Сначала загрузите аудио и изображения в закрытый бакет материалов. Для исправленной версии используйте новый идентификатор.","Алдымен аудио мен суреттерді жабық қоймаға жүктеңіз. Өңделген нұсқаға жаңа идентификатор беріңіз.")}</p>
       <label>{t("JSON file","Файл JSON","JSON файлы")}<input name="file" type="file" accept=".json,application/json"/></label>
       <label>{t("Or paste JSON","Или вставьте JSON","Немесе JSON енгізіңіз")}<textarea name="manifest" rows={editSlug?12:5} value={manifestText} onChange={event=>setManifestText(event.target.value)}/></label>
       <label className="check-label"><input name="published" type="checkbox"/>{t("Publish after validation","Опубликовать после проверки","Тексергеннен кейін жариялау")}</label>
       <div className="action-row"><button className="button primary" disabled={busy}>{editSlug?t("SAVE DRAFT","СОХРАНИТЬ ЧЕРНОВИК","НОБАЙДЫ САҚТАУ"):t("VALIDATE AND IMPORT","ПРОВЕРИТЬ И ИМПОРТИРОВАТЬ","ТЕКСЕРУ ЖӘНЕ ИМПОРТТАУ")}<Plus size={16}/></button>
       {editSlug&&click(t("Cancel","Отмена","Бас тарту"),()=>{setEditSlug("");setManifestText("");})}</div>
      </form>
    </>}
    {section==="results"&&<Grid head={[t("Learner","Ученик","Оқушы"),t("Exam","Экзамен","Емтихан"),t("Skill","Навык","Дағды"),t("Completed","Завершён","Аяқталған"),"Band","Raw"]} rows={data.submissions.filter(row=>(!filter||row.skill===filter)&&matches(name(row.user_id),row.exam_id,row.skill)).map(row=>({key:row.id,cells:[name(row.user_id),row.exam_id,t(...skillNames[row.skill]),date(row.finished_at),row.band==null?"—":formatBand(row.band),row.raw??"—"]}))}/>}
    {section==="payments"&&<>
      <Grid head={[t("Client","Клиент","Клиент"),t("Amount","Сумма","Сома"),t("Date","Дата","Күні"),t("Purpose","Назначение","Мақсаты")]} rows={data.payments.filter(row=>matches(name(row.client_id),row.currency,row.memo)).map(row=>({key:row.id,cells:[name(row.client_id),amount(row.amount_minor,row.currency,lang),date(row.paid_at),row.memo||"—"]}))}/>
      <form className="paper-panel form-stack admin-form" onSubmit={event=>form(event,values=>void act({action:"payment",clientId:values.get("client"),amount:Math.round(Number(values.get("amount"))*100),currency:values.get("currency"),memo:values.get("memo"),date:new Date(`${values.get("date")}T12:00:00`).toISOString()}))}>
       <h2>{t("Confirm a manual payment","Подтвердить оплату вручную","Төлемді қолмен растау")}</h2>{pickClient()}
       <label>{t("Amount","Сумма","Сома")}<input name="amount" type="number" min=".01" max="10000000" step=".01" required/></label>
       <label>{t("Currency","Валюта","Валюта")}<select name="currency"><option>KZT</option><option>USD</option><option>EUR</option><option>GBP</option></select></label>
       <label>{t("Date paid","Дата оплаты","Төлем күні")}<input name="date" type="date" defaultValue={new Date().toISOString().slice(0,10)} required/></label>
       <label>{t("Purpose","Назначение","Мақсаты")}<input name="memo" maxLength={160}/></label>
       <button className="button primary" disabled={busy}>{t("RECORD PAYMENT","ЗАПИСАТЬ ОПЛАТУ","ТӨЛЕМДІ ТІРКЕУ")}<Check size={16}/></button>
      </form>
    </>}
    {section==="usage"&&<><Grid head={[t("Feature","Функция","Функция"),t("Date (UTC)","Дата (UTC)","Күні (UTC)"),t("Requests counted","Учтено запросов","Есептелген сұраулар")]} rows={data.usage.filter(row=>matches(row.scope,row.day)).map(row=>({key:`${row.subject}:${row.scope}:${row.day}`,cells:[row.scope,row.day,row.count]}))}/>
     <div className="heading-rule"><h2>{t("API events","События API","API оқиғалары")}</h2></div>
     <Grid head={[t("Feature","Функция","Функция"),t("Model","Модель","Модель"),t("Status","Статус","Күй"),t("Tokens in / out","Токены вход / выход","Кіріс / шығыс токендері"),t("Time","Время","Уақыт")]} rows={data.aiEvents.filter(row=>matches(row.feature,row.model,row.status)).map(row=>({key:row.id,cells:[row.feature,row.model,row.status,`${row.input_tokens??"—"} / ${row.output_tokens??"—"}`,stamp(row.created_at)]}))}/>
    </>}
    {section==="settings"&&<>
      <SystemHealth/>
      <div className="paper-panel compact"><p>APP_URL · {data.configuration.origin||"—"}</p><p>OPENAI_API_KEY · {data.configuration.ai?t("Configured","Настроен","Қосылған"):t("Unavailable","Не настроен","Қосылмаған")}</p><p>BANDROOM_CONTACT · {data.configuration.contact||"—"}</p><p>{t("Interface languages","Языки интерфейса","Интерфейс тілдері")} · EN / RU / KZ</p></div>
      <form className="paper-panel form-stack admin-form" onSubmit={event=>form(event,values=>void act({action:"settings",contact:values.get("contact"),languages:["en",...values.getAll("language")],ai_daily_limit:Number(values.get("limit"))}))}>
       <label>{t("Public contact","Публичный контакт","Жария байланыс")}<input name="contact" defaultValue={data.configuration.contact} maxLength={180}/></label>
       <label className="check-label"><input name="language" type="checkbox" value="ru" defaultChecked={data.configuration.languages.includes("ru")}/>Русский</label>
       <label className="check-label"><input name="language" type="checkbox" value="kk" defaultChecked={data.configuration.languages.includes("kk")}/>Қазақша</label>
       <label>{t("Daily AI call limit","Дневной лимит вызовов ИИ","ЖИ шақыруларының тәуліктік шегі")}<input name="limit" type="number" min={1} max={1000} defaultValue={data.configuration.ai_daily_limit} required/></label>
       <button className="button primary" disabled={busy}>{t("SAVE SETTINGS","СОХРАНИТЬ НАСТРОЙКИ","БАПТАУЛАРДЫ САҚТАУ")}</button>
      </form>
      <div className="heading-rule"><h2>{t("Audit log","Журнал действий","Әрекеттер журналы")}</h2></div>
      <Grid head={[t("Action","Действие","Әрекет"),t("Record","Запись","Жазба"),t("Time","Время","Уақыт")]} rows={data.auditLogs.map(row=>({key:row.id,cells:[row.action,row.subject,stamp(row.created_at)]}))}/>
    </>}
   </>}
   {confirm&&<div className="action-overlay"><div className="paper-panel action-dialog" role="alertdialog" aria-modal="true" aria-labelledby="owner-confirm"><h2 id="owner-confirm">{confirm.label}</h2><ErrorMessage>{error}</ErrorMessage><div className="action-row"><button autoFocus className="button outline" onClick={()=>setConfirm(null)}>{t("Cancel","Отмена","Бас тарту")}</button><button className="button primary" onClick={()=>void act(confirm.payload)} disabled={busy}>{t("Confirm","Подтвердить","Растау")}</button></div></div></div>}
  </section>
 </PageShell>;
}
