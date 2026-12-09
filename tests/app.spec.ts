import { test,expect,type APIRequestContext,type BrowserContext } from "@playwright/test";

const port=3011;
const origin=`http://localhost:${port}`;
async function request(api:APIRequestContext,body:Record<string,unknown>){
 return api.post("/api/bandroom",{data:body,headers:{Origin:origin}});
}
const adminToken="14ea3251-23cd-4696-9de8-3e70569ac626";
async function adminContext(context:BrowserContext){
 await context.addCookies([{name:"br_preview",value:adminToken,url:origin,httpOnly:true}]);
}
test("home adapts at all requested widths and computes bands in three languages",async({page})=>{
 await page.goto("/");
 await expect(page.getByRole("heading",{level:1})).toContainText("YOUR NEXT BAND");
 for(const width of [320,375,390,430,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:900});
  const display=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:window.innerWidth}));
  expect(display.scroll,`viewport ${width}`).toBeLessThanOrEqual(display.viewport);
 }
 await page.getByLabel("Writing",{exact:true}).selectOption("7");
 await expect(page.locator("output")).toHaveText("6.5");
 await page.getByLabel("Switch language").selectOption("ru");
 await expect(page.getByRole("heading",{level:1})).toContainText("ВАШ СЛЕДУЮЩИЙ BAND");
 await page.getByLabel("Переключить язык").selectOption("kk");
 await page.reload();
 await expect(page.getByRole("heading",{level:1})).toContainText("КЕЛЕСІ БАЛЫҢЫЗ");
});
test("Reading saves offline, keeps marked questions and releases grading after submission",async({page,context})=>{
 await page.goto("/practice/reading");
 await page.getByRole("button",{name:"START PRACTICE"}).click();
 await expect(page.locator("legend").first()).toContainText("The city");
 const url=page.url();
 await context.setOffline(true);
 await page.locator("#question-1").getByLabel("True",{exact:true}).check();
 await page.locator("#question-1").getByRole("button",{name:"Mark for review"}).click();
 await expect(page.getByText("Connection lost. Draft saved in this browser.")).toBeVisible();
 await context.setOffline(false);
 await expect(page.getByText("Saved.",{exact:true})).toBeVisible();
 await page.reload();
 await expect(page.locator("#question-1").getByLabel("True",{exact:true})).toBeChecked();
 await expect(page.locator("#question-1").getByRole("button",{name:"Remove review mark"})).toBeVisible();
 const state=await request(context.request,{action:"state",id:url.split("/").at(-1)});
 const payload=await state.json();
 expect(payload.paper.groups[0].questions[0]).not.toHaveProperty("correct");
 expect(payload.paper.groups[0]).not.toHaveProperty("transcript");
 await page.getByRole("button",{name:"SUBMIT",exact:true}).click();
 await page.getByRole("button",{name:"CONFIRM SUBMISSION"}).click();
 await expect(page.getByRole("heading",{name:"YOUR PERFORMANCE."})).toBeVisible();
 await expect(page.getByText("1/40",{exact:true})).toBeVisible();
 const download=page.waitForEvent("download");
 await page.getByRole("button",{name:"Download report"}).click();
 expect((await download).suggestedFilename()).toMatch(/\.txt$/);
});
test("Listening exam streams on click and keeps its deadline on reload",async({page,context})=>{
 await page.goto("/exams/academic-01");
 await page.getByRole("button",{name:"START EXAM MODE"}).click();
 await expect(page.getByRole("timer")).toBeVisible();
 const id=page.url().split("/").at(-1);
 const locked=await context.request.get(`/api/media?id=${id}&part=1`);
 expect(locked.status()).toBe(403);
 const media=page.waitForResponse(response=>response.url().includes("/api/media?")&&response.ok());
 await page.getByRole("button",{name:"PLAY RECORDING",exact:true}).click();
 const audio=await media;
 expect(audio.headers()["content-type"]).toBe("audio/mpeg");
 await expect.poll(()=>page.locator("audio").evaluate(element=>(element as HTMLAudioElement).currentTime)).toBeGreaterThan(0);
 const before=await request(context.request,{action:"state",id}).then(result=>result.json());
 await page.reload();
 const after=await request(context.request,{action:"state",id}).then(result=>result.json());
 expect(after.attempt.deadline).toBe(before.attempt.deadline);
 await expect(page.locator("audio")).not.toHaveAttribute("controls");
});
test("Writing task switch and refresh preserve two drafts, Speaking uses the microphone",async({page,context})=>{
 await page.goto("/practice/writing");
 await page.getByRole("button",{name:"START PRACTICE"}).click();
 await page.getByRole("textbox",{name:/Your response/}).fill("Paper loans declined overall.");
 await page.getByRole("button",{name:"Task 2",exact:true}).click();
 await page.getByRole("textbox",{name:/Your response/}).fill("Schools must balance different priorities.");
 await expect(page.getByText("5 WORDS · MINIMUM 250")).toBeVisible();
 await expect(page.getByText("Saved.",{exact:true})).toBeVisible();
 await page.reload();
 await expect(page.getByRole("textbox",{name:/Your response/})).toHaveValue("Paper loans declined overall.");
 await page.getByRole("button",{name:"Task 2",exact:true}).click();
 await expect(page.getByRole("textbox",{name:/Your response/})).toHaveValue("Schools must balance different priorities.");
 await context.grantPermissions(["microphone"]);
 await page.goto("/practice/speaking");
 await page.getByRole("button",{name:"START PRACTICE"}).click();
 await page.getByRole("button",{name:"ENABLE MICROPHONE"}).click();
 await expect(page.getByText("Recording",{exact:true})).toBeVisible();
 await page.waitForTimeout(1150);
 await page.getByRole("button",{name:"Stop recording"}).click();
 await expect(page.getByText("1/3 PARTS SAVED ON THIS DEVICE")).toBeVisible();
});
test("admin protection, atomic key activation, access scope and session recovery",async({browser})=>{
 const admin=await browser.newContext();
 const first=await browser.newContext();
 const second=await browser.newContext();
 try{
  const locked=await request(first.request,{action:"start",examId:"academic-02",skill:"reading",mode:"practice"});
  expect(locked.status()).toBe(403);
  expect((await request(first.request,{action:"admin"})).status()).toBe(403);
  await adminContext(admin);
  await request(second.request,{action:"dashboard"});
  const client=await request(admin.request,{action:"client",name:"Integration learner",contact:""}).then(response=>response.json());
  const payment=await request(admin.request,{action:"payment",clientId:client.id,amount:150000,currency:"KZT",memo:"Mock",date:new Date().toISOString()}).then(response=>response.json());
  const issued=await request(admin.request,{action:"issueKey",clientId:client.id,paymentId:payment.id,scopes:[{examId:"academic-02",skill:"reading"}],days:14,remaining:1,subscription:false,label:"integration"}).then(response=>response.json());
  expect(issued.key).toMatch(/^BR-/);
  const claims=await Promise.all([first,second].map(browser=>request(browser.request,{action:"activate",key:issued.key})));
  expect(claims.map(result=>result.status()).sort()).toEqual([200,409]);
  const winner=claims[0].ok()?first:second;
  const loser=winner===first?second:first;
  const denied=claims.find(result=>result.status()===409)!;
  expect((await denied.json()).error).toBe("This access code has already been activated.");
  expect((await request(winner.request,{action:"start",examId:"academic-02",skill:"listening",mode:"exam"})).status()).toBe(403);
  const started=await request(winner.request,{action:"start",examId:"academic-02",skill:"reading",mode:"exam"}).then(result=>result.json());
  expect(started.id).toBeTruthy();
  expect((await request(loser.request,{action:"state",id:started.id})).status()).toBe(404);
  expect((await request(winner.request,{action:"finish",id:started.id})).ok()).toBe(true);
  expect((await request(winner.request,{action:"start",examId:"academic-02",skill:"reading",mode:"exam"})).status()).toBe(403);
  const snapshot=await request(admin.request,{action:"admin"}).then(result=>result.json());
  const key=snapshot.keys.find((row:{commercial:{client_id:string}})=>row.commercial?.client_id===client.id);
  expect(JSON.stringify(snapshot)).not.toContain(issued.key);
  expect((await request(admin.request,{action:"control",command:"reset",id:key.id})).ok()).toBe(true);
  expect((await request(winner.request,{action:"state",id:started.id})).status()).toBe(401);
  expect((await request(loser.request,{action:"activate",key:issued.key})).ok()).toBe(true);
  expect((await request(loser.request,{action:"state",id:started.id})).ok()).toBe(true);
  const expiredDate=new Date(Date.now()-86400000).toISOString();
  expect((await request(admin.request,{action:"control",command:"extend",id:key.id,date:expiredDate})).ok()).toBe(true);
  expect((await request(loser.request,{action:"state",id:started.id})).status()).toBe(401);
  expect((await request(loser.request,{action:"activate",key:issued.key})).status()).toBe(400);
 }finally{await Promise.all([admin.close(),first.close(),second.close()]);}
});
test("Disconnected AI is reported without fabricated results",async({page})=>{
 await page.goto("/tutor");
 await expect(page.getByText(/Chat becomes available when the owner connects OpenAI/)).toBeVisible();
 await expect(page.getByRole("button",{name:"SEND QUESTION"})).toHaveCount(0);
});


test("full mock advances through four sections and keeps the overall band pending without Speaking",async({context})=>{
 let runId:string|undefined;
 const ids:string[]=[];
 for(const skill of ["listening","reading","writing","speaking"]){
  const started=await request(context.request,{action:"start",examId:"academic-01",skill,mode:"exam",full:true,runId});
  expect(started.ok()).toBe(true);
  const attempt=await started.json();
  runId=attempt.runId;
  ids.push(attempt.id);
  expect((await request(context.request,{action:"finish",id:attempt.id})).ok()).toBe(true);
 }
 const report=await request(context.request,{action:"state",id:ids.at(-1)}).then(response=>response.json());
 expect(report.run).toHaveLength(4);
 expect(report.run.find((row:{skill:string})=>row.skill==="speaking").band).toBeNull();
 expect(report.source).toBe("Original IELTS-style practice material by BANDROOM.");
 const invalid=await context.request.post("/api/bandroom",{data:{action:"dashboard"},headers:{Origin:"https://example.org"}});
 expect(invalid.status()).toBe(403);
});
