"use client";
import { useState,type FormEvent } from "react";
export function ApplyForm({plans}:{plans:{id:string;label:string}[]}){
  const [state,setState]=useState<"idle"|"sending"|"done">("idle");const [error,setError]=useState("");
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setState("sending");setError("");
    const f=new FormData(e.currentTarget);const target=String(f.get("target")||"");
    const r=await fetch("/api/apply",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:f.get("name"),contact:f.get("contact"),plan:f.get("plan"),target:target?Number(target):null,comment:f.get("comment")||"",consent:f.get("consent")==="on"})});
    const data=await r.json().catch(()=>({}));
    if(r.ok){setState("done");return;} setError(data.error||"Ошибка");setState("idle");
  }
  if(state==="done") return <p className="success-message">Заявка отправлена. Мы напишем вам по указанному контакту.</p>;
  return <form className="form-stack" onSubmit={submit}>
    <label>Имя<input name="name" required minLength={2} maxLength={80}/></label>
    <label>Телефон, Telegram или email<input name="contact" required minLength={5} maxLength={120}/></label>
    <label>Тариф<select name="plan">{plans.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
    <label>Целевой балл (необязательно)<input name="target" type="number" min={4} max={9} step={0.5}/></label>
    <label>Комментарий<textarea name="comment" maxLength={500}/></label>
    <label><input type="checkbox" name="consent" required/> Согласен на обработку данных для связи со мной</label>
    <button className="button primary" disabled={state==="sending"}>ОТПРАВИТЬ ЗАЯВКУ</button>
    {error&&<p role="alert">{error}</p>}
  </form>;
}
