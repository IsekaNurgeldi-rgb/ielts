"use client";
import { Mic,Play,Square,Volume2 } from "lucide-react";
import { useCallback,useEffect,useMemo,useRef,useState } from "react";
import { getClip,storeClip,wav } from "@/lib/speaking-client";
import type { AttemptState,Speaking } from "@/lib/question";
import { api,getStatus } from "./api";
import { ErrorMessage } from "./catalogue";
import { useLanguage } from "./language";

const audioUrl = (id:string,part:number)=>`/api/media?id=${id}&part=${part}`;
export function ListeningAudio({attempt,selected,onTime,clock,onPart,durations}:{durations:number[];attempt:AttemptState;selected:number;onTime:(attempt:AttemptState,serverNow:number)=>void;clock:number;onPart:(part:number)=>void}) {
  const {t}=useLanguage();
  const audio=useRef<HTMLAudioElement>(null);
  const desired=useRef(0);
  const [error,setError]=useState("");
  const [pending,setPending]=useState(false);
  const [engaged,setEngaged]=useState(false);
  const [audioPart,setAudioPart]=useState(0);
  const elapsed = attempt.listeningAt?Math.max(0,(clock-Date.parse(attempt.listeningAt))/1000):0;
  const starts=useMemo(()=>durations.map((_,index)=>durations.slice(0,index).reduce((sum,seconds)=>sum+seconds,0)),[durations]);
  const onAir=starts.findLastIndex(start=>elapsed>=start);
  const total=durations.reduce((sum,seconds)=>sum+seconds,0);
  const check=elapsed>=total;
  const practice=attempt.mode==="practice";

  const sync=useCallback((part:number,seconds:number)=>{
    const player=audio.current;
    if(!player) return;
    desired.current=seconds;
    if(player.getAttribute("src")!==audioUrl(attempt.id,part+1)) {
      player.src=audioUrl(attempt.id,part+1);
      setAudioPart(part);
      onPart(part);
    } else if(Math.abs(player.currentTime-seconds)>3 && player.readyState>=1) player.currentTime=seconds;
    void player.play().then(()=>{setEngaged(true);setError("");}).catch(()=>{
      setEngaged(false);
      setError(t("Tap Play to resume from the current point.","Нажмите «Играть», чтобы продолжить с текущего места."));
    });
  },[attempt.id,onPart,t]);
  useEffect(()=>{
    if(check) {audio.current?.pause();return;}
    if(engaged&&!practice&&onAir!==audioPart) sync(onAir,elapsed-starts[onAir]);
  },[onAir,audioPart,engaged,practice,check,elapsed,starts,sync]);
  useEffect(()=>{
    function resume() {
      if(document.visibilityState==="visible"&&engaged&&!practice&&attempt.listeningAt) {
        const now=Math.max(0,(Date.now()-(Date.now()-clock)-Date.parse(attempt.listeningAt))/1000);
        if(now<total) {const part=starts.findLastIndex(start=>now>=start);sync(part,now-starts[part]);}
      }
    }
    document.addEventListener("visibilitychange",resume);
    return ()=>document.removeEventListener("visibilitychange",resume);
  });
  async function play() {
    setPending(true);setError("");
    try {
      if(!attempt.listeningAt) {
        const response=await api<{attempt:AttemptState;serverNow:number}>({action:"listen",id:attempt.id});
        onTime(response.attempt,response.serverNow);
        sync(0,0);
      } else sync(onAir,elapsed-starts[onAir]);
    } catch(error){setError((error as Error).message);}
    finally{setPending(false);}
  }
  return <div className="listening-audio">
    <div><Volume2 size={20}/><strong>{practice?t("Practice recording","Тренировочная запись"):check?t("Answer check","Проверка ответов"):t("Exam recording","Экзаменационная запись")}</strong><span className="mono">{t("PART","ЧАСТЬ")} {practice?selected+1:onAir+1}</span></div>
    {practice?<audio key={selected} aria-label={t("Listening recording","Аудиозапись Listening")} controls preload="metadata" src={audioUrl(attempt.id,selected+1)}/>:
    <><audio ref={audio} preload="none" onLoadedMetadata={()=>{const player=audio.current;if(player&&desired.current<player.duration) player.currentTime=desired.current;}}/><p>{check?t("Use the final two minutes to check your answers.","Проверьте ответы за последние две минуты."):engaged?t("Playing once. The recording follows the exam clock.","Запись идёт один раз по таймеру экзамена."):t("Start the recording within the setup window. The section timer starts with playback. The recording plays once.","Запустите запись, пока идёт отсчёт на подготовку. Таймер раздела запустится с аудио. Запись прозвучит один раз.","Дайындық уақыты ішінде аудионы бастаңыз. Бөлім таймері аудиомен бірге басталады. Жазба бір рет ойнатылады.")}</p>
      {!engaged&&!check&&<button className="button primary" onClick={play} disabled={pending}><Play size={16}/>{attempt.listeningAt?t("PLAY FROM CURRENT POINT","ИГРАТЬ С ТЕКУЩЕГО МЕСТА"):t("PLAY RECORDING","ИГРАТЬ ЗАПИСЬ")}</button>}
    </>}
    <ErrorMessage>{error}</ErrorMessage>
  </div>;
}

