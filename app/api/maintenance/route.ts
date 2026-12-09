import { createHash,timingSafeEqual } from "node:crypto";
import { isPreview,supabaseReady } from "@/lib/auth";
import { settle } from "@/lib/attempts";
import { dueAttempts } from "@/lib/store";

const digest=(value:string)=>createHash("sha256").update(value).digest();
async function finalise(request:Request){
 const secret=process.env.CRON_SECRET;
 const auth=request.headers.get("authorization")||"";
 if(!secret||secret.length<24||!timingSafeEqual(digest(`Bearer ${secret}`),digest(auth)))return new Response(null,{status:404});
 if(!supabaseReady()&&!isPreview())return new Response(null,{status:503});
 const due=await dueAttempts();
 const finished=await Promise.allSettled(due.map(({userId,attempt})=>settle({id:userId,email:null,admin:false,preview:isPreview()},attempt)));
 return Response.json({finished:finished.filter(result=>result.status==="fulfilled").length,failed:finished.filter(result=>result.status==="rejected").length},{headers:{"Cache-Control":"private, no-store"}});
}
export const GET=finalise;
export const POST=finalise;
