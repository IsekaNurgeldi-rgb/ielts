import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { auth,supabaseReady } from "@/lib/auth";

export async function GET(request:Request) {
  const url=new URL(request.url);
  const token_hash=url.searchParams.get("token_hash");
  const type=url.searchParams.get("type") as EmailOtpType | null;
  const code=url.searchParams.get("code");
  const target=new URL("/account",process.env.BANDROOM_APP_ORIGIN || url.origin);
  if(supabaseReady() && token_hash && type==="email") {
    const {error}=await (await auth()).auth.verifyOtp({type,token_hash});
    if(!error){target.pathname="/progress";return NextResponse.redirect(target);}
  }
  if(supabaseReady() && code) {
    const {error}=await (await auth()).auth.exchangeCodeForSession(code);
    if(!error){target.pathname="/progress";return NextResponse.redirect(target);}
  }
  target.searchParams.set("confirmation","failed");
  return NextResponse.redirect(target);
}
