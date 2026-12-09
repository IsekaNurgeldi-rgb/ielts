"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect,useState,type FormEvent,type ReactNode } from "react";
import { ArrowDown,ArrowRight,ArrowUpRight,BookOpen,KeyRound,LogOut,Send } from "lucide-react";
import { CartesianGrid,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis } from "recharts";
import { exams,formatBand,bandOptions,overallBand,skillNames,skills,type Skill } from "@/lib/exams";
import { vocabulary } from "@/lib/vocabulary";
import { api,getStatus,type Status } from "./api";
import { ErrorMessage } from "./catalogue";
import { useLanguage } from "./language";
import { PageHeading,PageShell } from "./shell";

type Profile = {target:number;vocabulary:string[]};
type Summary = {id:string;examId:string;skill:Skill;mode:"exam"|"practice";runId:string|null;startedAt:string;finishedAt:string|null;band:number|null;raw:number|null};
type Dashboard = {remaining:number|null;expiresAt:string|null;profile:Profile;attempts:Summary[];access:string[];ai:boolean;user:NonNullable<Status["user"]>};
function InternalPage({eyebrow,title,description,children}:{eyebrow:string;title:string;description:string;children:ReactNode}) {
  return <PageShell><PageHeading eyebrow={eyebrow} title={title} description={description}/><section className="wrap standard-section">{children}</section></PageShell>;
}
function useStatus() {
  const [status,setStatus]=useState<Status|null>(null);
  const [error,setError]=useState("");
  const refresh=()=>{setError("");return getStatus().then(setStatus).catch(failure=>setError((failure as Error).message));};
  useEffect(()=>{void refresh();},[]);
  return {status,error,refresh};
}
function AuthGate({status,children,text}:{status:Status|null;children:ReactNode;text?:string}) {
  const {t}=useLanguage();
  if(!status) return <p role="status">{t("Connecting…","Подключаемся…")}</p>;
  if(status.user || status.preview || status.connected) return children;
  return <div className="paper-panel narrow"><p>{text || t("Sign in to continue.","Войдите, чтобы продолжить.")}</p><Link className="button primary" href={`/account?return=${encodeURIComponent(typeof window!=="undefined"?window.location.pathname:"/progress")}`}>{t("SIGN IN","ВОЙТИ")}<ArrowUpRight size={16}/></Link></div>;
}
export function Account() {
  const {t}=useLanguage();
  const router=useRouter();
  const {status,error,refresh}=useStatus();
  const [pending,setPending]=useState(false);
  const [failure,setFailure]=useState("");
  async function account(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFailure("");setPending(true);
    const form=new FormData(event.currentTarget);
    try {
      const response=await api<{signedIn:boolean}>({action:"signIn",email:form.get("email"),password:form.get("password")});
      if(response.signedIn) {
        const redirect=new URLSearchParams(window.location.search).get("return");
        router.push(redirect&&/^\/(?!\/)[a-zA-Z0-9/_-]*$/.test(redirect)?redirect:"/progress");
      }
    } catch(error){setFailure((error as Error).message);}
    finally { setPending(false); }
  }
  async function signOut() {
    try {await api({action:"signOut"});await refresh();} catch(error){setFailure((error as Error).message);}
  }
  return <InternalPage eyebrow={t("MEMBER ACCESS","ДОСТУП УЧАСТНИКАМ")} title={t("YOUR ACCOUNT","ВАШ АККАУНТ")} description={t("Keep exam access and your practice history together.", "Здесь хранятся доступ к экзаменам и история практики.")}>
    <ErrorMessage>{error}</ErrorMessage>
    {status?.preview ? <div className="paper-panel narrow"><h2>{t("Guest preview","Гостевой предпросмотр")}</h2><p>{t("Your current browser can start the open mock exam and retain progress. Account registration becomes available when the owner connects Supabase.","В этом браузере можно проходить открытый экзамен и сохранять прогресс. Регистрация появится, когда владелец подключит Supabase.")}</p><Link href="/progress" className="button primary">{t("OPEN MY PROGRESS","ОТКРЫТЬ ПРОГРЕСС")}<ArrowRight size={16}/></Link></div>:
    status?.user?.admin?<div className="paper-panel narrow"><p>{status.user.email}</p><div className="action-row"><button className="button outline" onClick={signOut}><LogOut size={16}/>{t("Sign out","Выйти")}</button>{status.user.admin&&<Link className="button primary" href="/admin">{t("Administration","Управление")}<ArrowUpRight size={16}/></Link>}</div><ErrorMessage>{failure}</ErrorMessage></div>:
    <div className="tutor-workspace"><form className="paper-panel form-stack" onSubmit={account}><h2>{t("Administrator sign-in","Вход администратора")}</h2><label>{t("Email","Электронная почта")}<input type="email" name="email" required autoComplete="email"/></label><label>{t("Password","Пароль")}<input required minLength={8} maxLength={128} name="password" type="password" autoComplete="current-password"/></label><button className="button primary" disabled={pending||!status?.connected}>{t("SIGN IN","ВОЙТИ")}<ArrowRight size={16}/></button><ErrorMessage>{failure}</ErrorMessage></form><div className="paper-panel"><h2>{t("Learner access","Доступ ученика")}</h2><p>{t("Activate your individual key directly in this browser.","Активируйте индивидуальный ключ прямо в этом браузере.")}</p><Link href="/activate" className="button outline">{t("Activate Access","Активировать доступ")}<ArrowUpRight size={16}/></Link></div></div>}

  </InternalPage>;
}
export function Activate() {
  const {t}=useLanguage();
  const {status,error}=useStatus();
  const [key,setKey]=useState("");
  const [pending,setPending]=useState(false);
  const [failure,setFailure]=useState("");
  const [exam,setExam]=useState("");
  async function activate(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setPending(true);setFailure("");
    try{const data=await api<{examId:string}>({action:"activate",key});setExam(data.examId);setKey("");}
    catch(error){setFailure((error as Error).message);}
    finally{setPending(false);}
  }
  return <InternalPage eyebrow={t("INDIVIDUAL ACCESS","ИНДИВИДУАЛЬНЫЙ ДОСТУП")} title={t("ACTIVATE ACCESS","АКТИВИРОВАТЬ ДОСТУП")} description={t("Enter your individual key to unlock access in this browser.", "Введите индивидуальный ключ, чтобы открыть доступ в этом браузере.")}>
    <ErrorMessage>{error}</ErrorMessage>

      <form className="paper-panel form-stack narrow" onSubmit={activate}><KeyRound size={28} strokeWidth={1.4}/><label>{t("Activation key","Ключ активации")}<input value={key} onChange={e=>setKey(e.target.value)} required minLength={10} maxLength={100} autoCapitalize="characters" spellCheck={false} placeholder="BR-XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX"/></label>
        <button className="button primary" disabled={pending||!status}>{t("ACTIVATE KEY","АКТИВИРОВАТЬ КЛЮЧ")}<ArrowRight size={16}/></button>
        <p>{t("Keep this browser’s cookies to retain access. Contact the organiser if you change devices.","Сохраняйте cookies этого браузера. При смене устройства обратитесь к организатору.")}</p>
        <ErrorMessage>{failure}</ErrorMessage>{exam&&<Link className="text-link success-message" href={`/exams/${exam}`}>{t("Access activated. Open your exam","Доступ открыт. Перейти к экзамену")}<ArrowUpRight size={16}/></Link>}
      </form>
  </InternalPage>;
}

