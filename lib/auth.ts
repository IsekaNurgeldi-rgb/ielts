import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import type { BrowserSession } from "./business-types";
import type { KeyRow } from "./store";

const publishable=()=>process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const secret=()=>process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
export const appOrigin=()=>process.env.APP_URL||process.env.BANDROOM_APP_ORIGIN||"";
export const isPreview=()=>process.env.BANDROOM_LOCAL_PREVIEW==="1"&&!supabaseReady();
export const supabaseReady=()=>Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL&&publishable()&&secret());
export const aiReady=()=>supabaseReady()&&Boolean(process.env.OPENAI_API_KEY);
export type User={id:string;email:string|null;admin:boolean;preview:boolean;session?:BrowserSession;key?:KeyRow|null};
export class ApiError extends Error {
  constructor(public status:number,message:string){super(message);}
}
export function service(){
  if(!supabaseReady()) throw new ApiError(503,"Supabase is not configured.");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,secret()!,{auth:{persistSession:false,autoRefreshToken:false}});
}
export async function auth(){
  const cookie=await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,publishable()!,{
    cookies:{getAll:()=>cookie.getAll(),setAll(values){for(const value of values) cookie.set(value.name,value.value,value.options);}},
  });
}
export async function currentUser():Promise<User|null>{
  if(supabaseReady()&&(await cookies()).getAll().some(cookie=>cookie.name.startsWith("sb-")&&cookie.name.includes("-auth-token"))){
    const {data}=await (await auth()).auth.getUser();
    if(data.user){
      const admin=(process.env.BANDROOM_ADMIN_IDS||"").split(",").map(id=>id.trim()).includes(data.user.id);
      if(admin) return {id:data.user.id,email:data.user.email??null,admin,preview:false};
      const browser=await (await import("./business")).browserIdentity();
      return browser||{id:data.user.id,email:data.user.email??null,admin,preview:false};
    }
  }
  if(isPreview()||supabaseReady()){
    const browser=await (await import("./business")).browserIdentity();
    if(browser) return browser;
  }
  // Test-only identity, ignored in any Supabase-connected deployment.
  if(isPreview()&&process.env.BANDROOM_PREVIEW_TEST_ADMIN&&(await cookies()).get("br_preview")?.value===process.env.BANDROOM_PREVIEW_TEST_ADMIN) {
    return {id:process.env.BANDROOM_PREVIEW_TEST_ADMIN,email:null,admin:true,preview:true};
  }
  return null;
}
export async function requireUser(createGuest=false) {
  const existing=await currentUser();
  if(existing) return existing;
  if(createGuest&&(isPreview()||supabaseReady())) return (await import("./business")).guestSession();
  throw new ApiError(401,"Sign in or activate your individual access to continue.");
}
export function enforceOrigin(request:Request) {
  const origin=request.headers.get("origin");
  const host=request.headers.get("host");
  if(isPreview()&&origin&&(origin===appOrigin()||new URL(origin).host===host||new URL(origin).host===request.headers.get("x-forwarded-host"))) return;
  if(!isPreview()&&origin&&origin===appOrigin()) return;
  throw new ApiError(403,"This request did not originate from BANDROOM.");
}
