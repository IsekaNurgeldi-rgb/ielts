"use client";

import type { ReactNode } from "react";
import { useEffect,useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight,ArrowUpRight,BookOpen,Check,Clock3,Headphones,KeyRound,Mic,PencilLine,Volume2 } from "lucide-react";
import { exams,seconds,skillNames,skills,type Skill } from "@/lib/exams";
import type { AttemptState,Mode } from "@/lib/question";
import { api,getStatus,RequestError } from "./api";
import { useLanguage } from "./language";
import { ExamRows,SkillIndex } from "./home";
import { PageHeading,PageShell } from "./shell";

const icons = {listening:Headphones,reading:BookOpen,writing:PencilLine,speaking:Mic};
const counts = {listening:["40 questions · 4 parts","40 вопросов · 4 части"],reading:["40 questions · 3 passages","40 вопросов · 3 текста"],writing:["2 tasks","2 задания"],speaking:["3 parts","3 части"]};
export function ErrorMessage({children}: {children:ReactNode}) { return children ? <p role="alert" className="error-message">{children}</p> : null; }
export function SoundCheck() {
  const [status,setStatus]=useState<"idle"|"playing"|"done"|"error">("idle");
  const {t}=useLanguage();
  async function play() {
    setStatus("playing");
    try {
      const context=new AudioContext();
      await context.resume();
      const tone=context.createOscillator();
      const gain=context.createGain();
      tone.connect(gain).connect(context.destination);
      const now=context.currentTime;
      tone.frequency.value=440;
      gain.gain.setValueAtTime(.001,now);
      gain.gain.exponentialRampToValueAtTime(.16,now+.12);
      gain.gain.exponentialRampToValueAtTime(.001,now+.75);
      tone.start();
      tone.stop(now+.8);
      tone.onended=()=>{void context.close();setStatus("done");};
    } catch {setStatus("error");}
  }
  return <div className="sound-check"><button className="button outline" onClick={play} disabled={status==="playing"}><Volume2 size={16}/>{t("Test sound", "Проверить звук")}</button>
    <span aria-live="polite">{status==="done" ? t("If you heard the tone, your sound is ready.", "Если вы услышали тон, звук работает.") : status==="error" ? t("Check your browser's audio settings.", "Проверьте настройки звука в браузере.") : t("Play a short tone before you start.", "Перед началом прослушайте короткий тон.")}</span>
  </div>;
}
export function MicrophoneCheck() {
  const {t}=useLanguage();
  const [state,setState]=useState<"idle"|"testing"|"ready"|"error">("idle");
  async function test() {
    setState("testing");
    try {
      if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error();
      const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      stream.getAudioTracks().forEach(track=>track.stop());
      setState("ready");
    }catch{setState("error");}
  }
  return <div className="sound-check"><button className="button outline" onClick={()=>void test()} disabled={state==="testing"}><Mic size={16}/>{t("Test microphone","Проверить микрофон","Микрофонды тексеру")}</button>
    <span aria-live="polite">{state==="ready"?t("The browser can access your microphone.","Браузер получил доступ к микрофону.","Браузер микрофонға қол жеткізді."):state==="error"?t("Allow microphone access in the browser and try again.","Разрешите доступ к микрофону в браузере и попробуйте снова.","Браузерде микрофонға рұқсат беріп, қайталаңыз."):t("Speaking uses your microphone.","Для Speaking нужен микрофон.","Айтылым үшін микрофон қажет.")}</span>
  </div>;
}
export function StartButton({examId,skill,mode,full=false,runId,children,className="button primary"}:{examId:string;skill:Skill;mode:Mode;full?:boolean;runId?:string;children:ReactNode;className?:string}) {
  const router=useRouter();
  const {t}=useLanguage();
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  async function start() {
    setPending(true);setError("");
    try { const attempt=await api<AttemptState>({action:"start",examId,skill,mode,full,runId});router.push(`/attempt/${attempt.id}`); }
    catch(failure) {
      if(failure instanceof RequestError && failure.status===401) return router.push(`/account?return=${encodeURIComponent(window.location.pathname)}`);
      setError((failure as Error).message);setPending(false);
    }
  }
  return <div className="start-action"><button className={className} disabled={pending} onClick={start}>{pending ? t("Opening…","Открываем…") : children}<ArrowUpRight size={17}/></button><ErrorMessage>{error}</ErrorMessage></div>;
}
export function Practice({skill}:{skill?:Skill}) {
  const {t}=useLanguage();
  if(!skill) return <PageShell><PageHeading eyebrow={t("PRACTICE MODE","РЕЖИМ ПРАКТИКИ")} title={t("THE PRACTICE ROOM", "ПРАКТИКА ПО НАВЫКАМ")} description={t("Pick a single skill. Work at your own pace with hints and a detailed review.", "Выберите навык. Работайте в своём темпе с подсказками и разбором.")}/><section className="wrap section-pad"><SkillIndex/><div className="secondary-link"><Link href="/vocabulary" className="text-link">{t("Build your academic vocabulary", "Пополнить академический словарь")}<ArrowRight size={17}/></Link></div></section></PageShell>;
  const Icon=icons[skill];
  return <PageShell>
    <PageHeading eyebrow={t("PRACTICE MODE","РЕЖИМ ПРАКТИКИ")} title={t(...skillNames[skill]).toUpperCase()} description={t("Take this section on its own. Review your work and repeat the practice whenever you like.", "Пройдите этот раздел отдельно, разберите ответы и при желании повторите практику.")}/>
    <section className="wrap standard-section">
      <Link className="text-link" href="/practice">← {t("All skills", "Все навыки")}</Link>
      <div className="editorial-panel">
        <div className="editorial-icon"><Icon size={32} strokeWidth={1.5}/></div>
        <div><div className="mono">{t("ACADEMIC MOCK 01","ACADEMIC MOCK 01")}</div><h2>{t(...skillNames[skill])}</h2><p>{t(...(counts[skill] as [string,string]))} · {t("Self-paced", "В своём темпе")}</p>
          {skill==="listening"&&<SoundCheck/>}{skill==="speaking"&&<MicrophoneCheck/>}
          <div className="action-row"><StartButton examId="academic-01" skill={skill} mode="practice">{t("START PRACTICE", "НАЧАТЬ ПРАКТИКУ")}</StartButton><Link className="text-link" href="/exams/academic-01">{t("Exam mode","Режим экзамена")}<ArrowRight size={16}/></Link></div>
        </div>
      </div>
    </section>
  </PageShell>;
}
export function ExamLibrary({catalog}:{catalog:typeof exams}) {
  const {t}=useLanguage();
  return <PageShell><PageHeading eyebrow={t("EXAM MODE","РЕЖИМ ЭКЗАМЕНА")} title={t("EXAM LIBRARY","БИБЛИОТЕКА ЭКЗАМЕНОВ")} description={t("Four timed sections, a single mock exam and a breakdown of your performance.", "Четыре раздела с таймером, одна полная попытка и подробный разбор результатов.")}/><section className="wrap standard-section"><ExamRows catalog={catalog}/></section></PageShell>;
}
export function ExamDetail({exam}:{exam:typeof exams[number]}) {
  const {t}=useLanguage();
  const [access,setAccess]=useState<{examId:string;skill:Skill|null}[]>([]);
  const unlocked=exam.access==="open"||access.some(scope=>scope.examId===exam.id&&scope.skill===null);
  const unlockedSkills=skills.filter(skill=>unlocked||access.some(scope=>scope.examId===exam.id&&scope.skill===skill));
  useEffect(()=>{
    if(exam.access==="open") return;
    getStatus().then(status=>setAccess(status.access)).catch(()=>{});
  },[exam]);
  return <PageShell>
    <PageHeading eyebrow={t("EXAM LIBRARY","БИБЛИОТЕКА ЭКЗАМЕНОВ")} title={exam.title.toUpperCase()} description={t(exam.subtitle,exam.subtitleRu,exam.subtitleKk)}/>
    <section className="wrap standard-section">
      <Link href="/exams" className="text-link">← {t("Exam library","Библиотека экзаменов")}</Link>
      <div className="exam-setup">
        <div className="paper-panel">
          <div className="eyebrow"><span/>{t("SECTION ORDER","ПОРЯДОК РАЗДЕЛОВ")}</div>
          {skills.map((skill,i)=>{const Icon=icons[skill];return <div className="setup-skill" key={skill}><span className="mono">0{i+1}</span><Icon size={21}/><div><strong>{t(...skillNames[skill])}</strong><p>{t(...(counts[skill] as [string,string]))}</p></div><span>{seconds[skill]/60} {t("min","мин")}</span></div>;})}
        </div>
        <div className="setup-brief"><div className="eyebrow"><span/>BANDROOM ORIGINAL · {exam.year}</div><h2>{t("Before you begin", "Перед началом")}</h2><p>{t("Each section has its own timer. Your running section continues if you switch tabs or close the page. Start the next section when you are ready.", "У каждого раздела свой таймер. Он продолжает работать, если свернуть вкладку или закрыть страницу. Следующий раздел вы начнёте сами, когда будете готовы.")}</p>
          <p className="inline-note"><Clock3 size={19}/>{t("Set aside about 2 h 48 min for all four sections.", "Выделите около 2 ч 48 мин на все четыре раздела.")}</p>
          <SoundCheck/><MicrophoneCheck/>
          {unlocked?<StartButton examId={exam.id} skill="listening" mode="exam" full>{t("START EXAM MODE","НАЧАТЬ ЭКЗАМЕН")}</StartButton>:<Link className="button primary" href="/activate"><KeyRound size={16}/>{t("ACTIVATE ACCESS","АКТИВИРОВАТЬ ДОСТУП")}</Link>}
          <p className="inline-note">{unlocked && <Check size={17}/>} {unlocked?t("Access available","Доступ открыт"):t("An individual key is required.","Требуется индивидуальный ключ.")}</p>
        </div>
      </div>
      {unlockedSkills.length>0 && <><div className="heading-rule"><h2>{t("Practise this paper","Практика по этому варианту")}</h2></div><div className="action-row">{unlockedSkills.map(skill=><StartButton key={skill} examId={exam.id} skill={skill} mode="practice" className="button outline">{t(...skillNames[skill])}</StartButton>)}</div></>}
      {!unlocked&&unlockedSkills.length>0&&<div className="action-row">{unlockedSkills.map(skill=><StartButton key={skill} examId={exam.id} skill={skill} mode="exam">{t("Timed","С таймером")} · {t(...skillNames[skill])}</StartButton>)}</div>}
    </section>
  </PageShell>;
}