export function Progress() {
  const {lang,t}=useLanguage();
  const {status,error,refresh}=useStatus();
  const [dash,setDash]=useState<Dashboard|null>(null);
  const [failure,setFailure]=useState("");
  const [selected,setSelected]=useState<Skill>("reading");
  const [saving,setSaving]=useState(false);
  useEffect(()=>{
    if(status?.user||status?.preview||status?.connected)
      api<Dashboard>({action:"dashboard"}).then(setDash).catch(failure=>setFailure((failure as Error).message));
  },[status]);
  async function target(value:number){
    setSaving(true);setFailure("");
    try {const newProfile=await api<Profile>({action:"profile",target:value});setDash(old=>old&&({...old,profile:newProfile}));}
    catch(error){setFailure((error as Error).message);}
    finally{setSaving(false);}
  }
  const history=dash?.attempts.filter(row=>row.finishedAt)||[];
  const active=dash?.attempts.filter(row=>!row.finishedAt)||[];
  const last=skills.map(skill=>history.find(row=>row.skill===skill&&row.band!==null));
  const weakest=[...last].filter((row):row is Summary=>row!==undefined).sort((a,b)=>a.band!-b.band!)[0];
  const charts=history.filter(row=>row.skill===selected&&row.band!==null).slice(0,12).reverse().map((row,i)=>({n:i+1,band:row.band}));
  const latestRuns=[...new Set(history.filter(row=>row.runId).map(row=>row.runId))].map(run=>history.filter(row=>row.runId===run)).filter(run=>run.length===4);
  const complete=latestRuns.find(run=>run.every(row=>row.band!==null));
  const partial=dash?.attempts.find(row=>row.runId&&row.finishedAt&&dash.attempts.filter(r=>r.runId===row.runId).length<4);
  return <InternalPage eyebrow={t("YOUR RECORD","ВАША ИСТОРИЯ")} title={t("MY PROGRESS","МОЙ ПРОГРЕСС")} description={t("Review past attempts, track your bands and choose what to practise next.", "Просматривайте попытки, следите за баллами и выбирайте следующую тренировку.")}>
    <ErrorMessage>{error||failure}</ErrorMessage>
    {error||failure?<button className="button outline" onClick={()=>{setFailure("");void refresh();}}>{t("Try again","Повторить","Қайталау")}</button>:<AuthGate status={status}>{!dash?<p role="status">{t("Loading your record…","Загружаем историю…")}</p>:<>
      <div className="progress-top">
        <div className="paper-panel progress-target"><label>{t("Target band","Целевой балл")}<select disabled={saving} value={dash.profile.target} onChange={e=>void target(Number(e.target.value))}>{bandOptions.map(number=><option key={number} value={number}>{formatBand(number)}</option>)}</select></label><div><p>{t("Latest overall estimate","Последний итоговый прогноз")}</p><strong>{complete?formatBand(overallBand(complete.map(row=>row.band!))):"—"}</strong></div></div>
        <div className="paper-panel progress-advice"><div className="eyebrow"><span/>{t("NEXT PRACTICE","СЛЕДУЮЩАЯ ТРЕНИРОВКА")}</div><h2>{weakest?t(...skillNames[weakest.skill]):t("Find your starting point","Определите свой уровень")}</h2><p>{weakest?t("Start with your lowest recent band. Use the last review to choose which question types to practise.", "Начните с навыка с самым низким последним баллом. По разбору выберите типы заданий для практики."):t("Complete a section to get your first recommendation.","Пройдите раздел, чтобы получить первую рекомендацию.")}</p><Link className="text-link" href={weakest?`/practice/${weakest.skill}`:"/exams/academic-01"}>{t("Open practice materials","К материалам")}<ArrowUpRight size={16}/></Link></div>
      </div>
      <div className="progress-bands">{skills.map((skill,i)=><div key={skill}><span>{t(...skillNames[skill])}</span><strong>{last[i]?.band!=null?formatBand(last[i]!.band!):"—"}</strong></div>)}</div>
      <div className="heading-rule"><h2>{t("Band history","Динамика баллов")}</h2><select aria-label={t("Skill","Навык")} value={selected} onChange={e=>setSelected(e.target.value as Skill)}>{skills.map(skill=><option key={skill} value={skill}>{t(...skillNames[skill])}</option>)}</select></div>
      {charts.length?<div className="chart" aria-label={t("Band history chart","График динамики баллов")}><ResponsiveContainer width="100%" height={230}><LineChart data={charts}><CartesianGrid stroke="#ded4c4" vertical={false}/><XAxis dataKey="n"/><YAxis domain={[0,9]} ticks={[0,3,6,9]} width={30}/><Tooltip/><Line type="monotone" dataKey="band" stroke="#a53524" strokeWidth={2.5} dot={{r:4}} isAnimationActive={false}/></LineChart></ResponsiveContainer></div>:<p className="empty-state">{t("A chart will appear when this skill has a scored attempt.","График появится после первой оценённой попытки по этому навыку.")}</p>}
      <div className="heading-rule"><h2>{t("Attempt history","История попыток")}</h2></div>
      {partial&&<Link className="text-link" href={`/attempt/${partial.id}`}>{t("Continue your full mock","Продолжить полный экзамен")}<ArrowRight size={16}/></Link>}
      {[...active,...history].length?<div className="history-list">{[...active,...history].map(row=><div key={row.id} className="history-row"><div><strong>{t(...skillNames[row.skill])}</strong><p>{(status?.catalogue||exams).find(exam=>exam.id===row.examId)?.title||row.examId} · {row.mode==="exam"?t("Exam","Экзамен"):t("Practice","Практика")}</p></div><span>{new Date(row.startedAt).toLocaleDateString(lang==="ru"?"ru-RU":"en-GB")}</span><span>{row.band!==null?formatBand(row.band):"—"}</span><Link href={`/attempt/${row.id}`} className="text-link">{row.finishedAt?t("Review","Разбор"):t("Resume","Продолжить")}<ArrowUpRight size={15}/></Link></div>)}</div>:<p className="empty-state">{t("Your completed attempts will appear here.","Здесь появится история ваших попыток.")}</p>}
      <div className="heading-rule"><h2>{t("Your library","Ваша библиотека")}</h2></div>
      {dash.expiresAt&&<p className="inline-note">{t("Access until","Доступ до")} {new Date(dash.expiresAt).toLocaleDateString(lang)} · {t("Attempts remaining","Осталось попыток")} {dash.remaining??t("Unlimited","Без ограничений")}</p>}
      <details className="compact-tutor paper-panel"><summary>{t("Ask BANDROOM Tutor","Спросить BANDROOM Tutor")}</summary><TutorConversation status={status} compact/></details>

      <div className="action-row">{(status?.catalogue||exams).filter(exam=>exam.access==="open"||dash.access.includes(exam.id)).map(exam=><Link className="text-link" key={exam.id} href={`/exams/${exam.id}`}>{exam.title}<ArrowUpRight size={16}/></Link>)}<Link className="text-link" href="/vocabulary">{t("Saved vocabulary","Сохранённые слова")} ({dash.profile.vocabulary.length})<BookOpen size={16}/></Link></div>
    </>}</AuthGate>}
  </InternalPage>;
}

