// Minimal client for the official Telegram Bot API (https://core.telegram.org/bots/api). No framework dependency.
export type Keyboard={text:string;callback_data:string}[][];
export type SendResult={ok:boolean;messageId?:number;error?:string;retryAfterMs?:number;permanent?:boolean};
export interface TelegramApi {
  sendMessage(chatId:string,text:string,kb?:Keyboard):Promise<SendResult>;
  editMessage(chatId:string,messageId:number,text:string,kb?:Keyboard):Promise<SendResult>;
  answerCallback(id:string,text?:string):Promise<SendResult>;
}
export class HttpTelegram implements TelegramApi {
  constructor(private token:string,private fetchFn:typeof fetch=fetch){}
  private async call(method:string,body:unknown):Promise<SendResult>{
    for(let i=0;i<2;i++){
      try{
        const response=await this.fetchFn(`https://api.telegram.org/bot${this.token}/${method}`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(10_000)});
        const json=await response.json() as {ok:boolean;result?:{message_id?:number};description?:string;parameters?:{retry_after?:number}};
        if(json.ok) return {ok:true,messageId:json.result?.message_id};
        if(response.status===429) return {ok:false,error:"rate_limited",retryAfterMs:(json.parameters?.retry_after??5)*1000};
        if(response.status>=500&&i===0) continue;
        return {ok:false,error:`${response.status} ${json.description??""}`.trim(),permanent:response.status>=400&&response.status<500};
      }catch{ if(i===1) return {ok:false,error:"network"}; }
    }
    return {ok:false,error:"unknown"};
  }
  sendMessage(chatId:string,text:string,kb?:Keyboard){return this.call("sendMessage",{chat_id:chatId,text,reply_markup:kb?{inline_keyboard:kb}:undefined,link_preview_options:{is_disabled:true}});}
  async editMessage(chatId:string,messageId:number,text:string,kb?:Keyboard){
    const r=await this.call("editMessageText",{chat_id:chatId,message_id:messageId,text,reply_markup:kb?{inline_keyboard:kb}:undefined,link_preview_options:{is_disabled:true}});
    return !r.ok&&/not modified/.test(r.error??"")?{ok:true}:r;
  }
  answerCallback(id:string,text?:string){return this.call("answerCallbackQuery",{callback_query_id:id,text});}
}
/** Local/test adapter: records calls; can simulate an outage. Used when no token is configured. */
export class FakeTelegram implements TelegramApi {
  sent:{chatId:string;text:string;kb?:Keyboard;messageId:number}[]=[];edits:{chatId:string;messageId:number;text:string;kb?:Keyboard}[]=[];answers:{id:string;text?:string}[]=[];down=false;private seq=100;
  async sendMessage(chatId:string,text:string,kb?:Keyboard){if(this.down)return {ok:false,error:"network"};const messageId=++this.seq;this.sent.push({chatId,text,kb,messageId});return {ok:true,messageId};}
  async editMessage(chatId:string,messageId:number,text:string,kb?:Keyboard){if(this.down)return {ok:false,error:"network"};this.edits.push({chatId,messageId,text,kb});return {ok:true};}
  async answerCallback(id:string,text?:string){this.answers.push({id,text});return {ok:true};}
}
let instance:TelegramApi|undefined;
export function telegram():TelegramApi {
  if(!instance) instance=process.env.TELEGRAM_BOT_TOKEN?new HttpTelegram(process.env.TELEGRAM_BOT_TOKEN):new FakeTelegram();
  return instance;
}
export function setTelegram(api:TelegramApi){instance=api;}
