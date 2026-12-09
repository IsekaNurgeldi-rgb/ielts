import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.BANDROOM_LOCAL_PREVIEW="1";
process.env.BANDROOM_DATA_DIR=mkdtempSync(join(tmpdir(),"br-"));
process.env.TELEGRAM_ADMIN_IDS="111";
process.env.BANDROOM_KEY_PEPPER="x".repeat(40);
delete process.env.TELEGRAM_BOT_TOKEN;delete process.env.NEXT_PUBLIC_SUPABASE_URL;

const {FakeTelegram,setTelegram}=await import("../lib/telegram/api");
const {handleUpdate}=await import("../lib/telegram/bot");
const apps=await import("../lib/applications");
const {processOutbox}=await import("../lib/outbox");
const {canTransition}=apps;
const tg=new FakeTelegram();setTelegram(tg);
let uid=1;
const msg=(from:number,text:string)=>handleUpdate({update_id:uid++,message:{chat:{id:from},from:{id:from},text}});
const lastKb=()=>tg.edits.at(-1)!;
async function click(label:RegExp,from=111){
  const src=[...tg.sent,...tg.edits].reverse().find(m=>m.kb?.flat().some(b=>label.test(b.text)))!;
  const btn=src.kb!.flat().find(b=>label.test(b.text))!;
  return handleUpdate({update_id:uid++,callback_query:{id:"c"+uid,from:{id:from},data:btn.callback_data,message:{chat:{id:from},message_id:1}}});
}

test("state machine rejects illegal transitions",()=>{
  assert.equal(canTransition("PENDING","ACTIVE"),false);
  assert.equal(canTransition("PAID","APPROVED"),true);
  assert.equal(canTransition("REFUNDED","ACTIVE"),false);
});
test("non-admin gets nothing; duplicate update ignored",async()=>{
  await msg(999,"/start");assert.equal(tg.sent.length,0);
  await handleUpdate({update_id:5000,message:{chat:{id:111},from:{id:111},text:"/start"}});
  const r=await handleUpdate({update_id:5000,message:{chat:{id:111},from:{id:111},text:"/start"}});
  assert.equal((r as {duplicate?:boolean}).duplicate,true);
  assert.match(tg.sent.at(-1)!.text,/CONTROL CENTER/);
  assert.equal(tg.sent.length,1);
});
test("application → payment → approve gives a code exactly once",async()=>{
  const {id}=await apps.createApplication({name:"Айгерим",contact:"+7 700 000 00 00",target:7,plan:"full-30",comment:"",consent:true});
  const out=await processOutbox();assert.equal(out.sent,1);
  assert.match(tg.sent.at(-1)!.text,/Новая заявка/);
  await click(/Открыть заявку/);
  await click(/Запросить оплату/);
  await click(/Оплата получена/);await click(/Да/);
  assert.equal((await apps.getApplication(id))!.status,"PAID");
  await click(/Одобрить/);
  const confirmText=lastKb();
  await click(/Да/);
  const shown=tg.edits.at(-1)!.text;
  assert.match(shown,/BR-[0-9A-F]{8}/);
  // replaying the same confirmation button does nothing
  const btn=confirmText.kb!.flat().find(b=>/Да/.test(b.text))!;
  const before=tg.edits.length;
  await handleUpdate({update_id:uid++,callback_query:{id:"x",from:{id:111},data:btn.callback_data,message:{chat:{id:111},message_id:1}}});
  assert.equal(tg.edits.length,before);
  assert.equal(tg.answers.at(-1)!.text,"Уже выполнено");
  const app=await apps.getApplication(id);
  assert.equal(app!.status,"ACTIVATION_PENDING");
  const again=await apps.approve({id:"x",email:"t",admin:true,preview:true},id);
  assert.equal(again.already,true);assert.equal(again.code,undefined);
});
test("approve without payment is refused",async()=>{
  const {id}=await apps.createApplication({name:"Test User",contact:"t@example.com",target:null,plan:"mock-1",comment:"",consent:true});
  await assert.rejects(apps.approve({id:"x",email:"t",admin:true,preview:true},id),/Оплата не подтверждена/);
});
test("foreign admin cannot use another admin's button",async()=>{
  process.env.TELEGRAM_ADMIN_IDS="111,222";
  await msg(111,"/start");
  await click(/Статистика/,222);
  assert.equal(tg.answers.at(-1)!.text,"Кнопка устарела. Откройте меню заново.");
});