const topics=[
  {title:["Plan a Task 2 essay","План эссе Task 2"],body:["Identify every part of the question. Put one clear claim in each body paragraph, then explain it and support it with a specific example.","Выделите все части вопроса. В каждом основном абзаце сформулируйте одну мысль, объясните её и подкрепите конкретным примером."]},
  {title:["Find evidence in Reading","Ищите доказательства в Reading"],body:["Underline the key concept in a statement. Find a paraphrase in the passage. Mark Not Given if the passage gives evidence for neither the claim nor its opposite.","Подчеркните ключевую мысль. Найдите её перефразирование в тексте. Выберите Not Given, если текст не подтверждает и не опровергает утверждение."]},
  {title:["Develop a Speaking answer","Разверните устный ответ"],body:["Answer directly, give a reason and illustrate it with a specific detail. Practise changing the detail rather than memorising a script.","Ответьте прямо, объясните причину и добавьте конкретную деталь. Тренируйтесь менять детали вместо заучивания ответа."]},
];
function TutorConversation({status,compact=false}:{status:Status|null;compact?:boolean}) {
  const {t,lang}=useLanguage();
  const [messages,setMessages]=useState<{role:"user"|"assistant";content:string}[]>([]);
  const [input,setInput]=useState("");
  const [pending,setPending]=useState(false);
  const [failure,setFailure]=useState("");
  const enabled=Boolean(status?.ai&&!status.examActive&&(status.user?.member||status.user?.email||status.user?.admin));
  useEffect(()=>{
    if(enabled) void api<{messages:typeof messages}>({action:"conversation"}).then(data=>setMessages(data.messages)).catch(error=>setFailure((error as Error).message));
  },[enabled]);
  async function send(event:FormEvent) {
    event.preventDefault();if(!input.trim()) return;
    setPending(true);setFailure("");
    try {const data=await api<{messages:typeof messages}>({action:"chat",text:input.trim(),language:lang});setMessages(data.messages);setInput("");}
    catch(error){setFailure((error as Error).message);}
    finally{setPending(false);}
  }
  async function clear() {
    try{await api({action:"clearChat"});setMessages([]);}catch(error){setFailure((error as Error).message);}
  }
  if(status?.examActive)return <p>{t("Finish the active exam section to use coaching.","Завершите активный раздел, чтобы открыть помощь преподавателя.","Оқытушы көмегін ашу үшін белсенді бөлімді аяқтаңыз.")}</p>;
  if(!enabled) return <div>{!compact&&<h2>{t("Tutor chat","Чат с преподавателем")}</h2>}<p>{status?.ai?t("Activate individual access to use live chat.","Активируйте индивидуальный доступ, чтобы пользоваться чатом."):t("Chat becomes available when the owner connects OpenAI. You can use the technique notes on the tutor page now.","Чат станет доступен после подключения OpenAI. Советы по технике уже доступны на странице преподавателя.")}</p>{status?.ai&&<Link href="/activate" className="button outline">{t("Activate Access","Активировать доступ")}<ArrowUpRight size={16}/></Link>}</div>;
  return <>
    <div className="messages" aria-live="polite">{messages.length?messages.map((message,i)=><article key={i} className={message.role}><strong>{message.role==="assistant"?"BANDROOM":t("You","Вы")}</strong><p>{message.content}</p></article>):<p>{t("Ask a question about your IELTS preparation.","Задайте вопрос о подготовке к IELTS.")}</p>}</div>
    <div className="action-row">{topics.map(topic=><button key={topic.title[0]} type="button" className="button outline" onClick={()=>setInput(t(topic.title[0],topic.title[1]))}>{t(topic.title[0],topic.title[1])}</button>)}</div>
    <form className="form-stack" onSubmit={send}><label>{t("Your question","Ваш вопрос")}<textarea value={input} onChange={e=>setInput(e.target.value)} maxLength={3000} rows={3} required/></label>
    <div className="action-row"><button className="button primary" disabled={pending}>{pending?t("Thinking…","Готовим ответ…"):t("SEND QUESTION","ОТПРАВИТЬ ВОПРОС")}<Send size={16}/></button>{messages.length>0&&<button type="button" className="link-button" disabled={pending} onClick={()=>void clear()}>{t("Clear chat","Очистить чат")}</button>}</div><ErrorMessage>{failure}</ErrorMessage></form>
  </>;
}
export function Tutor() {
  const {t}=useLanguage();
  const {status,error}=useStatus();
  return <InternalPage eyebrow={t("GUIDED PRACTICE","ПРАКТИКА С ПОДСКАЗКАМИ")} title={t("AI TUTOR","ИИ-ПРЕПОДАВАТЕЛЬ")} description={t("Discuss exam technique, language and what to work on next.","Обсуждайте экзаменационные стратегии, английский язык и темы для практики.")}>
    <ErrorMessage>{error}</ErrorMessage>
    <div className="tutor-workspace"><div className="paper-panel"><TutorConversation status={status}/></div>{status&&!status.examActive&&<div><div className="eyebrow"><span/>{t("TECHNIQUE NOTES","СОВЕТЫ ПО ТЕХНИКЕ")}</div><div className="faq-list">{topics.map(topic=><details key={topic.title[0]}><summary>{t(topic.title[0],topic.title[1])}<ArrowDown size={16}/></summary><p>{t(topic.body[0],topic.body[1])}</p></details>)}</div><Link className="text-link" href="/vocabulary">{t("Academic vocabulary","Академический словарь")}<ArrowUpRight size={16}/></Link></div>}</div>
  </InternalPage>;
}

