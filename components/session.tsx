"use client";
import Link from "next/link";
import { ArrowRight,ArrowUpRight,Check,Clock3,Download,Flag,Moon,Sun,X } from "lucide-react";
import { useCallback,useEffect,useRef,useState } from "react";
import { exams,formatBand,overallBand,skillNames,skills } from "@/lib/exams";
import type { Assessment,AttemptState,PublicPaper,Writing } from "@/lib/question";
import { getClip,wav } from "@/lib/speaking-client";
import { api,getStatus } from "./api";
import { ErrorMessage,MicrophoneCheck,StartButton } from "./catalogue";
import { ListeningAudio,SpeakingRoom } from "./exam-media";
import { QuestionPaper,type Draft } from "./questions";
import { useLanguage } from "./language";
import { PageShell,Wordmark } from "./shell";

type View = {attempt:AttemptState;paper:PublicPaper|null;run:{id:string;skill:AttemptState["skill"];finishedAt:string|null;band:number|null}[];serverNow:number;source?:string;sourceUrl?:string;target?:number;previousBand?:number|null;watermark?:string;audioDurations?:number[];examTitle?:string};
type Status = "saved"|"saving"|"lost"|"reconnecting";
const draftOf=({answers,flags,notes,highlights}:AttemptState)=>({answers,flags,notes,highlights});
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function mergeRecords<T>(base:Record<string,T>,local:Record<string,T>,remote:Record<string,T>) {
  const result={...remote};
  for(const key of Object.keys(local)) if(!equal(base[key],local[key])) result[key]=local[key];
  return result;
}
function merge(base:Draft,local:Draft,remote:Draft):Draft {
  const flags=new Set(remote.flags);
  for(const id of new Set([...base.flags,...local.flags])) {
    if(base.flags.includes(id)===local.flags.includes(id)) continue;
    if(local.flags.includes(id)) flags.add(id); else flags.delete(id);
  }
  return {answers:mergeRecords(base.answers,local.answers,remote.answers),flags:[...flags],
    notes:base.notes===local.notes?remote.notes:local.notes,highlights:mergeRecords(base.highlights,local.highlights,remote.highlights)};
}
function displayTime(ms:number) {
  const seconds=Math.max(0,Math.ceil(ms/1000));
  return `${Math.floor(seconds/60).toString().padStart(2,"0")}:${(seconds%60).toString().padStart(2,"0")}`;
}
const countWords=(input:string)=>input.trim().match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length||0;
function WritingRoom({id,tasks,draft,onDraft,practice}:{id:string;tasks:[Writing,Writing];draft:Draft;onDraft:(value:Draft)=>void;practice:boolean}) {
  const {t}=useLanguage();
  const [index,setIndex]=useState(0);
  const [large,setLarge]=useState(false);
  const task=tasks[index];
  const text=String(draft.answers[index+1] ?? "");
  const words=countWords(text);
  const minimum=index===0?150:250;
  return <>
    <div className="part-tabs">{tasks.map((task,i)=><button key={task.title} aria-pressed={index===i} className={index===i?"active":""} onClick={()=>setIndex(i)}>Task {i+1}</button>)}</div>
    <div className="writing-layout">
      <section className="paper-panel writing-prompt"><div className="eyebrow"><span/>TASK {index+1}</div><h2>{task.title}</h2><p>{task.task}</p><p className="mono">AT LEAST {minimum} WORDS · ABOUT {index?40:20} MINUTES</p>
        {task.visual&&<><button className="text-link link-button" aria-expanded={large} onClick={()=>setLarge(!large)}>{large?t("Close enlarged visual","Закрыть изображение"):t("Enlarge visual","Увеличить изображение")}<ArrowUpRight size={16}/></button><div className={large?"visual-overlay":"visual-inline"}>{large&&<button className="icon-button" onClick={()=>setLarge(false)} aria-label={t("Close visual","Закрыть изображение")}><X size={23}/></button>}<div className="visual-table"><table><caption>{task.visual.label}</caption><thead><tr>{task.visual.columns.map(column=><th key={column} scope="col">{column}</th>)}</tr></thead><tbody>{task.visual.rows.map(row=><tr key={row[0]}>{row.map((cell,i)=>i===0?<th key={i} scope="row">{cell}</th>:<td key={i}>{cell}</td>)}</tr>)}</tbody></table></div></div></>}
        {task.hasImage&&<details className="hint"><summary>{t("Show task visual","Показать изображение задания")}</summary><img className="task-image" src={`/api/media?id=${id}&visual=${index+1}`} alt={task.title}/></details>}
        {practice&&<details className="hint"><summary>{t("Show guidance","Показать подсказку")}</summary><p>{task.guidance}</p></details>}
      </section>
      <label className="writing-editor"><span>{t("Your response","Ваш ответ")} · Task {index+1}</span>
        <textarea key={index} value={text} onChange={e=>onDraft({...draft,answers:{...draft.answers,[index+1]:e.target.value}})} maxLength={33000} spellCheck={practice} autoCorrect={practice?"on":"off"} autoCapitalize={practice?"sentences":"none"} autoComplete="off" data-gramm={practice?"true":"false"} data-gramm_editor={practice?"true":"false"}/>
        <span className="mono" aria-live="polite">{words} {t("WORDS","СЛОВ")} · {t("MINIMUM","МИНИМУМ")} {minimum}</span>
      </label>
    </div>
  </>;
}

