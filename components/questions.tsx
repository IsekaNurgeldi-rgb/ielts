"use client";
import { Bookmark,ChevronLeft,ChevronRight,Highlighter,NotebookPen } from "lucide-react";
import { Fragment,useEffect,useRef,useState } from "react";
import type { Answer,Question,PublicGroup } from "@/lib/question";
import { useLanguage } from "./language";

export type Draft = {answers:Record<string,Answer>;flags:number[];notes:string;highlights:Record<string,string[]>};
function tokens(limit:{words:number;numbers:number}) {
  if (!limit.words) return limit.numbers===1?"ONE NUMBER ONLY.":`NO MORE THAN ${limit.numbers} NUMBERS.`;
  const number = limit.words===1?"ONE WORD":limit.words===2?"TWO WORDS":`${limit.words} WORDS`;
  return `NO MORE THAN ${number}${limit.numbers?" AND/OR A NUMBER":""}.`;
}
function highlighted(text:string,marks:string[]) {
  if(!marks.length) return text;
  const escaped = marks.sort((a,b)=>b.length-a.length).map(mark=>mark.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));
  const pieces=text.split(new RegExp(`(${escaped.join("|")})`,"g"));
  return pieces.map((piece,i)=>i%2?<mark key={i}>{piece}</mark>:<Fragment key={i}>{piece}</Fragment>);
}
function inputLabel(q:Question) {
  return q.choose ? `Questions ${q.id}–${q.id+q.choose-1}` : `Question ${q.id}`;
}
function QuestionBlock({q,value,flag,onFlag,onAnswer,practice}:{q:Question;value:Answer;flag:boolean;onFlag:()=>void;onAnswer:(value:Answer)=>void;practice:boolean}) {
  const {t}=useLanguage();
  const selected=Array.isArray(value)?value:[];
  return <article className="question" id={`question-${q.id}`} tabIndex={-1}>
    <div className="question-top"><span className="mono">{inputLabel(q)} · {q.type}</span><button type="button" className="icon-button flag" aria-pressed={flag} onClick={onFlag} aria-label={flag?t("Remove review mark","Снять отметку"):t("Mark for review","Отметить для проверки")}><Bookmark size={18} fill={flag?"currentColor":"none"}/></button></div>
    <fieldset>
      <legend>{q.prompt}</legend>
      {q.visual && <div className="question-visual" aria-label="Question diagram">{q.visual.map(line=><div key={line}>{line}</div>)}</div>}
      {q.choose&&<p className="question-instruction">Choose {q.choose} answers.</p>}
      {q.limit&&<p className="question-instruction">Write {tokens(q.limit)}</p>}
      {q.options ? <div className="options">
        {q.options.map(option=>{
          const checked=q.choose?selected.includes(option.value):value===option.value;
          return <label key={option.value} className={checked?"choice checked":"choice"}>
            <input type={q.choose?"checkbox":"radio"} name={`q-${q.id}`} value={option.value} checked={checked} disabled={Boolean(q.choose&&!checked&&selected.length>=q.choose)} onChange={()=>onAnswer(q.choose?(checked?selected.filter(v=>v!==option.value):[...selected,option.value]):option.value)}/>
            <span>{option.value!==option.label&&<b>{option.value}. </b>}{option.label}</span>
          </label>;
        })}
      </div>:<input className="answer-input" aria-label={inputLabel(q)} value={typeof value==="string"?value:""} onChange={e=>onAnswer(e.target.value)} maxLength={200} autoComplete="off" spellCheck={false}/>}
    </fieldset>
    {practice&&q.hint&&<details className="hint"><summary>{t("Show hint","Показать подсказку")}</summary><p>{q.hint}</p></details>}
  </article>;
}

