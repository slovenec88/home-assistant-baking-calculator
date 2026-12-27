// Run with the same local server and Chromium setup as import.cjs.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const test = require("node:test");
const key = "dough-ratio-assistant:timers:v1";
const url = "http://127.0.0.1:8000/";
const fold = {id:"fold:Rest@2",kind:"fold",step:"Rest",round:2,count:3,
  interval:1800000,total:1800000,batch:"Sunday loaf"};

async function setup(t) {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(() => browser.close());
  const context = await browser.newContext({locale:"en",viewport:{width:360,height:740},serviceWorkers:"block"});
  const page = await context.newPage();
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors,[]));
  return page;
}

test("web reminders auto-silence separately and snoozing preserves the fold interval", async t => {
  const page = await setup(t);
  await page.goto(url);
  await page.click("#sb");
  assert.equal(await page.textContent("#ring-duration"),"2 min");
  await page.click("#ring-duration");
  await page.getByRole("button",{name:"30 s",exact:true}).click();
  await page.click("#rail button:first-child");
  await page.click("#view-recipe");
  await page.evaluate(({key,fold})=>{
    const now=Date.now();
    localStorage.setItem(key,JSON.stringify([{...fold,end:now-31000,done:true,soundingSince:now-31000},
      {...fold,id:"fold:Rest",batch:"Friday loaf",end:now-100}]));
    dispatchEvent(new StorageEvent("storage",{key}));
  },{key,fold});
  await page.click(".sheet-alert");
  await page.waitForSelector(".alarm-card.quiet");
  assert.equal(await page.locator(".silence").count(),1);
  await page.click(".silence");
  assert.equal(await page.locator(".alarm-card.quiet").count(),2);
  const card = page.locator('[data-id="fold:Rest@2"]');
  await card.locator(".later button").first().click();
  const timers = () => page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const snoozed=(await timers()).find(x=>x.id===fold.id);
  assert.equal(snoozed.total,300000);
  assert.equal(snoozed.interval,1800000);
  assert.equal(snoozed.round,2);
  await page.click('.alarm-card .complete');
  const next=(await timers()).find(x=>x.id!==fold.id);
  assert.equal(next.round,3);
  assert.equal(next.total,1800000);
});

test("notification opens the matching alarm and routes actions to Android", async t => {
  const page = await setup(t);
  await page.addInitScript(fold=>{
    const timer={...fold,end:Date.now(),ringing:true,clip:"fold",title:"Fold the dough"};
    window.calls=[];
    window.BakeAndroid={
      ringDuration:()=>120, list:()=>JSON.stringify([timer]),
      respond(id,end,action){
        calls.push([id,end===timer.end,action]);
        timer.muted=true;
        dispatchEvent(new Event('bake-timers'));
      }
    };
  },fold);
  await page.goto(url+"#timers/"+fold.id);
  await page.waitForSelector(".alarm-card video");
  assert(await page.locator(".alarm-card video").evaluate(v=>v.muted && v.loop));
  await page.click(".silence");
  await page.click(".complete");
  assert.deepEqual(await page.evaluate(()=>calls),[[fold.id,true,-2],[fold.id,true,-1]]);
});

test("late delivery starts a full burst and silence cancels the next repeat", async t=>{
  const page=await setup(t);
  await page.goto(url);
  await page.click("#sb");
  await page.click("#ring-duration");
  await page.getByText("30 s every 5 min",{exact:true}).click();
  await page.click("#timers");
  const advance=async ms=>page.evaluate(({key,fold,ms})=>{
    const timer=JSON.parse(localStorage.getItem(key)||"[]")[0]||{...fold,end:Date.now()-23*60000};
    if(timer.soundingSince)timer.soundingSince-=ms;
    if(timer.repeatAt)timer.repeatAt-=ms;
    localStorage.setItem(key,JSON.stringify([timer]));
    dispatchEvent(new StorageEvent("storage",{key}));
  },{key,fold,ms});
  await advance(0);
  await page.waitForSelector(".alarm-card:not(.quiet,.waiting)");
  await advance(31000);
  await page.waitForSelector(".alarm-card.waiting");
  await advance(270000);
  await page.waitForSelector(".alarm-card:not(.quiet,.waiting)");
  await advance(31000);
  await page.click(".waiting .silence");
  await advance(300000);
  await page.waitForSelector(".alarm-card.quiet");
  assert.equal(await page.locator(".silence").count(),0);
});

test("Android alarm log renders local entries and can be cleared",async t=>{
  const page=await setup(t);
  await page.addInitScript(()=>{
    let events=[{time:Date.now(),end:Date.now(),event:"Playback started",id:"test",volume:5,dnd:2}];
    window.BakeAndroid={ringDuration:()=>-300,list:()=>"[]",alarmLog:()=>JSON.stringify(events),clearAlarmLog:()=>events=[]};
  });
  await page.goto(url+"?lang=sl");
  await page.click("#sb");
  await page.click(".alarm-log summary");
  assert.match(await page.innerText(".alarm-log"),/Predvajanje se je začelo/);
  await page.click(".alarm-log button");
  assert.match(await page.innerText(".alarm-log"),/Zaenkrat še ni alarmov/);
});

test("repeat settings sync between tabs and sounding timers precede waiting batches",async t=>{
  const page=await setup(t);
  await page.goto(url);
  const second=await page.context().newPage();
  await second.goto(url);
  await page.click("#sb");
  await page.click("#ring-duration");
  await page.getByText("30 s every 5 min",{exact:true}).click();
  await second.waitForFunction(()=>BK.ringSeconds===-300);
  await second.click("#timers");
  await page.evaluate(({key,fold})=>{
    const now=Date.now();
    localStorage.setItem(key,JSON.stringify([
      {...fold,done:true,end:now-60000,repeatAt:now+240000},
      {...fold,id:"fold:Rest@3",batch:"Friday loaf",end:now-500}
    ]));
  },{key,fold});
  await second.waitForSelector(".alarm-card.waiting");
  assert.equal(await second.locator(".alarm-card").first().getAttribute("data-id"),"fold:Rest@3");
});
