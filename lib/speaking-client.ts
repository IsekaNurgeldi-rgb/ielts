"use client";

function openRecordings() {
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open("bandroom-recordings",1);
    request.onupgradeneeded=()=>request.result.createObjectStore("clips");
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
export async function storeClip(attempt:string,part:number,blob:Blob) {
  const database=await openRecordings();
  return new Promise<void>((resolve,reject)=>{
    const transaction=database.transaction("clips","readwrite");
    transaction.objectStore("clips").put(blob,`${attempt}:${part}`);
    transaction.oncomplete=()=>{database.close();resolve();};
    transaction.onerror=()=>{database.close();reject(transaction.error);};
  });
}
export async function getClip(attempt:string,part:number) {
  const database=await openRecordings();
  return new Promise<Blob | undefined>((resolve,reject)=>{
    const transaction=database.transaction("clips","readonly");
    const request=transaction.objectStore("clips").get(`${attempt}:${part}`);
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    transaction.oncomplete=()=>database.close();
  });
}
export async function wav(blob:Blob) {
  const audio = new AudioContext();
  let decoded:AudioBuffer;
  try { decoded=await audio.decodeAudioData(await blob.arrayBuffer()); }
  finally { await audio.close(); }
  const rate=16000;
  const offline=new OfflineAudioContext(1,Math.ceil(decoded.duration*rate),rate);
  const source=offline.createBufferSource();
  source.buffer=decoded;
  source.connect(offline.destination);
  source.start();
  const rendered=await offline.startRendering();
  const pcm=rendered.getChannelData(0);
  const result=new DataView(new ArrayBuffer(44+pcm.length*2));
  for (const [text,offset] of [["RIFF",0],["WAVE",8],["fmt ",12],["data",36]] as const) {
    for(let i=0;i<text.length;i++) result.setUint8(offset+i,text.charCodeAt(i));
  }
  for (const [offset,value] of [[4,36+pcm.length*2],[16,16],[24,rate],[28,rate*2],[40,pcm.length*2]]) result.setUint32(offset,value,true);
  for (const [offset,value] of [[20,1],[22,1],[32,2],[34,16]]) result.setUint16(offset,value,true);
  for(let i=0;i<pcm.length;i++) result.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,pcm[i]))*32767),true);
  return new Blob([result.buffer],{type:"audio/wav"});
}
