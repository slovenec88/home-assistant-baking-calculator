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
test("future bakes survive Back and reload, then become active on starting",async t=>{
  const p=await setup(t);
  await p.click("#view-recipe");
  await p.click(".planner summary");
  await require("./meal-picker.js")(p,"2031-02-04T18:00");
  await p.click("#guided");
  await p.waitForSelector(".walk .weigh");
  await p.goBack();
  await p.waitForSelector("#timersheet",{state:"hidden"});
  await p.waitForSelector(".planned");
  assert.equal((await active(p)).startedAt,null);
  await shot(p,"future");
  await p.evaluate(()=>{
    const key="bake:guided:v1",data=JSON.parse(localStorage.getItem(key));
    data[0].startedAt=Date.now();
    localStorage.setItem(key,JSON.stringify(data));
  });
  await p.reload();
  await p.click("#timers");
  await p.waitForSelector(".planned");
  await p.click(".batch-resume");
  await next(p);
  await p.click(".look-ahead");
  await p.waitForSelector("#finish-choice[open]");
  await p.goBack();
  await p.waitForSelector("#finish-choice",{state:"hidden"});
  assert.ok(await p.isVisible("#timersheet"));
  await close(p);
  assert.ok((await active(p)).startedAt);
  assert.equal(await p.locator(".planned").count(),0);
  assert.match(await p.innerText(".batch-resume"),/Autolyse/);
});
test("pizza weight stays local to the calculator across reloads",async t=>{
  const p=await setup(t);
  await p.click("#tabs button:last-child");
  const grams=()=>p.evaluate(()=>Dough.snapshot().pizza.ballWeight);
  const old=await grams();
  await p.click(".batch-weight");
  await shot(p,"weight");
  await p.click("#ball-editor .portion-presets button:first-child");
  await p.goBack();
  await p.waitForSelector("#ball-editor",{state:"hidden"});
  assert.equal(await grams(),old);
  await p.click(".batch-weight");
  const other=await p.context().newPage();
  await other.goto(p.url());
  await other.evaluate(()=>{
    const k="dough-ratio-assistant:settings:v1";
    localStorage.setItem(k,JSON.stringify({...JSON.parse(localStorage.getItem(k)),theme:"dark"}));
  });
  const changed=old===250?280:250;
  await p.fill("#batch-weight",String(changed));
  await p.click("#ball-editor footer button:last-child");
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("dough-ratio-assistant:settings:v1")).theme),"dark");
  assert.equal(await grams(),changed);
  await p.reload();
  assert.equal(await grams(),changed);
  await shot(p,"pizza");
  await p.click("#sb");
  assert.equal(await p.inputValue("#ball-weight"),String(old));
});
test("oven capacity changes last pizza estimate while first stays fixed",async t=>{
  const p=await setup(t);
  await p.click("#tabs button:last-child");
  await p.setViewportSize({width:390,height:844});
  await p.evaluate(()=>Dough.set("balls",2));
  await p.click("#view-recipe");
  await p.click(".planner summary");
  await require("./meal-picker.js")(p,"2031-02-04T18:00");
  await p.click(".pizza-window label");
  const result=()=>p.innerText(".pizza-window output");
  assert.match(await result(),/6:00.*6:10/s);
  await p.locator(".pizza-window").evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
  await shot(p,"oven");
  await p.click(".oven-count button:last-child");
  assert.match(await result(),/6:00.*6:00/s);
  await p.click("#guided");
  assert.equal((await active(p)).oven.capacity,2);
});
test("tiny yeast doses have an explicit metric equivalent",async t=>{
  const p=await setup(t);
  await p.click("#sb");
  await p.getByText("oz",{exact:true}).first().click();
  await p.click("#rail button:first-child");
  await p.click("#tabs button:last-child");
  await p.evaluate(()=>{Dough.set("balls",1);Dough.set("yeastPct",0.09)});
  await shot(p,"tiny");
  await p.click("#view-recipe");
  await p.locator(".fine-weight").evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
  await shot(p,"dose");
  assert.match(await p.innerText(".fine-weight"),/0\.\d+ g · Use a precision scale/);
});
test("method and mixing directions keep sub-tenth gram yeast precision",async t=>{
  const p=await setup(t);
  await p.click("#tabs button:last-child");
  await p.evaluate(()=>{Dough.set("balls",1);Dough.set("yeastPct",0.01)});
  await p.click("#view-recipe");
  assert.match(await p.innerText(".guide"),/0\.018 g/);
  await p.click("#guided");
  await next(p);
  assert.match(await p.innerText(".walk"),/0\.018 g/);
});
test("Escape returns from the timer editor and a reload clears overlay history",async t=>{
  const p=await setup(t);
  await p.click("#view-recipe");
  await p.click("#guided");
  await next(p);
  await p.click(".edit-time");
  await p.waitForSelector(".guide-back");
  await p.keyboard.press("Escape");
  await p.waitForSelector(".walk-nav");
  await p.reload();
  await p.waitForFunction(()=>!history.state?.bakeOverlay);
  assert.equal(await p.locator("dialog[open]").count(),0);
});
test("a missed plan keeps its target and offers no expired calendar action",async t=>{
  const p=await setup(t);
  await p.click("#view-recipe");
  await p.click(".planner summary");
  await require("./meal-picker.js")(p,"2020-02-04T18:00");
  await p.click("#guided");
  await close(p);
  assert.match(await p.innerText(".planned"),/Start time has passed.*Earliest from now/);
  assert.equal(await p.isVisible(".batch-add"),false);
  assert.ok((await active(p)).target);
});
test("starting the next oven timer preserves the first pizza time",async t=>{
  const p=await setup(t);
  await pizza(p);
  await p.click(".planner summary");
  await p.click(".pizza-window label");
  await p.click("#guided");
  await close(p);
  await p.evaluate(()=>{
    const key="bake:guided:v1",data=JSON.parse(localStorage.getItem(key)),w=data[0];
    w.index=w.model.timeline.length;
    w.entered=Date.now()-660000;
    w.firstPizzaAt=Date.now()-60000;
    localStorage.setItem(key,JSON.stringify(data));
  });
  await p.reload();
  await p.click("#timers");
  await p.click(".batch-resume");
  const first=(await active(p)).firstPizzaAt;
  await p.click("[data-live='step:Bake']");
  assert.equal((await active(p)).firstPizzaAt,first);
  assert.equal((await timers(p)).length,1);
  await p.click(".planner summary");
  const time=await p.evaluate(at=>new Date(at).toLocaleString("en",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}),first);
  assert.ok((await p.innerText(".pizza-window output")).includes(time));
});
