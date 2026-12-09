import "server-only";
import { randomBytes } from "node:crypto";
import { add,mutate,select } from "../store";

const TTL_MS=24*3600_000;
/** Opaque callback id: the button carries only a random id; action and arguments stay server-side. */
export async function createOp(adminId:string,action:string,args:string[]=[],ttlMs=TTL_MS){
  const id=randomBytes(12).toString("base64url");
  const now=Date.now();
  await add("tg_ops",{id,admin_id:adminId,action,args,expires_at:new Date(now+ttlMs).toISOString(),used_at:null,created_at:new Date(now).toISOString()});
  return id;
}
export async function loadOp(adminId:string,id:string){
  if(!/^[\w-]{8,64}$/.test(id)) return null;
  const [op]=await select("tg_ops",{id},1);
  if(!op||op.admin_id!==adminId||Date.parse(op.expires_at)<Date.now()) return null;
  return op;
}
/** One-time use (for confirmations): compare-and-set on used_at. */
export async function consumeOp(adminId:string,id:string){
  const op=await loadOp(adminId,id);
  if(!op||op.used_at) return null;
  return mutate("tg_ops",{id,used_at:null},{used_at:new Date().toISOString()});
}
