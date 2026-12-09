import { foundationHealth } from "@/lib/foundation-health";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { aiReady,ApiError,appOrigin,auth,currentUser,enforceOrigin,isPreview,requireUser,supabaseReady } from "@/lib/auth";
import { attemptView,expired,liveExam,newAttempt,owned,requirePracticeAvailable,settle,startListening } from "@/lib/attempts";
import { activeExam,add,attempts,adminSnapshot,mutate,profile,quota,select,updateAttempt,updateProfile } from "@/lib/store";
import { assessWriting,tutor,reserveAiBudget,writingModel,translateReview } from "@/lib/ai";
import { estimatedWritingBand,skills } from "@/lib/exams";
import { catalogue,changePublication,manifestFor,paperFor,publish } from "@/lib/papers";
import { manifestSchema } from "@/lib/manifest";
import { settings,updateSettings } from "@/lib/settings";
import { vocabulary } from "@/lib/vocabulary";
import { activateBrowser,commercialSnapshot,control,createClientRecord,createKey,eraseClient,payment } from "@/lib/business";

export const runtime="nodejs";
const uuid=z.uuid();
const slug=z.string().regex(/^[a-z0-9][a-z0-9-]{2,59}$/);
const hash=z.string().regex(/^[a-f0-9]{64}$/);
const language=z.enum(["en","ru","kk"]).default("en");
const answers=z.record(z.string().regex(/^([1-9]|[1-3][0-9]|40)$/),z.union([z.string().max(33000),z.array(z.string().max(200)).max(5)]));
const message=z.object({role:z.enum(["user","assistant"]),content:z.string().trim().min(1).max(5000)});
const payload=z.discriminatedUnion("action",[
 z.object({action:z.literal("signIn"),email:z.email().max(254),password:z.string().min(8).max(128)}),
 z.object({action:z.literal("signOut")}),
 z.object({action:z.literal("start"),examId:slug,skill:z.enum(skills),mode:z.enum(["exam","practice"]),full:z.boolean().default(false),runId:uuid.optional()}),
 z.object({action:z.literal("state"),id:uuid}),
 z.object({action:z.literal("listen"),id:uuid}),
 z.object({action:z.literal("save"),id:uuid,revision:z.number().int().nonnegative(),answers,flags:z.array(z.number().int().min(1).max(40)).max(40),notes:z.string().max(12000),highlights:z.record(z.string().regex(/^[0-2]$/),z.array(z.string().min(1).max(500)).max(80))}),
 z.object({action:z.literal("finish"),id:uuid}),
 z.object({action:z.literal("writingFeedback"),id:uuid,language}),
 z.object({action:z.literal("dashboard")}),
 z.object({action:z.literal("profile"),target:z.number().min(0).max(9).multipleOf(.5).optional(),vocabulary:z.array(z.string().max(50)).max(150).optional()}).refine(input=>input.target!==undefined||input.vocabulary!==undefined),
 z.object({action:z.literal("activate"),key:z.string().min(10).max(100)}),
 z.object({action:z.literal("translate"),id:uuid,language:z.enum(["ru","kk"]),page:z.number().int().min(0).max(4)}),
 z.object({action:z.literal("conversation")}),
 z.object({action:z.literal("chat"),language,text:z.string().trim().min(1).max(3000)}),
 z.object({action:z.literal("clearChat")}),
 z.object({action:z.literal("admin")}),
 z.object({action:z.literal("client"),id:uuid.optional(),name:z.string().trim().min(1).max(100),contact:z.string().trim().max(180)}),
 z.object({action:z.literal("payment"),clientId:uuid,amount:z.number().int().min(1).max(1_000_000_000),currency:z.string().regex(/^[A-Z]{3}$/),memo:z.string().trim().max(160),date:z.iso.datetime()}),
 z.object({action:z.literal("issueKey"),clientId:uuid,paymentId:uuid,scopes:z.array(z.object({examId:slug,skill:z.enum(skills).nullable()})).min(1).max(30),
   days:z.number().int().min(1).max(365),remaining:z.number().int().min(1).max(999).nullable(),subscription:z.boolean(),label:z.string().trim().max(100)}),
 z.object({action:z.literal("control"),command:z.enum(["block","unblock","revokeSession","revokeKey","reset","extend"]),id:z.union([hash,uuid]),date:z.iso.datetime().optional()}),
 z.object({action:z.literal("erase"),id:uuid}),
 z.object({action:z.literal("import"),manifest:manifestSchema,published:z.boolean(),replace:z.boolean().default(false)}),
 z.object({action:z.literal("publish"),slug,published:z.boolean()}),
 z.object({action:z.literal("adminManifest"),slug}),
 z.object({action:z.literal("health")}),
 z.object({action:z.literal("settings"),contact:z.string().trim().max(180),languages:z.array(z.enum(["en","ru","kk"])).min(1).max(3),ai_daily_limit:z.number().int().min(1).max(1000)}),
]);
function json(value:unknown,status=200) {return NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});}
function publicUser(user:Awaited<ReturnType<typeof currentUser>>) {
 return user?{id:user.id,email:user.email,admin:user.admin,preview:user.preview,guest:Boolean(user.session&&!user.key),member:Boolean(user.key)}:null;
}
function requester(request:Request){
 const ip=request.headers.get("x-real-ip")||request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()||"direct";
 const key=createHash("sha256").update(`${process.env.BANDROOM_KEY_PEPPER || "bandroom-local"}:${ip}`).digest("hex").slice(0,32);
 return {id:`${key.slice(0,8)}-${key.slice(8,12)}-${key.slice(12,16)}-${key.slice(16,20)}-${key.slice(20)}`,email:null,admin:false,preview:isPreview()};
}
export async function GET(){
 try {
  const user=await currentUser();
  const running=user?await activeExam(user):null;
  return json({examActive:Boolean(running&&!expired(running)),user:publicUser(user),preview:isPreview(),connected:supabaseReady(),ai:aiReady(),contact:(await settings()).contact||null,
   access:user?.key?.commercial?.scopes||[],catalogue:await catalogue()});
 } catch {return json({error:"The connection is temporarily unavailable."},503);}
}
export async function POST(request:Request){
 try{
  enforceOrigin(request);
  if(!request.headers.get("content-type")?.startsWith("application/json")) throw new ApiError(415,"Send JSON.");
  if(Number(request.headers.get("content-length"))>4_000_000) throw new ApiError(413,"The request is too large.");
  const text=await request.text();
  if(text.length>4_000_000) throw new ApiError(413,"The request is too large.");
  const parsed=payload.safeParse(JSON.parse(text));
  if(!parsed.success) throw new ApiError(400,parsed.error.issues[0]?.path[0]==="manifest"?`Invalid manifest: ${parsed.error.issues[0].path.join(".")}. ${parsed.error.issues[0].message}`:"Check the submitted fields and try again.");
  const data=parsed.data;
  if(data.action!=="import"&&text.length>380000) throw new ApiError(413,"The request is too large.");
  if(data.action==="signIn"||data.action==="signOut"){
   if(!supabaseReady()) throw new ApiError(503,"Configure Supabase to use accounts.");
   const client=await auth();
   if(data.action==="signOut"){await client.auth.signOut();return json({ok:true});}
   if(!(await quota(requester(request),"sign-in",35)))throw new ApiError(429,"Too many sign-in attempts today.");
   const response=await client.auth.signInWithPassword({email:data.email,password:data.password});
   if(response.error) throw new ApiError(400,"Check your email and password.");
   return json({signedIn:Boolean(response.data.session)});
  }
  if(data.action==="activate"){
   if(!(await quota(requester(request),"activation",40))) throw new ApiError(429,"Too many activation attempts today.");
   return json(await activateBrowser(data.key));
  }
  const guestAction=data.action==="start"||data.action==="profile"||data.action==="dashboard";
  if(guestAction&&!(await currentUser())&&!(await quota(requester(request),"guest",80))) throw new ApiError(429,"The daily guest session limit has been reached.");
  const user=await requireUser(guestAction);
  if(data.action==="start"){
   await profile(user);
   return json(await newAttempt(user,data.examId,data.skill,data.mode,data.full,data.runId));
  }
  if(data.action==="state") return json(await attemptView(user,data.id));
  if(data.action==="listen") return json({attempt:await startListening(user,data.id),serverNow:Date.now()});
  if(data.action==="save"){
   const attempt=await owned(user,data.id);
   if(attempt.finishedAt||expired(attempt)) return json({attempt:await settle(user,attempt)});
   if(attempt.mode==="practice") await requirePracticeAvailable(user);
   const updated=await updateAttempt(user,data.id,data.revision,{answers:data.answers,flags:data.flags,notes:data.notes,highlights:data.highlights});
   return json({attempt:updated||await owned(user,data.id),conflict:!updated});
  }
  if(data.action==="finish"){
   const attempt=await owned(user,data.id);
   if(attempt.mode==="practice") await requirePracticeAvailable(user);
   return json(await settle(user,attempt,true));
  }
  if(data.action==="dashboard"){
   await liveExam(user);
   const [personal,history]=await Promise.all([profile(user),attempts(user)]);
   const summaries=history.map(({id,examId,skill,mode,runId,startedAt,deadline,finishedAt,result})=>({id,examId,skill,mode,runId,startedAt,deadline,finishedAt,band:result?.band??null,raw:result?.raw??null}));
   const grant=user.key?.commercial;
   return json({profile:personal,attempts:summaries,access:[...new Set(grant?.scopes.map(scope=>scope.examId)||[])],
     scopes:grant?.scopes||[],expiresAt:user.key?.expires_at||null,remaining:grant?.remaining??null,ai:aiReady(),user:publicUser(user)});
  }
  if(data.action==="profile"){
   const patch={...(data.target!==undefined?{target:data.target}:{}),...(data.vocabulary?{vocabulary:[...new Set(data.vocabulary)].filter(word=>vocabulary.some(entry=>entry.word===word))}:{})};
   return json(await updateProfile(user,patch));
  }
  if(data.action==="conversation"||data.action==="chat"||data.action==="clearChat"){
   await requirePracticeAvailable(user);
   const [record]=await select("ai_conversations",{id:user.id,user_id:user.id},1);
   if(data.action==="conversation") return json({messages:record?.messages||[]});
   if(data.action==="clearChat"){
    if(record) await mutate("ai_conversations",{id:user.id,user_id:user.id},{messages:[],updated_at:new Date().toISOString()});
    return json({messages:[]});
   }
   await reserveAiBudget(user,"tutor",18);
   const history=[...(record?.messages||[]).slice(-10),message.parse({role:"user",content:data.text})] as {role:"user"|"assistant";content:string}[];
   const [personal,work]=await Promise.all([profile(user),attempts(user,25)]);
   const ownSummaries=work.filter(item=>item.finishedAt).slice(0,10).map(item=>({skill:item.skill,band:item.result?.band,raw:item.result?.raw}));
   const answer=await tutor(history,data.language,{target:personal.target,attempts:ownSummaries},user);
   const messages=[...(record?.messages||[]),{role:"user" as const,content:data.text},{role:"assistant" as const,content:answer}].slice(-40);
   if(record) await mutate("ai_conversations",{id:user.id,user_id:user.id},{messages,updated_at:new Date().toISOString()});
   else await add("ai_conversations",{id:user.id,user_id:user.id,messages,updated_at:new Date().toISOString()});
   return json({messages});
  }
  if(data.action==="translate"){
   await requirePracticeAvailable(user);
   const attempt=await owned(user,data.id);
   if(!attempt.finishedAt||!attempt.result?.review) throw new ApiError(409,"Submit a Listening or Reading section first.");
   const items=attempt.result.review.slice(data.page*10,(data.page+1)*10).filter(item=>!item.explanations?.[data.language]);
   if(!items.length) return json(attempt);
   await reserveAiBudget(user,"review-translation",8);
   const translations=await translateReview(user,items.map(({id,explanation})=>({id,explanation})),data.language);
   const review=attempt.result.review.map(item=>{
    const text=translations.find(entry=>entry.id===item.id)?.text;
    return text?{...item,explanations:{...item.explanations,[data.language]:text}}:item;
   });
   return json(await updateAttempt(user,attempt.id,attempt.revision,{result:{...attempt.result,review}})||await owned(user,attempt.id));
  }
  if(data.action==="writingFeedback"){
   await requirePracticeAvailable(user);
   const attempt=await settle(user,await owned(user,data.id));
   if(attempt.skill!=="writing"||!attempt.finishedAt||!attempt.result) throw new ApiError(409,"Submit your Writing section first.");
   if(attempt.result.estimates||attempt.result.band===0) return json(attempt);
   await reserveAiBudget(user,"writing",3,2);
   const estimates=await assessWriting((await paperFor(attempt.examId)).writing,["1","2"].map(key=>String(attempt.answers[key]||"")),data.language,user);
   const band=estimatedWritingBand(estimates[0].bands,estimates[1].bands);
   return json(await updateAttempt(user,attempt.id,attempt.revision,{result:{...attempt.result,estimates,band,model:writingModel(),method:"BANDROOM Writing rubric 1.0"}})||await owned(user,attempt.id));
  }
  if(!user.admin) throw new ApiError(403,"Administrator access required.");
  if(data.action==="admin"){
   const [rows,managed,papers]=await Promise.all([adminSnapshot(),commercialSnapshot(),select("exams",{},150,"created_at")]);
   return json({asOf:Date.now(),...rows,...managed,papers:papers.map(({slug,title,published,manifest})=>({slug,title,published,license:manifest.source.license})),catalogue:await catalogue(),configuration:{origin:appOrigin(),ai:aiReady(),...await settings()}});
  }
  if(data.action==="health")return json(await foundationHealth());
  if(data.action==="settings"){await updateSettings(user,{contact:data.contact,languages:[...new Set(["en" as const,...data.languages])],ai_daily_limit:data.ai_daily_limit});return json({ok:true});}
  if(data.action==="client") return json(await createClientRecord(user,data.name,data.contact,data.id));
  if(data.action==="payment") return json(await payment(user,data.clientId,data.amount,data.currency,data.memo,data.date),201);
  if(data.action==="issueKey"){
   const catalog=await catalogue();
   if(data.scopes.some(scope=>!catalog.some(exam=>exam.id===scope.examId&&exam.access==="key"))) throw new ApiError(400,"Select a published exam that requires activation.");
   const commercial={client_id:data.clientId,payment_id:data.paymentId,scopes:data.scopes,remaining:data.remaining,used:0,activated_at:null,subscription:data.subscription};
   return json(await createKey(user,commercial,new Date(Date.now()+data.days*86400000).toISOString(),data.label),201);
  }
  if(data.action==="control"){await control(user,data.command,data.id,data.date);return json({ok:true});}
  if(data.action==="erase"){await eraseClient(user,data.id);return json({ok:true});}
  if(data.action==="adminManifest")return json(await manifestFor(data.slug));
  if(data.action==="import"){await publish(user,data.manifest,data.published,data.replace);return json({ok:true},201);}
  if(data.action==="publish"){await changePublication(user,data.slug,data.published);return json({ok:true});}
  throw new ApiError(400,"Unknown action.");
 }catch(error){
  if(error instanceof ApiError) return json({error:error.message},error.status);
  if(error instanceof SyntaxError) return json({error:"Invalid JSON."},400);
  console.error("BANDROOM request failed",error instanceof Error?error.name:"unknown");
  return json({error:"The request could not be completed. Please try again."},500);
 }
}
