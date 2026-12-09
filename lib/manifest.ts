import { z } from "zod";
import type { Skill } from "./exams";
import type { Paper } from "./question";

export const baseline = {
  listening:[0,1,2,4,6,8,10,12,13,15,16,19,23,26,30,32,35,37,39],
  reading:[0,1,2,4,6,8,9,11,13,14,15,19,23,27,30,33,35,37,39],
};
const typeNames=["Multiple Choice","Multiple Answers","Form Completion","Note Completion","Table Completion","Summary Completion","Sentence Completion","Flow-chart Completion","Matching","Map Labelling","Diagram Labelling","Short Answer","True / False / Not Given","Yes / No / Not Given","Matching Headings","Matching Information","Matching Features","Matching Sentence Endings"] as const;
const question=z.object({
  id:z.number().int().min(1).max(40),type:z.enum(typeNames),prompt:z.string().min(1).max(5000),
  options:z.array(z.object({value:z.string().min(1).max(40),label:z.string().min(1).max(500)})).min(2).max(30).optional(),
  limit:z.object({words:z.number().int().min(0).max(10),numbers:z.number().int().min(0).max(4)}).optional(),
  choose:z.number().int().min(2).max(5).optional(),visual:z.array(z.string().max(500)).max(20).optional(),
  correct:z.array(z.string().min(1).max(250)).min(1).max(30),explanation:z.string().min(1).max(3000),
  explanations:z.object({ru:z.string().max(3000).optional(),kk:z.string().max(3000).optional()}).optional(),
  each:z.boolean().optional(),
}).superRefine((value,ctx)=>{
  if(value.options&&(!value.correct.every(key=>value.options!.some(option=>option.value===key))||new Set(value.options.map(option=>option.value)).size!==value.options.length)) ctx.addIssue({code:"custom",message:"Answer keys must reference unique option values."});
  if(value.choose&&(value.correct.length!==value.choose||!value.each||!value.options||new Set(value.correct).size!==value.choose)) ctx.addIssue({code:"custom",message:"A multiple-answer question requires matching distinct options and one mark per correct selection."});
});
const group=z.object({title:z.string().min(1).max(240),text:z.string().max(25000).optional(),transcript:z.array(z.string().max(8000)).max(200).optional(),questions:z.array(question).min(1).max(40)});
const writing=z.object({title:z.string().min(1).max(240),task:z.string().min(1).max(4000),
  visual:z.object({label:z.string().max(180),columns:z.array(z.string().max(100)).min(2).max(12),rows:z.array(z.array(z.string().max(100)).min(2).max(12)).min(1).max(50)}).optional(),
  guidance:z.string().max(1800),image:z.string().regex(/^[a-z0-9][a-z0-9/_.-]{1,180}\.(png|webp|jpg)$/i).optional()});
const thresholds=z.array(z.number().int().min(0).max(40)).length(19).refine(values=>values[0]===0&&values.every((value,i)=>i===0||value>values[i-1]),"Scoring thresholds must be strictly increasing, beginning at zero.");
const source=z.object({
  publisher:z.string().min(1).max(180),collection:z.string().min(1).max(180).nullable(),year:z.number().int().min(1900).max(2100).nullable(),
  testNumber:z.string().min(1).max(32).nullable(),url:z.url({protocol:/^https$/}).nullable(),
  license:z.enum(["original","commercial-license","public-domain"]),note:z.string().min(1).max(500),
});
export const manifestSchema=z.object({
  slug:z.string().regex(/^[a-z0-9][a-z0-9-]{2,59}$/),title:z.string().min(1).max(150),
  subtitle:z.string().max(180).default(""),subtitleRu:z.string().max(180).default(""),subtitleKk:z.string().max(180).default(""),
  source,access:z.enum(["open","key"]),scoring:z.object({listening:thresholds,reading:thresholds,description:z.string().min(1).max(500)}),
  listeningAudio:z.array(z.object({path:z.string().regex(/^[a-z0-9][a-z0-9/_.-]{1,180}\.mp3$/i),seconds:z.number().int().min(45).max(1500)})).length(4),
  paper:z.object({
    listening:z.array(group).length(4),reading:z.array(group).length(3),writing:z.tuple([writing,writing]),
    speaking:z.object({intro:z.array(z.string().min(1).max(500)).min(1).max(15),cue:z.string().min(1).max(500),points:z.array(z.string().min(1).max(500)).min(1).max(9),followUp:z.string().min(1).max(500),discussion:z.array(z.string().min(1).max(500)).min(1).max(15)}),
  }),
}).superRefine((manifest,ctx)=>{
  if(manifest.source.license!=="original"&&!manifest.source.url) ctx.addIssue({code:"custom",path:["source","url"],message:"Imported third-party content requires a source link."});
  for(const skill of ["listening","reading"] as const){
    let id=1;
    for(const [i,section] of manifest.paper[skill].entries()){
      if(skill==="reading"&&!section.text) ctx.addIssue({code:"custom",path:["paper",skill,i,"text"],message:"A reading passage is required."});
      const start=id;
      for(const q of section.questions){
        if(q.id!==id) ctx.addIssue({code:"custom",path:["paper",skill,i,"questions"],message:`Expected question ${id}.`});
        id+=q.choose||1;
      }
      if(skill==="listening"&&id-start!==10) ctx.addIssue({code:"custom",path:["paper",skill,i],message:"A Listening part needs ten marks."});
    }
    if(id!==41) ctx.addIssue({code:"custom",path:["paper",skill],message:"This section must contain forty marks."});
  }
});
export type ExamManifest = z.infer<typeof manifestSchema>;
export type StoredExam = {id:string;slug:string;title:string;published:boolean;manifest:ExamManifest;created_at:string};
export type ExamMeta = {id:string;number:string;title:string;subtitle:string;subtitleRu:string;subtitleKk?:string;source:string;year:number|null;access:"open"|"key";skills:Skill[];minutes?:number;sourceUrl?:string|null};
export function examMeta(manifest:ExamManifest):ExamMeta {
  return {id:manifest.slug,number:manifest.source.testNumber||"—",title:manifest.title,subtitle:manifest.subtitle,subtitleRu:manifest.subtitleRu,subtitleKk:manifest.subtitleKk,source:manifest.source.publisher,year:manifest.source.year,access:manifest.access,skills:["listening","reading","writing","speaking"],
    minutes:135+Math.ceil(manifest.listeningAudio.reduce((sum,part)=>sum+part.seconds,0)/60),sourceUrl:manifest.source.url};
}
export function originalManifest(metadata:ExamMeta,paper:Paper):ExamManifest {
  return {slug:metadata.id,title:metadata.title,subtitle:metadata.subtitle,subtitleRu:metadata.subtitleRu,subtitleKk:metadata.subtitleKk||"",
    source:{publisher:"BANDROOM Original",collection:null,year:2026,testNumber:metadata.number,url:null,license:"original",note:"Original IELTS-style practice material by BANDROOM."},
    access:metadata.access,scoring:{...baseline,description:"Approximate BANDROOM thresholds anchored to published IELTS averages."},
    listeningAudio:[1,2,3,4].map(part=>({path:`${metadata.id}-${part}.mp3`,seconds:part===4?540:480})),paper};
}
