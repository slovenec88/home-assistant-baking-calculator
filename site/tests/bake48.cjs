const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
const test=require("node:test");

async function setup(t){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(()=>browser.close());
  const context=await browser.newContext({locale:"en",hasTouch:true,viewport:{width:320,height:680},serviceWorkers:"block"});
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
test("future meal compares an immediate start with the plan and keeps the original target",async t=>{
  const p=await setup(t);
  await p.clock.setFixedTime(new Date(2031,1,4,2,14));
  await p.setViewportSize({width:375,height:812});
  await p.goto("http://127.0.0.1:8000/?lang=sl");
  await p.click("#tabs button:last-child");
  await p.evaluate(()=>Dough.set("balls",4));
  await pizza(p);
  await p.click(".planner summary");
  await p.click(".meal-slots button:nth-child(2)");
  await p.click("#guided");
  await p.waitForSelector(".early-finish");
  const cue=await p.innerText(".timing-cue");
  assert.match(cue,/12:25/);
  assert.match(cue,/18:00/);
  assert.match(cue,/07:49/);
  assert.match(cue,/10\s+h\s+11\s+min\s+prej/);
  assert.equal(await p.innerText("#timers span"),"");
  await shot(p,"before-start");
  const target=(await active(p)).target;
  await next(p);
  assert.equal((await active(p)).target,target);
  assert.match(await p.innerText(".planner summary"),/07:49.*prej.*18:00/s);
  await next(p);
  await close(p);
  await p.reload();
  assert.equal(await p.innerText("#timers span"),"3/6");
  assert.match(await p.getAttribute("#timers","aria-label"),/Korak 3 od 6/);
  await shot(p,"progress-reload");
  await p.click("#timers");
  await p.click(".batch-resume");
  await p.click("[data-live='step:Rest']");
  assert.match(await p.innerText("#timers span"),/:/);
});
test("progress distinguishes simultaneous guides without a timer",async t=>{
  const p=await setup(t);
  for(let i=1;i<=2;i++){
    await p.click("#rail button:first-child");
    await p.click("#view-recipe");
    await p.click("#guided");
    assert.equal(await p.isVisible(".early-finish"),false);
    await close(p);
  }
  assert.equal(await p.innerText("#timers span"),"×2");
  assert.match(await p.getAttribute("#timers","aria-label"),/Bakes in progress/);
});
test("a swipe across View recipe leaves the calculator open, a tap on its label opens the guide",async t=>{
  const p=await setup(t);
  const cdp=await p.context().newCDPSession(p);
  const box=await p.locator("#view-recipe span").boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  for(const [type,dy] of [["touchStart",0],["touchMove",-32],["touchEnd",0]]){
    await cdp.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y:y+dy}]});
  }
  assert.equal(await p.isVisible("#timersheet"),false);
  await p.locator("#view-recipe span").tap();
  await p.waitForSelector("#guided");
});
test("an overnight finish shows its date and resuming after the planned start clears the warning",async t=>{
  const p=await setup(t);
  await p.clock.setFixedTime(new Date(2031,1,4,22,0));
  await p.goto("http://127.0.0.1:8000/?lang=sl");
  await pizza(p);
  await p.click(".planner summary");
  await p.click(".meal-slots button:nth-child(2)");
  await p.click("#guided");
  await p.waitForSelector(".early-finish");
  assert.match(await p.innerText(".early-finish"),/03:35.*5\. feb/);
  await p.clock.setFixedTime(new Date(2031,1,5,12,26));
  await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  assert.equal(await p.isVisible(".timing-cue"),false);
  assert.match(await p.innerText(".walk-nav .primary"),/Naprej/);
});