export function QuestionPaper({groups,reading,practice,draft,onDraft,partIndex,setPartIndex}:{groups:PublicGroup[];reading:boolean;practice:boolean;draft:Draft;onDraft:(value:Draft)=>void;partIndex:number;setPartIndex:(value:number)=>void}) {
  const {t}=useLanguage();
  const [tab,setTab]=useState<"text"|"questions">("questions");
  const [current,setCurrent]=useState(1);
  const [selection,setSelection]=useState("");
  const [panel,setPanel]=useState(48);
  const passage=useRef<HTMLDivElement>(null);
  const qList=useRef<HTMLDivElement>(null);
  const positions=useRef<Record<string,number>>({});
  const jump=useRef<number | null>(null);
  const group=groups[partIndex] ?? groups[0];
  const questions=groups.flatMap((section,index)=>section.questions.flatMap(q=>Array.from({length:q.choose||1},(_,i)=>({number:q.id+i,target:q.id,index,slot:i}))));
  const marks=draft.highlights[partIndex] || [];
  const answerCount=questions.filter(item=>{
    const value=draft.answers[item.target];
    return Array.isArray(value)?value.length>item.slot:Boolean(value?.trim());
  }).length;
  function toQuestion(target:number,part:number,number=target) {
    jump.current=target;setCurrent(number);setTab("questions");setPartIndex(part);
    if(part===partIndex&&tab==="questions") {
      document.getElementById(`question-${target}`)?.scrollIntoView({block:"nearest",behavior:"smooth"});
      jump.current=null;
    }
  }
  useEffect(()=>{
    if(passage.current) passage.current.scrollTop=positions.current[`text:${partIndex}`]||0;
    if(qList.current) qList.current.scrollTop=positions.current[`q:${partIndex}`]||0;
    if(jump.current!==null) {
      document.getElementById(`question-${jump.current}`)?.scrollIntoView({block:"nearest"});
      jump.current=null;
    }
  },[partIndex,tab]);
  function locateSelection() {
    const chosen=window.getSelection();
    const value=chosen?.toString().trim() || "";
    if(value&&value.length<=500&&chosen?.anchorNode&&chosen.focusNode&&passage.current?.contains(chosen.anchorNode)&&passage.current?.contains(chosen.focusNode)) setSelection(value);
  }
  function markSelection() {
    if(!selection) return;
    const updated=marks.includes(selection)?marks.filter(mark=>mark!==selection):[...marks,selection].slice(-80);
    onDraft({...draft,highlights:{...draft.highlights,[partIndex]:updated}});
    window.getSelection()?.removeAllRanges();
    setSelection("");
  }
  return <>
    <div className="part-tabs" aria-label={reading?t("Passages","Тексты"):t("Parts","Части")}>{groups.map((section,i)=><button key={section.title} className={i===partIndex?"active":""} aria-pressed={i===partIndex} onClick={()=>{setSelection("");setPartIndex(i);setCurrent(section.questions[0].id);}}>{reading?t("Passage","Текст"):t("Part","Часть")} {i+1}</button>)}</div>
    {reading&&<div className="reading-tools">
      <div className="mobile-tabs"><button aria-pressed={tab==="text"} onClick={()=>setTab("text")}>{t("Passage","Текст")}</button><button aria-pressed={tab==="questions"} onClick={()=>setTab("questions")}>{t("Questions","Вопросы")}</button></div>
      <label className="divider-control">{t("Passage width","Ширина текста")}<input aria-label={t("Passage width","Ширина текста")} type="range" min={32} max={62} value={panel} onChange={e=>setPanel(Number(e.target.value))}/></label>
      <details className="note-box"><summary><NotebookPen size={16}/>{t("Notes","Заметки")}</summary><label><span className="sr-only">{t("Personal notes","Личные заметки")}</span><textarea rows={4} value={draft.notes} onChange={e=>onDraft({...draft,notes:e.target.value})} maxLength={12000}/></label></details>
    </div>}
    <div className={`question-layout ${reading?"split":""} tab-${tab}`} style={reading?{"--passage-width":`${panel}%`} as React.CSSProperties:undefined}>
      {reading && <div className="passage" ref={passage} onScroll={()=>{if(passage.current)positions.current[`text:${partIndex}`]=passage.current.scrollTop;}} onPointerUp={locateSelection} onKeyUp={locateSelection}>
        <div className="passage-head"><span className="mono">PASSAGE 0{partIndex+1}</span><button className="icon-button" aria-label={t("Toggle highlight on selected text","Выделить или снять выделение")} title={t("Highlight selected text","Выделить выбранный текст")} disabled={!selection} onPointerDown={e=>e.preventDefault()} onClick={markSelection}><Highlighter size={18}/></button></div>
        <h2>{group.title}</h2>
        {group.text?.split(/\n\s*\n/).map((text,i)=><p key={i}>{highlighted(text,[...marks])}</p>)}
      </div>}
      <div className="question-list" ref={qList} onScroll={()=>{if(qList.current)positions.current[`q:${partIndex}`]=qList.current.scrollTop;}}>
        {!reading&&<h2>{group.title}</h2>}
        {group.questions.map(q=><QuestionBlock key={q.id} q={q} practice={practice} value={draft.answers[q.id]??""} flag={draft.flags.includes(q.id)}
          onFlag={()=>onDraft({...draft,flags:draft.flags.includes(q.id)?draft.flags.filter(id=>id!==q.id):[...draft.flags,q.id]})}
          onAnswer={value=>{setCurrent(q.id);onDraft({...draft,answers:{...draft.answers,[q.id]:value}});}}/>)}
      </div>
    </div>
    <nav className="question-navigation" aria-label={t("Question navigation","Навигация по вопросам")}>
      <div className="question-nav-top"><span className="mono">{answerCount}/40 {t("ANSWERED","ОТВЕЧЕНО")} · {40-answerCount} {t("UNANSWERED","БЕЗ ОТВЕТА")}</span><div>
        <button className="icon-button" disabled={current<=1} aria-label={t("Previous question","Предыдущий вопрос")} onClick={()=>{const q=questions[current-2];toQuestion(q.target,q.index,q.number);}}><ChevronLeft size={19}/></button>
        <button className="icon-button" disabled={current>=40} aria-label={t("Next question","Следующий вопрос")} onClick={()=>{const q=questions[current];toQuestion(q.target,q.index,q.number);}}><ChevronRight size={19}/></button>
      </div></div>
      <div className="question-numbers">{questions.map(item=>{
        const answer=draft.answers[item.target];
        const answered=Array.isArray(answer)?answer.length>item.slot:Boolean(answer?.trim());
        const flagged=draft.flags.includes(item.target);
        return <button key={item.number} onClick={()=>toQuestion(item.target,item.index,item.number)} aria-current={current===item.number?"step":undefined} aria-label={`${t("Go to question","Перейти к вопросу")} ${item.number}, ${answered?t("answered","есть ответ"):t("unanswered","нет ответа")}${flagged?", "+t("flagged","отмечен"):""}`} className={`${answered?"answered":""} ${flagged?"flagged":""}`}>{item.number}</button>;
      })}</div>
    </nav>
  </>;
}
