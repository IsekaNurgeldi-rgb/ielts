import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { isPreview } from "@/lib/auth";

export const runtime="nodejs";
export async function GET(){
 const path=process.env.BANDROOM_SOURCE_ARCHIVE;
 if(!isPreview()||!path) return new Response(null,{status:404});
 try{
  const {size}=await stat(path);
  return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream<Uint8Array>,{headers:{
   "Content-Type":"application/zip","Content-Disposition":'attachment; filename="BANDROOM-source.zip"',
   "Content-Length":String(size),"Cache-Control":"private, no-store",
  }});
 }catch{return new Response(null,{status:404});}
}
