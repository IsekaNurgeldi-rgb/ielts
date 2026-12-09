import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { exams } from "../lib/exams";
import { manifestSchema,originalManifest } from "../lib/manifest";
import { paper01 } from "../lib/content/paper01";
import { paper02 } from "../lib/content/paper02";

async function main(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.SUPABASE_SECRET_KEY;
 if(!url||!key) throw Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local.");
 const supabase=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 for(const [index,paper] of [paper01,paper02].entries()){
  const manifest=manifestSchema.parse(originalManifest(exams[index],paper));
  for(const audio of manifest.listeningAudio){
   const bytes=await readFile(join(process.cwd(),"assets/listening",audio.path));
   const {error}=await supabase.storage.from("bandroom-materials").upload(audio.path,bytes,{contentType:"audio/mpeg",upsert:true});
   if(error) throw Error(`Upload failed for ${audio.path}: ${error.message}`);
  }
  const {data,error:lookupError}=await supabase.from("exams").select("slug").eq("slug",manifest.slug).maybeSingle();
  if(lookupError) throw Error(lookupError.message);
  if(!data){
   const {error}=await supabase.rpc("br_import_exam",{bundle:manifest,visible:true});
   if(error) throw Error(error.message);
  }
  console.log(`Ready: ${manifest.slug}`);
 }
}
void main().catch(error=>{console.error((error as Error).message);process.exitCode=1;});
