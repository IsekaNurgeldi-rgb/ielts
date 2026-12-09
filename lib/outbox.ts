import "server-only";
import { createHash } from "node:crypto";
import { add,mutate,select } from "./store";
import type { OutMsg,OutboxRow } from "./ops-types";
import { adminIds } from "./telegram/admins";
import { telegram } from "./telegram/api";

export const MAX_ATTEMPTS=8;
const uuidFrom=(value:string)=>{const h=createHash("sha256").update(value).digest("hex");return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;};

/** Persist a notification. The business row is already saved; delivery never blocks it. Deduplicated by key. */
export async function enqueue(chatId:string,dedup:string,msg:OutMsg) {
  const now=new Date().toISOString();
  const row:OutboxRow={id:uuidFrom(`${dedup}:${chatId}`),dedup:`${dedup}:${chatId}`,chat_id:chatId,payload:msg,status:"PENDING",attempts:0,next_at:now,last_error:null,created_at:now,sent_at:null};
  try {await add("tg_outbox",row,true);} catch(error) {console.error("BANDROOM outbox enqueue failed",(error as Error).message);}
}
export async function notifyAdmins(dedup:string,msg:OutMsg) {for(const id of adminIds()) await enqueue(id,dedup,msg);}

/** Deliver due messages: bounded batch, exponential backoff, gives up after MAX_ATTEMPTS. */
export async function processOutbox(limit=20) {
  const now=Date.now();
  const due=(await select("tg_outbox",{status:"PENDING"},200,"created_at")).filter(row=>Date.parse(row.next_at)<=now).reverse().slice(0,limit);
  let sent=0,failed=0;
  for(const row of due) {
    // claim with compare-and-set on attempts so concurrent runs don't double-send
    const claimed=await mutate("tg_outbox",{id:row.id,status:"PENDING",attempts:row.attempts},{next_at:new Date(now+60_000).toISOString()});
    if(!claimed) continue;
    const {renderButtons}=await import("./telegram/bot");
    const result=await telegram().sendMessage(row.chat_id,row.payload.text,row.payload.buttons?await renderButtons(row.chat_id,row.payload.buttons):undefined);
    if(result.ok) {await mutate("tg_outbox",{id:row.id},{status:"SENT",sent_at:new Date().toISOString(),attempts:row.attempts+1});sent++;continue;}
    const attempts=row.attempts+1;
    const final=attempts>=MAX_ATTEMPTS||Boolean(result.permanent);
    const delay=result.retryAfterMs??Math.min(2**attempts*30_000,6*3600_000);
    await mutate("tg_outbox",{id:row.id},{attempts,status:final?"FAILED":"PENDING",next_at:new Date(Date.now()+delay).toISOString(),last_error:String(result.error).slice(0,300)});
    console.error("BANDROOM telegram delivery failed",JSON.stringify({attempts,final,error:result.error}));
    failed++;
    if(result.retryAfterMs) break;
  }
  return {sent,failed};
}
