import { defineConfig,devices } from "@playwright/test";
import { existsSync } from "node:fs";

const port=3011;
const origin=`http://localhost:${port}`;
const hostBrowser=process.env.BANDROOM_CHROMIUM||(existsSync("/usr/bin/chromium")?"/usr/bin/chromium":undefined);
export default defineConfig({
 testDir:"./tests",fullyParallel:false,workers:1,timeout:45000,
 use:{baseURL:origin,trace:"retain-on-failure"},
 projects:[
  {name:"chromium",testMatch:"**/app.spec.ts",use:{browserName:"chromium",launchOptions:{executablePath:hostBrowser,args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]}}},
  ...(process.env.BANDROOM_TEST_WEBKIT==="1"?[{name:"webkit-iphone",testMatch:"**/mobile.webkit.spec.ts",use:devices["iPhone 14"]}]:[]),
 ],
 webServer:{
  command:`npm run start -- --hostname 0.0.0.0 --port ${port}`,
  url:origin,timeout:120000,env:{BANDROOM_LOCAL_PREVIEW:"1",BANDROOM_DATA_DIR:`/tmp/bandroom-pw-${process.pid}`,BANDROOM_PREVIEW_TEST_ADMIN:"14ea3251-23cd-4696-9de8-3e70569ac626",APP_URL:origin,NEXT_PUBLIC_SUPABASE_URL:"",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"",NEXT_PUBLIC_SUPABASE_ANON_KEY:"",SUPABASE_SECRET_KEY:"",SUPABASE_SERVICE_ROLE_KEY:"",OPENAI_API_KEY:""},
 },
});
