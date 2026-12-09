import { createHash,timingSafeEqual } from "node:crypto";
import { handleUpdate } from "@/lib/telegram/bot";

const digest=(v:string)=>createHash("sha256").update(v).digest();
/** Telegram webhook. Requires the secret header set via setWebhook(secret_token). Always 200 for valid calls so Telegram doesn't retry storms. */
export async function POST(request:Request){
  const secret=process.env.TELEGRAM_WEBHOOK_SECRET;
  const given=request.headers.get("x-telegram-bot-api-secret-token")||"";
  if(!secret||secret.length<24||!timingSafeEqual(digest(secret),digest(given))) return new Response(null,{status:404});
  const body=await request.json().catch(()=>null);
  if(!body) return new Response(null,{status:400});
  await handleUpdate(body);
  return Response.json({ok:true});
}
