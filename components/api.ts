"use client";
export class RequestError extends Error {
  constructor(public status:number,message:string) { super(message); }
}
export async function api<T>(data:Record<string,unknown>,keepalive=false):Promise<T> {
  const response=await fetch("/api/bandroom",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),keepalive});
  const result=await response.json();
  if(!response.ok) throw new RequestError(response.status,result.error || "The request could not be completed.");
  return result as T;
}
import type { Scope } from "@/lib/business-types";
import type { ExamMeta } from "@/lib/manifest";
export type Status = { examActive:boolean; user: {id:string;email:string|null;admin:boolean;preview:boolean;guest:boolean;member:boolean} | null; preview:boolean; connected:boolean; ai:boolean; contact:string|null; access:Scope[];catalogue:ExamMeta[] };
export async function getStatus():Promise<Status> {
  const response=await fetch("/api/bandroom",{cache:"no-store"});
  if(!response.ok) throw new Error("The connection status is unavailable.");
  return response.json();
}
