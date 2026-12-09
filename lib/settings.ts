import "server-only";
import { audit } from "./business";
import { add,mutate,select } from "./store";
import type { User } from "./auth";
import { isPreview,supabaseReady } from "./auth";

export type Settings = {id:string;contact:string;languages:("en"|"ru"|"kk")[];ai_daily_limit:number};
const initial = ():Settings=>({id:"global",contact:process.env.BANDROOM_CONTACT||"",languages:["en","ru","kk"],ai_daily_limit:Math.min(1000,Math.max(1,Number(process.env.BANDROOM_AI_DAY_LIMIT)||80))});
export async function settings(){
 if(!isPreview()&&!supabaseReady()) return initial();
 const [stored]=await select("platform_settings",{id:"global"},1);
 const fallback=initial();
 return stored?{...stored,ai_daily_limit:Math.min(stored.ai_daily_limit,fallback.ai_daily_limit)}:fallback;
}
export async function updateSettings(user:User,value:Omit<Settings,"id">){
 const [stored]=await select("platform_settings",{id:"global"},1);
 if(stored) await mutate("platform_settings",{id:"global"},value);
 else await add("platform_settings",{id:"global",...value});
 await audit(user,"platform.settings","global");
}
