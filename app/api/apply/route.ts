import { createHash } from "node:crypto";
import { ApiError,enforceOrigin,isPreview } from "@/lib/auth";
import { applicationInput,createApplication } from "@/lib/applications";
import { quota } from "@/lib/store";

/** Public application form. Origin-checked, rate limited per client address (hashed, never stored raw). */
export async function POST(request:Request){
  try{
    enforceOrigin(request);
    const ip=(request.headers.get("x-forwarded-for")||"local").split(",")[0].trim();
    const subject=createHash("sha256").update(`apply:${ip}`).digest("hex").slice(0,32);
    if(!await quota({id:subject,email:null,admin:false,preview:isPreview()},"apply",5)) throw new ApiError(429,"Слишком много заявок. Попробуйте завтра.");
    const parsed=applicationInput.safeParse(await request.json().catch(()=>null));
    if(!parsed.success) throw new ApiError(400,"Проверьте поля формы.");
    return Response.json(await createApplication(parsed.data),{headers:{"Cache-Control":"no-store"}});
  }catch(error){
    const status=error instanceof ApiError?error.status:500;
    if(status===500) console.error("BANDROOM apply failed",(error as Error).message);
    return Response.json({error:status===500?"Сервис временно недоступен.":(error as Error).message},{status});
  }
}
