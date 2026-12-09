import { createHash } from "node:crypto";
import type { User } from "../auth";
import { isPreview } from "../auth";
/** TELEGRAM_ADMIN_IDS (secret env) is the root of trust for the bot; changing it is the recovery path. */
export const adminIds=()=>(process.env.TELEGRAM_ADMIN_IDS||"").split(",").map(id=>id.trim()).filter(id=>/^\d{3,15}$/.test(id));
/** Stable uuid actor for audit logs written by a Telegram admin. */
export function botActor(telegramId:string):User {
  const h=createHash("sha256").update(`telegram:${telegramId}`).digest("hex");
  return {id:`${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-8${h.slice(17,20)}-${h.slice(20,32)}`,email:`telegram:${telegramId}`,admin:true,preview:isPreview()};
}
