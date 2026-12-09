import "server-only";
import { randomUUID } from "node:crypto";
import { paper01 } from "./content/paper01";
import { paper02 } from "./content/paper02";
import type { Mode,PublicGroup,PublicPaper,Writing } from "./question";
import { exams, type Skill } from "./exams";
import { ApiError,isPreview,service,supabaseReady } from "./auth";
import { add,mutate,select } from "./store";
import { examMeta,originalManifest,type ExamManifest } from "./manifest";
import { audit } from "./business";
import type { User } from "./auth";

const originals=[originalManifest(exams[0],paper01),originalManifest(exams[1],paper02)];
export async function catalogue() {
  if(!supabaseReady()&&!isPreview()) return exams;
  const rows=await select("exams",{published:true},150,"created_at");
  const dynamic=rows.map(row=>examMeta(row.manifest));
  return isPreview()?[...exams,...dynamic.filter(row=>!exams.some(original=>original.id===row.id))]:dynamic.sort((a,b)=>a.id.localeCompare(b.id));
}
export async function manifestFor(id:string,published=false) {
  if(isPreview()||supabaseReady()) {
    const [record]=await select("exams",{slug:id},1);
    if(record&&(!published||record.published)) return record.manifest;
    if(record) throw new ApiError(404,"Exam not found.");
  }
  const original=isPreview()?originals.find(manifest=>manifest.slug===id):undefined;
  if(original) return original;
  throw new ApiError(404,"Exam not found.");
}
export async function paperFor(id:string) {return (await manifestFor(id)).paper;}
export async function publish(user:User,manifest:ExamManifest,visible:boolean,replace=false) {
  if(isPreview()) {
    const [stored]=await select("exams",{slug:manifest.slug},1);
    if(replace) {
      if(!stored||stored.published||(await select("exam_attempts",{exam_id:manifest.slug},1)).length) throw new ApiError(409,"Published or attempted exams require a new slug.");
      await mutate("exams",{id:stored.id,published:false},{title:manifest.title,manifest,published:visible});
    }else {
      if(originals.some(row=>row.slug===manifest.slug)||stored) throw new ApiError(409,"Choose a new exam slug for this revision.");
      await add("exams",{id:randomUUID(),slug:manifest.slug,title:manifest.title,manifest,published:visible,created_at:new Date().toISOString()});
    }
  } else {
    for(const path of [...manifest.listeningAudio.map(audio=>audio.path),...manifest.paper.writing.flatMap(task=>task.image?[task.image]:[])]) {
      const {error}=await service().storage.from("bandroom-materials").createSignedUrl(path,30);
      if(error) throw new ApiError(400,`Upload the private media file first: ${path}`);
    }
    const {error}=await service().rpc(replace?"br_replace_draft":"br_import_exam",{bundle:manifest,visible});
    if(error?.code==="55000")throw new ApiError(409,"Published or attempted exams require a new slug.");
    if(error?.code==="23505") throw new ApiError(409,"Choose a new exam slug for this revision.");
    if(error) throw new ApiError(503,"The exam could not be imported.");
  }
  await audit(user,replace?"exam.update":"exam.import",manifest.slug);
}
export async function changePublication(user:User,slug:string,published:boolean) {
  if(!await mutate("exams",{slug},{published})) throw new ApiError(404,"Exam not found.");
  await audit(user,published?"exam.publish":"exam.unpublish",slug);
}
export function publicPaper(manifest:ExamManifest,skill:Skill,mode:Mode):PublicPaper {
  const {paper}=manifest;
  if(skill==="writing") {
    const publicTask=({image,...task}:Writing):Writing=>({...task,hasImage:Boolean(image),guidance:mode==="exam"?"":task.guidance});
    return {skill,tasks:[publicTask(paper.writing[0]),publicTask(paper.writing[1])]};
  }
  if(skill==="speaking") return {skill,speaking:paper.speaking};
  const groups:PublicGroup[]=paper[skill].map(group=>({
    title:group.title,text:group.text,
    questions:group.questions.map(({id,type,prompt,options,limit,choose,visual})=>({
      id,type,prompt,options,limit,choose,visual,
      ...(mode==="practice"?{hint:"Identify the type of information needed, then check the exact wording, number or relationship in the source."}:{}),
    })),
  }));
  return {skill,groups};
}
