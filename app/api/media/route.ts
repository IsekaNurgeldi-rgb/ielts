import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { join } from "node:path";
import { ApiError,isPreview,requireUser,service } from "@/lib/auth";
import { manifestFor } from "@/lib/papers";
import { expired,owned,requirePracticeAvailable } from "@/lib/attempts";

export const runtime="nodejs";
export async function GET(request:Request) {
  try {
    const params=new URL(request.url).searchParams;
    const id=params.get("id") || "";
    const part=Number(params.get("part"));
    const visual=Number(params.get("visual"));
    if(!/^[0-9a-f-]{36}$/i.test(id) || (![1,2,3,4].includes(part)&&![1,2].includes(visual))) throw new ApiError(400,"Invalid recording.");
    const user=await requireUser();
    const attempt=await owned(user,id);
    if(attempt.finishedAt||expired(attempt)||(visual?attempt.skill!=="writing":attempt.skill!=="listening")) throw new ApiError(404,"Media is unavailable.");
    const manifest=await manifestFor(attempt.examId);
    const file=visual?manifest.paper.writing[visual-1]?.image:manifest.listeningAudio[part-1]?.path;
    if(!file||file.split("/").some(segment=>!segment||segment===".."||segment===".")) throw new ApiError(404,"Media is unavailable.");
    if(attempt.mode==="practice") {
      await requirePracticeAvailable(user);
    } else if(!visual) {
      if(!attempt.listeningAt) throw new ApiError(403,"Start the recording first.");
      const elapsed=(Date.now()-Date.parse(attempt.listeningAt))/1000;
      let boundary=0;
      const active=manifest.listeningAudio.findIndex(track=>{boundary+=track.seconds;return elapsed+3<boundary;});
      const current=active<0?4:active+1;
      if(part !== current && part !== Math.max(1,current-1)) throw new ApiError(403,"This part is unavailable.");
    }
    if(!isPreview()){
      const {data,error}=await service().storage.from("bandroom-materials").createSignedUrl(file,60);
      if(error||!data?.signedUrl) throw new ApiError(404,"Media is unavailable.");
      const range=request.headers.get("range");
      if(attempt.mode==="practice") return new Response(null,{status:307,headers:{Location:data.signedUrl,"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
      const remote=await fetch(data.signedUrl,{cache:"no-store",headers:range?{Range:range}:{}});
      const headers=new Headers({"Cache-Control":"private, no-store","Cross-Origin-Resource-Policy":"same-origin"});
      for(const name of ["content-type","accept-ranges","content-length","content-range"]){const value=remote.headers.get(name);if(value)headers.set(name,value);}
      return new Response(remote.body,{status:remote.status,headers});
    }
    if(visual) throw new ApiError(404,"Media is unavailable.");
    const path=join(process.cwd(),"assets/listening",file);
    const {size}=await stat(path);
    const headers=new Headers({"Content-Type":"audio/mpeg","Accept-Ranges":"bytes","Cache-Control":"private, no-store","Cross-Origin-Resource-Policy":"same-origin"});
    let start=0,end=size-1,status=200;
    const range=request.headers.get("range");
    if(range) {
      const match=/^bytes=(\d*)-(\d*)$/.exec(range);
      if(!match || (!match[1]&&!match[2])) return new Response(null,{status:416,headers:{"Content-Range":`bytes */${size}`}});
      if(!match[1]) start=Math.max(0,size-Number(match[2]));
      else {
        start=Number(match[1]);
        if(match[2]) end=Math.min(size-1,Number(match[2]));
      }
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=size) {
        return new Response(null,{status:416,headers:{"Content-Range":`bytes */${size}`}});
      }
      status=206;
      headers.set("Content-Range",`bytes ${start}-${end}/${size}`);
    }
    headers.set("Content-Length",String(end-start+1));
    return new Response(Readable.toWeb(createReadStream(path,{start,end})) as ReadableStream<Uint8Array>,{headers,status});
  } catch(error) {
    return new Response(null,{status:error instanceof ApiError?error.status:404});
  }
}
