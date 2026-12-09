import { z } from "zod";
import { aiReady,ApiError,enforceOrigin,requireUser,service } from "@/lib/auth";
import { assessSpeaking,examiner,speakPrompt,speakingModel,sttModel,transcribe,reserveAiBudget } from "@/lib/ai";
import { expired,owned,requirePracticeAvailable,settle } from "@/lib/attempts";
import { estimatedSpeakingBand } from "@/lib/exams";
import { paperFor } from "@/lib/papers";
import { updateAttempt } from "@/lib/store";

export const runtime="nodejs";
async function audio(value:FormDataEntryValue|null,max=8_800_000){
 if(!(value instanceof File)||value.size<2000||value.size>max) throw new ApiError(400,"A valid recording is required.");
 const clip=Buffer.from(await value.arrayBuffer());
 if(clip.toString("ascii",0,4)!=="RIFF"||clip.toString("ascii",8,12)!=="WAVE") throw new ApiError(415,"This recording format could not be read.");
 return clip;
}
export async function POST(request:Request){
 try{
  enforceOrigin(request);
  const user=await requireUser();
  if(!aiReady()) throw new ApiError(503,"Speaking assessment is not configured.");
  if(Number(request.headers.get("content-length"))>24_000_000) throw new ApiError(413,"The recordings are too large.");
  const form=await request.formData();
  const id=z.uuid().safeParse(form.get("id"));
  const language=z.enum(["en","ru","kk"]).safeParse(form.get("language"));
  if(!id.success||!language.success) throw new ApiError(400,"Invalid Speaking request.");
  const attempt=await settle(user,await owned(user,id.data));
  if(attempt.skill!=="speaking") throw new ApiError(409,"Open a Speaking section first.");
  const prompts=(await paperFor(attempt.examId)).speaking;
  if(form.get("mode")==="speech"){
   if(attempt.finishedAt||expired(attempt)) throw new ApiError(409,"This Speaking attempt has ended.");
   const text=form.get("prompt");
   if(typeof text!=="string"||![...prompts.intro,prompts.cue,prompts.followUp,...prompts.discussion].includes(text)) throw new ApiError(400,"Invalid prepared prompt.");
   await reserveAiBudget(user,"examiner-voice",25);
   return new Response(await speakPrompt(user,text),{headers:{"Content-Type":"audio/mpeg","Cache-Control":"private, no-store"}});
  }
  if(form.get("consent")!=="true") throw new ApiError(400,"Speaking assessment requires your consent.");
  if(form.get("mode")==="followup"){
   if(attempt.finishedAt||expired(attempt)||Date.now()-Date.parse(attempt.startedAt)<30000) throw new ApiError(409,"A follow-up is available after a spoken response.");
   const clip=await audio(form.get("part2"),5_000_000);
   await reserveAiBudget(user,"examiner",3);
   return Response.json({prompt:await examiner(user,clip,prompts.cue)},{headers:{"Cache-Control":"private, no-store"}});
  }
  await requirePracticeAvailable(user);
  if(!attempt.finishedAt||!attempt.result) throw new ApiError(409,"Submit your Speaking section first.");
  if(attempt.result.estimates) return Response.json(attempt,{headers:{"Cache-Control":"private, no-store"}});
  const clips=await Promise.all([1,2,3].map(part=>audio(form.get(`part${part}`))));
  await reserveAiBudget(user,"speaking",2,4);
  const storage=service().storage.from("bandroom-recordings");
  const paths=clips.map((_,i)=>`${user.id}/${attempt.id}/part-${i+1}.wav`);
  for(const [index,clip] of clips.entries()){
   const {error}=await storage.upload(paths[index],clip,{contentType:"audio/wav",upsert:true});
   if(error) throw new ApiError(503,"The recordings could not be saved.");
  }
  const transcript=await Promise.all(clips.map(clip=>transcribe(user,clip)));
  const {error:recordError}=await service().from("speaking_submissions").upsert(paths.map((object_path,i)=>({attempt_id:attempt.id,part:i+1,object_path,transcript:transcript[i]})));
  if(recordError) throw new ApiError(503,"The recording index could not be saved.");
  const {assessment,summary}=await assessSpeaking(user,clips,prompts,language.data);
  const band=assessment?estimatedSpeakingBand(assessment.bands):null;
  const result={...attempt.result,band,transcript,summary, ...(assessment?{estimates:[assessment]}:{}),
    model:`${speakingModel()} / ${sttModel()}`,method:"BANDROOM Speaking audio rubric 1.0"};
  return Response.json(await updateAttempt(user,attempt.id,attempt.revision,{result})||await owned(user,attempt.id),{headers:{"Cache-Control":"private, no-store"}});
 } catch(error){
  if(error instanceof ApiError)return Response.json({error:error.message},{status:error.status,headers:{"Cache-Control":"private, no-store"}});
  console.error("BANDROOM audio feedback failed",error instanceof Error?error.name:"unknown");
  return Response.json({error:"Speaking feedback could not be completed."},{status:502,headers:{"Cache-Control":"private, no-store"}});
 }
}
