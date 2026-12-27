const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
const test=require("node:test");

async function setup(t){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(()=>browser.close());
  const context=await browser.newContext({locale:"en",viewport:{width:320,height:680},serviceWorkers:"block"});
  const p=await context.newPage();
  p.setDefaultTimeout(4000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  t.after(()=>assert.deepEqual(errors,[]));
  await p.goto("http://127.0.0.1:8000/");
  return p;
}
async function shot(p,n){
  if(process.env.SHOTS){
    await p.waitForTimeout(330);
    await p.screenshot({path:process.env.SHOTS+"/"+n+".png"});
  }
}
const timers=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('dough-ratio-assistant:timers:v1')));
const next=p=>p.click(".walk-nav .primary");
const active=p=>p.evaluate(()=>JSON.parse(localStorage.getItem("bake:guided:v1"))[0]);
const close=async p=>{
  await p.click(".leave");
  await p.waitForSelector("#timersheet",{state:"hidden"});
};
async function pizza(p){
  await p.click("#tabs button:last-child");
  await p.locator("#choices button").nth(1).click();
  await p.locator("#choices button").nth(2).click();
  await p.click("#view-recipe");
}
test("empty recipe and baking views link to the current dough, then get out of the way",async t=>{
  const p=await setup(t);
  await p.click("#rail button:nth-child(2)");
  await shot(p,"empty-recipes");
  await p.click("#dlist .empty button");
  assert.ok(await p.isVisible("#guided"));
  await close(p);
  await p.click("#timers");
  await shot(p,"empty-baking");
  await p.click(".empty-guide");
  await p.waitForSelector(".walk .weigh");
  assert.equal((await active(p)).index,0);
  await close(p);
  assert.equal(await p.locator(".empty-guide").count(),0);
  assert.equal(await p.locator("#dlist .empty button").count(),0);
  assert.ok(await p.isVisible("#running .add"));
});
test("dinner plan exports the first step, preserves target and offers an explicit early start",async t=>{
  const p=await setup(t);
  await p.setViewportSize({width:390,height:844});
  await pizza(p);
  await p.fill(".recipe-name","Private name");
  await p.click(".planner summary");
  await require("./meal-picker.js")(p,"2031-02-04T18:00");
  assert.match(await p.innerText(".planner time"),/12:25/);
  await p.click(".planner summary");
  await p.click("#guided");
  await shot(p,"weigh-plan");
  assert.match(await p.innerText(".timing-cue"),/Mix the dough/);
  const event=p.waitForEvent("download");
  await p.click(".timing-cue button");
  const file=await event;
  const text=require("node:fs").readFileSync(await file.path(),"utf8");
  assert.ok(text.includes("BEGIN:VALARM") && !text.includes("Private name"));
  const at=await p.evaluate(()=>new Date("2031-02-04T12:25").toISOString().replace(/[-:]/g,"").split(".")[0]+"Z");
  assert.ok(text.includes("DTSTART:"+at),text);
  assert.match(await p.innerText(".walk-nav .primary"),/Start now/);
  await next(p);
  assert.match(await p.innerText(".planner summary"),/First pizza ready/);
  assert.equal((await active(p)).index,1);
});
test("preview does not advance, undo restores proof and its original deadline",async t=>{
  const p=await setup(t);
  await p.setViewportSize({width:390,height:844});
  await pizza(p);
  await p.click("#guided");
  for(let i=0;i<4;i++)await next(p);
  await p.click("[data-live]");
  const timer=(await timers(p))[0];
  assert.match(await p.innerText(".timing-cue"),/250 °C/);
  assert.ok(await p.isVisible(".web-reminder"));
  await shot(p,"proof");
  await p.click(".look-ahead");
  await p.waitForFunction(()=>document.querySelector("#finish-choice video")?.currentTime>0);
  await shot(p,"peek");
  assert.equal((await active(p)).index,4);
  await p.keyboard.press("Escape");
  await next(p);
  assert.equal((await timers(p))[0].end,timer.end);
  await p.click(".end-phase");
  assert.equal((await active(p)).index,5);
  assert.deepEqual(await timers(p),[]);
  await p.click(".undo-phase button");
  assert.equal((await active(p)).index,4);
  assert.equal((await timers(p))[0].end,timer.end);
});