export function Vocabulary() {
  const {t,lang}=useLanguage();
  const {status,error}=useStatus();
  const [saved,setSaved]=useState<string[]>([]);
  const [onlySaved,setOnlySaved]=useState(false);
  const [pending,setPending]=useState(false);
  const [failure,setFailure]=useState("");
  useEffect(()=>{
    if(status?.user||status?.preview||status?.connected)
      api<Dashboard>({action:"dashboard"}).then(data=>setSaved(data.profile.vocabulary)).catch(failure=>setFailure((failure as Error).message));
  },[status]);
  async function mark(word:string) {
    setPending(true);setFailure("");
    try {const data=await api<Profile>({action:"profile",vocabulary:saved.includes(word)?saved.filter(entry=>entry!==word):[...saved,word]});setSaved(data.vocabulary);}
    catch(error){setFailure((error as Error).message);}
    finally{setPending(false);}
  }
  return <InternalPage eyebrow={t("LANGUAGE PRACTICE","ЯЗЫКОВАЯ ПРАКТИКА")} title={t("ACADEMIC VOCABULARY","АКАДЕМИЧЕСКИЙ СЛОВАРЬ")} description={t("Learn words in context and save those you want to revisit.","Учите слова в контексте и сохраняйте их для повторения.")}>
    <ErrorMessage>{error||failure}</ErrorMessage>
    <div className="action-row"><button type="button" className="button outline" aria-pressed={onlySaved} onClick={()=>setOnlySaved(!onlySaved)}>{onlySaved?t("Show all words","Все слова"):t("Show saved words","Сохранённые слова")} ({saved.length})</button></div>
    <div className="vocab-list">{vocabulary.filter(entry=>!onlySaved||saved.includes(entry.word)).map(entry=><article key={entry.word} className="vocab-row"><div><h2>{entry.word}</h2><span className="mono">{entry.type}</span></div><div><p>{lang==="ru"?entry.ru:lang==="kk"?entry.kk:entry.definition}</p><p><em>{entry.example}</em></p></div><button className="button outline" disabled={pending||!(status?.user||status?.preview||status?.connected)} aria-pressed={saved.includes(entry.word)} onClick={()=>void mark(entry.word)}>{saved.includes(entry.word)?t("Saved","Сохранено"):t("Save word","Сохранить")}</button></article>)}</div>
  </InternalPage>;
}