const writingCriteria=["Task Achievement / Response","Coherence and Cohesion","Lexical Resource","Grammatical Range and Accuracy"];
const speakingCriteria=["Fluency and Coherence","Lexical Resource","Grammatical Range and Accuracy","Pronunciation"];
function Criteria({item,criteria,heading}:{item:Assessment;criteria:string[];heading:string}) {
  return <article className="assessment"><h3>{heading}</h3><p>{item.summary}</p>
    {item.bands.map((band,i)=><div className="assessment-row" key={i}><div><strong>{criteria[i]}</strong><p>{item.explanation[i]}</p></div><span>{formatBand(band)}</span></div>)}
    {item.next.length>0&&<ul>{item.next.map(step=><li key={step}>{step}</li>)}</ul>}
  </article>;
}
function Results({view,reload}:{view:View;reload:()=>Promise<void>}) {
  const {lang,t}=useLanguage();
  const {attempt,run}=view;
  const result=attempt.result;
  const [available,setAvailable]=useState(false);
  const [working,setWorking]=useState(false);
  const [failure,setFailure]=useState("");
  const [filter,setFilter]=useState("all");
  const [reviewPage,setReviewPage]=useState(0);
  const [consent,setConsent]=useState(false);
  const [clips,setClips]=useState<(string|null)[]>([]);
  useEffect(()=>{
    void getStatus().then(status=>setAvailable(status.ai&&Boolean(status.user?.member||status.user?.admin||status.user?.email))).catch(()=>{});
    const urls:string[]=[];
    let mounted=true;
    if(attempt.skill==="speaking") void Promise.all([1,2,3].map(part=>getClip(attempt.id,part))).then(blobs=>{
      if(!mounted) return;
      setClips(blobs.map(blob=>{if(!blob)return null;const url=URL.createObjectURL(blob);urls.push(url);return url;}));
    }).catch(()=>{});
    return()=>{mounted=false;urls.forEach(URL.revokeObjectURL);};
  },[attempt.id,attempt.skill]);
  const rated=run.length===4&&run.every(row=>row.finishedAt&&row.band!==null);
  const overall=rated?overallBand(run.map(row=>row.band!)):null;
  const next=attempt.runId&&run.length<4&&run.every(row=>row.finishedAt)?skills[run.length]:null;
  const missed=result?.review?.reduce((sum,item)=>sum+Math.max(0,item.max-(Array.isArray(item.answer)?item.answer.length:Number(Boolean(item.answer.trim())))),0)??0;
  const answeredWrong=(result?.total??0)-(result?.raw??0)-missed;
  const source=view.source||"Original IELTS-style practice material by BANDROOM.";
  const duration=displayTime(Date.parse(attempt.finishedAt||attempt.startedAt)-Date.parse(attempt.startedAt));
  async function feedback() {
    setWorking(true);setFailure("");
    try {
      if(attempt.skill==="writing") await api({action:"writingFeedback",id:attempt.id,language:lang});
      else {
        const data=new FormData();
        data.append("id",attempt.id);data.append("language",lang);data.append("consent",String(consent));
        for(let part=1;part<=3;part++) {
          const clip=await getClip(attempt.id,part);
          if(!clip) throw new Error(t("Record each part first.","Сначала запишите все три части."));
          data.append(`part${part}`, await wav(clip), `part-${part}.wav`);
        }
        const response=await fetch("/api/recording",{method:"POST",body:data});
        if(!response.ok) throw new Error((await response.json()).error);
      }
      await reload();
    } catch(error){setFailure((error as Error).message);}
    finally{setWorking(false);}
  }
  async function translate(page:number) {
    setWorking(true);setFailure("");
    try{await api({action:"translate",id:attempt.id,language:lang,page});await reload();}
    catch(error){setFailure((error as Error).message);}
    finally{setWorking(false);}
  }
  function download() {
    const rows=[
      "BANDROOM. — Unofficial practice report", "YOUR PERFORMANCE.", "",
      view.examTitle || exams.find(exam=>exam.id===attempt.examId)?.title || attempt.examId,
      `Section: ${skillNames[attempt.skill][0]}`, `Time: ${duration}`,
      `Estimated Overall Band: ${overall===null?"Pending":formatBand(overall)}`,
      ...skills.map(skill=>`${skillNames[skill][0]}: ${(skill===attempt.skill?result?.band:run.find(row=>row.skill===skill)?.band) ?? "Pending"}`), "",
      ...(result?.review||[]).map(item=>`${item.id}. ${item.prompt}\nYour answer: ${item.answer || "—"}\nCorrect: ${item.expected.join(", ")}\n${item.explanation}\n`),
      ...(result?.estimates||[]).map(item=>[item.summary,...item.explanation,...item.next].join("\n")),
      `Source: ${source}`,
    ];
    const url=URL.createObjectURL(new Blob([rows.join("\n")],{type:"text/plain;charset=UTF-8"}));
    const link=document.createElement("a");link.href=url;link.download=`bandroom-${attempt.examId}-${attempt.skill}.txt`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <PageShell>
    <section className="report-hero"><div className="wrap"><div className="eyebrow"><span/>{t("UNOFFICIAL PRACTICE REPORT","НЕОФИЦИАЛЬНЫЙ ТРЕНИРОВОЧНЫЙ ОТЧЁТ")}</div><div className="report-title"><h1>{t("YOUR PERFORMANCE.","ВАШ РЕЗУЛЬТАТ.")}</h1><div><span className="mono">{t("ESTIMATED OVERALL BAND","ПРИБЛИЗИТЕЛЬНЫЙ OVERALL BAND")}</span><strong>{overall===null?"—":formatBand(overall)}</strong></div></div>
      <div className="report-scoreline">{skills.map(skill=>{const band=skill===attempt.skill?result?.band:run.find(row=>row.skill===skill)?.band;const other=run.find(row=>row.skill===skill);
        return <div key={skill}>{other&&other.id!==attempt.id?<Link href={`/attempt/${other.id}`}>{t(...skillNames[skill])}<ArrowUpRight size={15}/></Link>:<span>{t(...skillNames[skill])}</span>}<strong>{band==null?"—":formatBand(band)}</strong></div>;})}</div>
    </div></section>
    <section className="wrap standard-section report-body">
      <div className="report-controls"><Link className="text-link" href="/progress">← {t("My Progress","Мой прогресс")}</Link><button className="button outline" onClick={download}><Download size={17}/>{t("Download report","Скачать отчёт")}</button></div>
      {next&&<div className="paper-panel report-next"><div><div className="eyebrow"><span/>{t("FULL MOCK EXAM","ПОЛНЫЙ ПРОБНЫЙ ЭКЗАМЕН")}</div><h2>{t("Next section","Следующий раздел")} · {t(...skillNames[next])}</h2></div><StartButton examId={attempt.examId} skill={next} mode="exam" full runId={attempt.runId!}>{t("START NEXT SECTION","НАЧАТЬ СЛЕДУЮЩИЙ РАЗДЕЛ")}</StartButton></div>}
      {next==="speaking"&&<MicrophoneCheck/>}
      <div className="heading-rule"><h2>{t(...skillNames[attempt.skill])}</h2><span className="mono">{t("TIME SPENT","ЗАТРАЧЕНО ВРЕМЕНИ")} · {duration}</span></div>
      {overall!==null&&view.target!==undefined&&<p className="inline-note"><Flag size={18}/>{t("Target","Цель")} {formatBand(view.target)} · {t("Distance to target","До цели")} {formatBand(Math.max(0,view.target-overall))}{view.previousBand!=null&&` · ${t("Previous full mock","Предыдущий пробник")} ${formatBand(view.previousBand)}`}</p>}
      {result?.review&&<>
        <div className="result-counts"><div><strong>{result.raw}/{result.total}</strong><span>{t("Correct marks","Правильные ответы")}</span></div><div><strong>{answeredWrong}</strong><span>{t("Incorrect marks","Ошибки")}</span></div><div><strong>{missed}</strong><span>{t("Skipped marks","Пропуски")}</span></div></div>
        <div className="paper-panel compact"><strong>{t("Next step","Следующий шаг")}</strong><p>{answeredWrong+missed?t("Review the missed questions and practise identifying the evidence for each answer.","Разберите пропущенные вопросы и потренируйтесь находить подтверждение каждого ответа."):t("Every answer was correct. Try a fresh paper to check consistency.","Все ответы верны. Пройдите другой вариант, чтобы проверить устойчивость результата.")}</p></div>
        <div className="heading-rule"><h2>{t("Answer review","Разбор ответов")}</h2><select aria-label={t("Filter answers","Фильтр ответов")} value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">{t("All answers","Все ответы")}</option><option value="correct">{t("Correct","Верные")}</option><option value="error">{t("Incorrect or skipped","Ошибки и пропуски")}</option></select></div>
        {available&&lang!=="en"&&<div className="action-row"><label>{t("Question group","Группа вопросов","Сұрақтар тобы")} <select value={reviewPage} onChange={event=>setReviewPage(Number(event.target.value))}>{[0,1,2,3].map(i=><option key={i} value={i}>{i*10+1}–{i*10+10}</option>)}</select></label><button className="button outline" disabled={working} onClick={()=>void translate(reviewPage)}>{t("Translate review explanations","Перевести объяснения","Түсіндірмелерді аудару")}</button><ErrorMessage>{failure}</ErrorMessage></div>}
        <div className="review-list">{result.review.filter(item=>filter==="all"||(filter==="correct"?item.points===item.max:item.points<item.max)).map(item=><details key={item.id} className={item.points===item.max?"right":"wrong"}><summary><span className="mono">{String(item.id).padStart(2,"0")}</span><span>{item.prompt}</span><span className="mono">{item.points}/{item.max}</span></summary><div><p><b>{t("Your answer","Ваш ответ")}</b> {Array.isArray(item.answer)?item.answer.join(", ")||"—":item.answer||"—"}</p><p><b>{t("Expected","Правильный ответ")}</b> {item.expected.join(" / ")}</p><p>{lang==="ru"?item.explanations?.ru||item.explanation:lang==="kk"?item.explanations?.kk||item.explanation:item.explanation}</p></div></details>)}</div>
        {result.transcripts?.map((items,i)=><details key={i} className="transcript"><summary>{t("Transcript","Транскрипт")} · Part {i+1}</summary>{items.map((text,j)=><p key={j}>{text}</p>)}</details>)}
      </>}
      {attempt.skill==="writing"&&["1","2"].map(key=><details className="transcript" key={key}><summary>Task {key} · {countWords(String(attempt.answers[key]||""))} {t("words","слов")}</summary><p className="pre-line">{String(attempt.answers[key]||"—")}</p></details>)}
      {attempt.skill==="speaking"&&clips.some(Boolean)&&<div className="recordings">{clips.map((url,i)=>url&&<label key={i}>Part {i+1}<audio controls src={url}/></label>)}</div>}
      {result?.estimates?.map((item,i)=><Criteria key={i} item={item} criteria={attempt.skill==="writing"?writingCriteria:speakingCriteria} heading={attempt.skill==="writing"?`Task ${i+1} · ${t("AI estimate","Оценка ИИ")}`:t("Speaking AI estimate","Оценка Speaking от ИИ")}/>)}
      {result?.summary&&<p className="inline-note">{result.summary}</p>}
      {result?.transcript&&<details className="transcript"><summary>{t("Speaking transcript","Транскрипт Speaking")}</summary>{result.transcript.map((part,i)=><p key={i}><strong>Part {i+1}</strong> · {part}</p>)}</details>}
      {result&&result.band===null&&(attempt.skill==="writing"||attempt.skill==="speaking")&&<div className="paper-panel feedback-panel"><h3>{t("Assessment pending","Оценка не завершена")}</h3>
        {available?<>{attempt.skill==="speaking"&&<label className="consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{t("I agree to send my three recordings to OpenAI for assessment and save them in my private BANDROOM record.","Я согласен отправить записи трёх частей в OpenAI для оценивания и сохранить их в закрытом профиле BANDROOM.")}</label>}<button className="button primary" disabled={working||attempt.skill==="speaking"&&(!consent||clips.filter(Boolean).length<3)} onClick={()=>void feedback()}>{working?t("Assessing…","Проверяем…"):t("REQUEST AI FEEDBACK","ЗАПРОСИТЬ ОЦЕНКУ ИИ")}<ArrowRight size={16}/></button></>:<p>{t("An estimate requires an active OpenAI connection.","Для оценки необходимо подключение OpenAI.")}</p>}<ErrorMessage>{failure}</ErrorMessage>
      </div>}
      <p className="result-source">{t("Source","Источник")} · {view.sourceUrl?<a href={view.sourceUrl}>{source}</a>:source}</p>
    </section>
  </PageShell>;
}

export function Session({id}:{id:string}) {
  const {t}=useLanguage();
  const [view,setView]=useState<View|null>(null);
  const [draft,setDraft]=useState<Draft|null>(null);
  const [error,setError]=useState("");
  const [status,setStatus]=useState<Status>("saved");
  const [clock,setClock]=useState(0);
  const [section,setSection]=useState(0);
  const [confirm,setConfirm]=useState(false);
  const [busy,setBusy]=useState(false);
  const [dark,setDark]=useState(false);
  const [help,setHelp]=useState(false);
  const [recordings,setRecordings]=useState(0);
  const server=useRef<AttemptState|null>(null);
  const latest=useRef<Draft|null>(null);
  const offset=useRef(0);
  const stopRecorder=useRef<()=>Promise<void>>(async()=>{});
  const inFlight=useRef<Promise<void>|null>(null);
  const timeout=useRef<ReturnType<typeof setTimeout>|null>(null);
  const localKey=`br-draft:${id}`;
  const ending=useRef(false);
  const setTime=useCallback((attempt:AttemptState,serverNow:number)=>{
    offset.current=serverNow-Date.now();setClock(serverNow);
    if(!server.current||attempt.revision>=server.current.revision) server.current=attempt;
    setView(old=>old&&({...old,attempt:server.current!}));
  },[]);
  const cache=useCallback((base:Draft | null,local:Draft | null)=>{
    try {if(base&&local&&!equal(base,local))localStorage.setItem(localKey,JSON.stringify({base,local}));else localStorage.removeItem(localKey);}
    catch {}
  },[localKey]);
  const load=useCallback(async()=>{
    const next=await api<View>({action:"state",id});
    server.current=next.attempt;
    offset.current=next.serverNow-Date.now();setClock(next.serverNow);
    const base=draftOf(next.attempt);
    let recovered=base;
    if(!next.attempt.finishedAt) {
      try {
        const value=localStorage.getItem(localKey);
        if(value) {const {base:prior,local}=JSON.parse(value);recovered=merge(prior,local,base);}
      } catch {}
    } else cache(null,null);
    latest.current=recovered;setDraft(recovered);setView(next);
    setError("");
  },[id,localKey,cache]);
  const save=useCallback(async(keepalive=false)=>{
    if(keepalive&&inFlight.current) return;
    while(inFlight.current) await inFlight.current.catch(()=>{});
    const attempt=server.current;
    const sent=latest.current;
    if(!attempt||!sent||attempt.finishedAt||equal(draftOf(attempt),sent)) return;
    setStatus("saving");
    const write=(async()=>{
      let snapshot=attempt;
      let outgoing=sent;
      for(let i=0;i<3;i++) {
        const response=await api<{attempt:AttemptState;conflict?:boolean}>({action:"save",id,revision:snapshot.revision,...outgoing},keepalive&&JSON.stringify(outgoing).length<30_000);
        if(response.attempt.finishedAt) {await load();setStatus("saved");return;}
        if(response.conflict) {
          outgoing=merge(draftOf(snapshot),outgoing,draftOf(response.attempt));
          snapshot=response.attempt;
          continue;
        }
        const accepted=draftOf(response.attempt);
        const final=merge(sent,latest.current||sent,accepted);
        if(!server.current||response.attempt.revision>=server.current.revision) server.current=response.attempt;
        latest.current=final;setDraft(final);cache(accepted,final);setStatus("saved");
        return;
      }
      throw Error("Changes are being saved from another tab.");
    })();
    inFlight.current=write;
    try {await write;}
    catch {setStatus("lost");}
    finally {inFlight.current=null;}
  },[id,load,cache]);
  useEffect(()=>{
    void load().then(()=>save()).catch(error=>setError((error as Error).message));
    try {setDark(localStorage.getItem("br-exam-theme")==="dark");} catch {}
    const timer=window.setInterval(()=>setClock(Date.now()+offset.current),350);
    function background() {if(document.visibilityState==="hidden") void save(true);}
    function leave(){void save(true);}
    function online(){setStatus("reconnecting");void save().then(()=>{if(!server.current?.finishedAt&&latest.current&&server.current&&equal(draftOf(server.current),latest.current))setStatus("saved");});}
    document.addEventListener("visibilitychange",background);window.addEventListener("pagehide",leave);window.addEventListener("online",online);
    const retry=window.setInterval(()=>{if(navigator.onLine) void save();},7500);
    return ()=>{clearInterval(timer);clearInterval(retry);if(timeout.current)clearTimeout(timeout.current);document.removeEventListener("visibilitychange",background);window.removeEventListener("pagehide",leave);window.removeEventListener("online",online);};
  },[load,save]);
  function change(next:Draft) {
    latest.current=next;setDraft(next);
    cache(server.current?draftOf(server.current):null,next);
    setStatus("saving");
    if(timeout.current) clearTimeout(timeout.current);
    timeout.current=setTimeout(()=>void save(),360);
  }
  const finish=useCallback(async(automatic=false)=>{
    if(ending.current) return;
    ending.current=true;setBusy(true);setError("");
    try {
      await stopRecorder.current();
      await save();
      if(!automatic&&server.current&&latest.current&&!equal(draftOf(server.current),latest.current)) throw Error(t("Wait for your answers to save before submitting.","Дождитесь сохранения ответов перед отправкой."));
      await api({action:"finish",id});
      await load();setConfirm(false);
    } catch(error) {setError((error as Error).message);}
    finally {ending.current=false;setBusy(false);}
  },[save,load,id,t]);
  const registerStop=useCallback((stop:()=>Promise<void>)=>{stopRecorder.current=stop;},[]);
  const attempt=view?.attempt;
  const deadline=attempt?.deadline?Date.parse(attempt.deadline):null;
  const reachedDeadline=Boolean(deadline&&clock>=deadline);
  useEffect(()=>{
    if(!attempt?.finishedAt&&reachedDeadline&&!ending.current) {
      const timer=window.setTimeout(()=>void finish(true),500);
      return()=>clearTimeout(timer);
    }
  },[reachedDeadline,attempt?.finishedAt,busy,finish]);
  useEffect(()=>{
    function keyboard(event:KeyboardEvent) {
      if(event.key==="Escape") {setConfirm(false);setHelp(false);}
      if(event.altKey&&event.key==="Enter"&&server.current&&!server.current.finishedAt) {event.preventDefault();setConfirm(true);}
    }
    window.addEventListener("keydown",keyboard);
    return()=>window.removeEventListener("keydown",keyboard);
  },[]);
  if(view?.attempt.finishedAt) return <Results view={view} reload={load}/>;
  if(!view||!draft||!attempt||!view.paper) return <PageShell><div className="wrap standard-section">{error?<><ErrorMessage>{error}</ErrorMessage><Link className="text-link" href="/progress">{t("Go to My Progress","Перейти к прогрессу")}<ArrowRight size={16}/></Link></>:<div className="skeleton" role="status">{t("Opening your exam…","Загружаем экзамен…")}</div>}</div></PageShell>;
  const practice=attempt.mode==="practice";
  const paper=view.paper;
  const timeLeft=deadline?deadline-clock:null;
  return <main className={`exam-interface ${dark?"exam-dark":""}`}>
    <header className="session-header"><div className="session-wrap"><Wordmark/><div className="session-name"><strong>{t(...skillNames[attempt.skill])}</strong><span className="mono">{practice?t("PRACTICE MODE","ПРАКТИКА"):t("EXAM MODE","ЭКЗАМЕН")}</span></div>
      {timeLeft!==null&&<div className={`session-timer ${timeLeft<120000?"urgent":""}`} role="timer" aria-label={t("Time remaining","Осталось времени")}><Clock3 size={17}/> {displayTime(timeLeft)}</div>}
      <div className="session-tools"><button className="icon-button" onClick={()=>{setDark(!dark);try{localStorage.setItem("br-exam-theme",dark?"light":"dark");}catch{}}} aria-label={dark?t("Light theme","Светлая тема"):t("Dark theme","Тёмная тема")}>{dark?<Sun size={19}/>:<Moon size={19}/>}</button><button className="button primary" onClick={()=>setConfirm(true)} disabled={busy}>{t("SUBMIT","ЗАВЕРШИТЬ")}</button></div>
    </div></header>
    <div className="session-wrap session-content">
      <div className="session-status"><span role="status" className={status==="lost"?"save-lost":""}>{status==="saved"?<><Check size={15}/>{t("Saved.","Сохранено.")}</>:status==="saving"?t("Saving…","Сохраняем…"):status==="reconnecting"?t("Reconnecting…","Переподключаемся…"):t("Connection lost. Draft saved in this browser.","Связь потеряна. Черновик сохранён в браузере.")}</span><div>{view.watermark&&<span className="mono session-watermark">{view.watermark}</span>}<button className="link-button" onClick={()=>setHelp(!help)}>{t("Technical help","Техническая помощь")}</button></div></div>
      {help&&<aside className="paper-panel compact"><p>{t("If the connection drops, keep this tab open. Your draft is queued for syncing. The exam timer keeps running. For audio, check your sound output and browser permissions.","Если связь пропала, оставьте вкладку открытой. Черновик синхронизируется при подключении. Таймер продолжит идти. При проблемах со звуком проверьте устройство вывода и разрешения браузера.")}</p>{practice&&<Link className="text-link" href="/tutor">{t("Open tutor","Открыть преподавателя")}<ArrowUpRight size={15}/></Link>}</aside>}
      <ErrorMessage>{error}</ErrorMessage>
      {paper.skill==="listening"&&<ListeningAudio durations={view.audioDurations||[480,480,480,540]} attempt={attempt} selected={section} clock={clock} onPart={setSection} onTime={setTime}/>}
      {(paper.skill==="listening"||paper.skill==="reading")&&<QuestionPaper groups={paper.groups} reading={paper.skill==="reading"} practice={practice} draft={draft} onDraft={change} partIndex={section} setPartIndex={setSection}/>}
      {paper.skill==="writing"&&<WritingRoom id={id} tasks={paper.tasks} practice={practice} draft={draft} onDraft={change}/>}
      {paper.skill==="speaking"&&<SpeakingRoom attempt={attempt} prompt={paper.speaking} clock={clock} onStop={registerStop} onRecording={setRecordings}/>}
      {confirm&&<div className="action-overlay"><div role="dialog" aria-modal="true" aria-labelledby="submit-title" className="paper-panel action-dialog"><div className="eyebrow"><span/>{t("SUBMIT SECTION","ЗАВЕРШЕНИЕ РАЗДЕЛА")}</div><h2 id="submit-title">{t("Ready to submit?","Завершить раздел?")}</h2><p>{attempt.skill==="speaking"?`${recordings}/3 ${t("completed parts saved","завершённых частей сохранено")}.`:t("After submission, this attempt will be locked and your work will appear in the report.","После отправки попытка будет закрыта, а ответы появятся в отчёте.")}</p><ErrorMessage>{error}</ErrorMessage><div className="action-row"><button autoFocus className="button outline" onClick={()=>setConfirm(false)}>{t("Continue working","Продолжить работу")}</button><button className="button primary" disabled={busy} onClick={()=>void finish()}>{busy?t("Submitting…","Отправляем…"):t("CONFIRM SUBMISSION","ПОДТВЕРДИТЬ")}</button></div></div></div>}
    </div>
  </main>;
}
