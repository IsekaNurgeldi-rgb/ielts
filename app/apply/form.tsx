"use client";
import { useState,type FormEvent } from "react";
export function ApplyForm({plan}:{plan:string}){
  const [state,setState]=useState<"idle"|"sending"|"done">("idle");const [error,setError]=useState("");
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setState("sending");setError("");
    const f=new FormData(e.currentTarget);const target=String(f.get("target")||"");
    const r=await fetch("/api/apply",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:f.get("name"),contact:f.get("contact"),plan,target:target?Number(target):null,comment:"",consent:f.get("consent")==="on"})}).catch(()=>null);
    const data=r?await r.json().catch(()=>({})):{};
    if(r?.ok){setState("done");return;} setError(data.error||"Нет связи. Попробуйте ещё раз.");setState("idle");
  }
  if(state==="done") return <p className="apply-done">Заявка принята. Мы напишем вам по указанному контакту и пришлём реквизиты для оплаты.</p>;
  return <form className="apply-form" onSubmit={submit}>
    <label>Имя<input name="name" required minLength={2} maxLength={80} autoComplete="name" placeholder="Айгерим"/></label>
    <label>Телефон или Telegram<input name="contact" required minLength={5} maxLength={120} placeholder="+7 700 000 00 00"/></label>
    <label>Целевой балл, если есть<input name="target" type="number" min={4} max={9} step={0.5} placeholder="7.0"/></label>
    <label className="apply-check"><input type="checkbox" name="consent" required/>Согласен, чтобы со мной связались</label>
    <button className="apply-cta" disabled={state==="sending"}>{state==="sending"?"Отправляем…":"Записаться за 500 ₸"}</button>
    {error&&<p className="apply-error" role="alert">{error}</p>}
  </form>;
}
