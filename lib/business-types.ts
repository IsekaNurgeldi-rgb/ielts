import type { Skill } from "./exams";
export type Scope = {examId:string;skill:Skill|null};
export type Client = {id:string;name:string;contact:string;created_at:string;blocked_at:string|null};
export type Payment = {id:string;client_id:string;amount_minor:number;currency:string;memo:string;paid_at:string;recorded_by:string;created_at:string};
export type BrowserSession = {digest:string;client_id:string;key_digest:string|null;created_at:string;expires_at:string;revoked_at:string|null};
export type Commercial = {client_id:string;payment_id:string;scopes:Scope[];remaining:number|null;used:number;activated_at:string|null;subscription:boolean};
export type Audit = {id:string;actor:string;action:string;subject:string;created_at:string};
export type Conversation = {id:string;user_id:string;messages:{role:"user"|"assistant";content:string}[];updated_at:string};