type Phase = "intro"|"prep"|"long"|"follow"|"discussion";
const sequence:Phase[]=["intro","prep","long","follow","discussion"];
const groupNumber={intro:1,prep:0,long:2,follow:0,discussion:3};
export function SpeakingRoom({attempt,prompt,clock,onStop,onRecording}:{attempt:AttemptState;prompt:Speaking;clock:number;onStop:(stop:()=>Promise<void>)=>void;onRecording:(count:number)=>void}) {
  const {t,lang}=useLanguage();
  const [ai,setAi]=useState(false);
  const [consent,setConsent]=useState(false);
  const [followUp,setFollowUp]=useState("");
  const [practicePhase,setPracticePhase]=useState<Phase>("intro");
  const [practiceStart,setPracticeStart]=useState(clock);
  const [cursor,setCursor]=useState(0);
  const [error,setError]=useState("");
  const [enabled,setEnabled]=useState(false);
  const [recording,setRecording]=useState(false);
  const [saved,setSaved]=useState<number[]>([]);
  const [pending,setPending]=useState(false);
  const stream=useRef<MediaStream|null>(null);
  const recorder=useRef<MediaRecorder|null>(null);
  const chunks=useRef<Blob[]>([]);
  const currentPart=useRef<number>(0);
  const stopped=useRef<Promise<void>>(Promise.resolve());
  const moving=useRef(false);
  const elapsed=Math.max(0,Math.floor((clock-Date.parse(attempt.startedAt))/1000));
  const practice=attempt.mode==="practice";
  const phase:Phase=practice?practicePhase:elapsed<240?"intro":elapsed<300?"prep":elapsed<420?"long":elapsed<480?"follow":"discussion";
  const part=groupNumber[phase];
  const time=phase==="prep"||phase==="long"?(practice?(phase==="prep"?60:120)-Math.floor((clock-practiceStart)/1000):(phase==="prep"?300:420)-elapsed):null;
  const list=phase==="intro"?prompt.intro:phase==="discussion"?prompt.discussion:phase==="follow"?[followUp||prompt.followUp]:[];

  const loadSaved=useCallback(async()=>{
    const results=await Promise.all([1,2,3].map(number=>getClip(attempt.id,number)));
    const done=[1,2,3].filter(number=>results[number-1]);
    setSaved(done);onRecording(done.length);
  },[attempt.id,onRecording]);
  const stop=useCallback(async()=>{
    if(recorder.current?.state==="recording") recorder.current.stop();
    await stopped.current;
  },[]);
  useEffect(()=>{
    void loadSaved().catch(()=>{});
    void getStatus().then(status=>setAi(status.ai&&Boolean(status.user?.admin||status.user?.member||status.user?.email))).catch(()=>{});
    onStop(async()=>{await stop();stream.current?.getTracks().forEach(track=>track.stop());});
    return ()=>{if(recorder.current?.state==="recording") recorder.current.stop();stream.current?.getTracks().forEach(track=>track.stop());};
  },[attempt.id,loadSaved,onStop,stop]);

  const record=useCallback((number:number)=>{
    if(!stream.current||!number||recorder.current?.state==="recording") return;
    try {
      const type=["audio/webm;codecs=opus","audio/mp4","audio/webm","audio/ogg"].find(type=>MediaRecorder.isTypeSupported(type));
      const media=new MediaRecorder(stream.current,type?{mimeType:type,audioBitsPerSecond:32000}:undefined);
      recorder.current=media;currentPart.current=number;chunks.current=[];
      media.ondataavailable=event=>{
        if(event.data.size) chunks.current.push(event.data);
      };
      stopped.current=new Promise(resolve=>{
        media.onstop=()=>{
          const blob=new Blob(chunks.current,{type:media.mimeType});
          if(!blob.size) {setRecording(false);resolve();return;}
          void storeClip(attempt.id,number,blob).then(loadSaved).catch(()=>setError(t("The recording could not be saved on this browser.","Браузер не смог сохранить запись."))).finally(()=>{setRecording(false);resolve();});
        };
      });
      media.start(1000);setRecording(true);
    } catch {setError(t("This browser could not start recording.","Этот браузер не смог начать запись."));}
  },[attempt.id,loadSaved,t]);
  useEffect(()=>{
    if(!enabled||moving.current||currentPart.current===part) return;
    moving.current=true;
    void stop().then(()=>{currentPart.current=0;if(part)record(part);}).finally(()=>{moving.current=false;});
  },[part,enabled,record,stop]);
  useEffect(()=>{setCursor(0);},[phase]);
  useEffect(()=>{
    if(phase!=="follow"||!ai||!consent) return;
    let cancelled=false;
    void stop().then(async()=>{
      const blob=await getClip(attempt.id,2);
      if(!blob||cancelled) return;
      const form=new FormData();
      form.set("id",attempt.id);form.set("language",lang);form.set("mode","followup");form.set("consent","true");
      form.set("part2",await wav(blob),"part-2.wav");
      const response=await fetch("/api/recording",{method:"POST",body:form});
      if(response.ok&&!cancelled) setFollowUp((await response.json()).prompt);
    }).catch(()=>{});
    return()=>{cancelled=true;};
  },[phase,ai,consent,attempt.id,lang,stop]);
  useEffect(()=>{
    if(practice&&phase==="prep"&&time!==null&&time<=0) {setPracticeStart(clock);setPracticePhase("long");}
    if(practice&&phase==="long"&&time!==null&&time<=0) {setPracticeStart(clock);setPracticePhase("follow");}
  },[clock,practice,phase,time]);
  useEffect(()=>{
    function persist() {
      if(document.visibilityState==="hidden"&&recorder.current?.state==="recording"&&chunks.current.length&&currentPart.current) {
        const blob=new Blob(chunks.current,{type:recorder.current.mimeType});
        void storeClip(attempt.id,currentPart.current,blob).catch(()=>{});
      }
    }
    document.addEventListener("visibilitychange",persist);
    return ()=>document.removeEventListener("visibilitychange",persist);
  },[attempt.id]);
  async function microphone() {
    setPending(true);setError("");
    try {
      if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder) throw Error();
      if(!stream.current) stream.current=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
      setEnabled(true);
      if(part) record(part);
    } catch {setError(t("Microphone access is unavailable. Allow it in your browser and try again.","Микрофон недоступен. Разрешите доступ в браузере и повторите попытку."));}
    finally{setPending(false);}
  }
  const statement=list[Math.min(cursor,list.length-1)] || prompt.cue;
  const speak=async()=>{
    if(ai&&statement!==followUp){
      try {
        const form=new FormData();
        form.set("id",attempt.id);form.set("language",lang);form.set("prompt",statement);form.set("mode","speech");
        const response=await fetch("/api/recording",{method:"POST",body:form});
        if(response.ok){
          const url=URL.createObjectURL(await response.blob());
          const audio=new Audio(url);
          audio.onended=()=>URL.revokeObjectURL(url);
          try{await audio.play();return;}catch{URL.revokeObjectURL(url);}
        }
      }catch{}
    }
    if(!window.speechSynthesis) return;
    const utterance=new SpeechSynthesisUtterance(statement);
    utterance.lang="en-GB";
    window.speechSynthesis.cancel();window.speechSynthesis.speak(utterance);
  };
  const segment=phase==="intro"?t("Introduction and interview","Знакомство и интервью"):phase==="prep"?t("Prepare your long turn","Подготовьтесь к монологу"):phase==="long"?t("Long turn","Монолог"):phase==="follow"?t("Follow-up question","Уточняющий вопрос"):t("Discussion","Дискуссия");
  return <div className="speaking-work">
    <div className="paper-panel">
      <div className="eyebrow"><span/>{t("PART","ЧАСТЬ")} {part||2} · {segment}</div>
      <h2>{statement}</h2>
      {(phase==="prep"||phase==="long")&&<ul>{prompt.points.map(point=><li key={point}>{point}</li>)}</ul>}
      {time!==null&&<p className="speaking-count mono">{Math.max(0,time)} {t("SECONDS","СЕКУНД")}</p>}
      <div className="action-row"><button className="button outline" onClick={speak}><Volume2 size={16}/>{t("Hear prompt","Прослушать вопрос")}</button>{list.length>1&&cursor<list.length-1&&<button className="button outline" onClick={()=>setCursor(cursor+1)}>{t("Next question","Следующий вопрос")} {cursor+2}/{list.length}</button>}</div>
    </div>
    <div className="paper-panel">
      <div className="eyebrow"><span/>{t("MICROPHONE","МИКРОФОН")}</div><p>{t("Audio stays on this device unless you request AI feedback and agree to upload it after submission.","Аудио остаётся на устройстве, пока вы сами не запросите оценку ИИ и не согласитесь на отправку после сдачи.")}</p>
      {ai&&<label className="consent"><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/>{t("Allow an adaptive follow-up by sending the long turn to OpenAI.","Разрешаю отправить монолог в OpenAI для уточняющего вопроса.")}</label>}
      {!enabled?<button className="button primary" disabled={pending} onClick={()=>void microphone()}><Mic size={16}/>{t("ENABLE MICROPHONE","ВКЛЮЧИТЬ МИКРОФОН")}</button>:
        <div className="recording-status" role="status"><span className={recording?"recording-dot":""}/>{recording?t("Recording","Идёт запись"):t("Microphone ready","Микрофон готов")}</div>}
      {practice&&recording&&<button className="button outline" onClick={()=>void stop()}><Square size={14}/>{t("Stop recording","Остановить запись")}</button>}
      {practice&&enabled&&!recording&&part>0&&<button className="button outline" onClick={()=>record(part)}><Mic size={16}/>{t("Record this part","Записать часть")}</button>}
      {practice&&phase!=="discussion"&&<button className="button outline" onClick={()=>{setPracticeStart(clock);setPracticePhase(sequence[sequence.indexOf(phase)+1]);}}>{t("Next stage","Следующий этап")}</button>}
      <p className="mono">{saved.length}/3 {t("PARTS SAVED ON THIS DEVICE","ЧАСТЕЙ СОХРАНЕНО В БРАУЗЕРЕ")}</p><ErrorMessage>{error}</ErrorMessage>
    </div>
  </div>;
}
