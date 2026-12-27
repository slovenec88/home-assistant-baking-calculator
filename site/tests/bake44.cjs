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
async function start(p,name,fold=false){
  await p.click("#rail button:first-child");
  await p.click("#view-recipe");
  await p.fill(".recipe-name",name);
  await p.click("#guided");
  await p.click(".walk-nav .primary");
  if(fold){
    // Use a parallel reminder. The guide now resolves a running phase before advancing.
    await p.click(".walk-nav .primary");
    await p.click(".walk-nav .primary");
    await p.click('[data-live="fold:Rest"]');
  }else await p.click("[data-live]");
}
test("a finish decision belongs only to its own batch",async t=>{
  const p=await setup(t);
  await start(p,"First",true);
  await p.click(".leave");
  await p.waitForSelector("#timersheet",{state:"hidden"});
  await start(p,"Second",true);
  assert.equal((await timers(p)).length,2);
  for(let i=0;i<3;i++)await p.click(".walk-nav .primary");
  await shot(p,"finish44");
  await p.keyboard.press("Escape");
  assert.equal((await timers(p)).length,2);
  await p.click(".walk-nav .primary");
  await p.click("#finish-choice .primary");
  await p.waitForSelector("#journal[open]");
  assert.deepEqual((await timers(p)).map(t=>t.batch),["First"]);
  await p.click("#journal header button");
  await p.click(".batch-resume");
  for(let i=0;i<3;i++)await p.click(".walk-nav .primary");
  await p.click("#finish-choice .primary + button");
  await p.waitForSelector("#journal[open]");
  assert.deepEqual((await timers(p)).map(t=>t.batch),["First"]);
});

test("missed targets stay visible and a custom cold proof changes the finish estimate",async t=>{
  const p=await setup(t);
  await p.click("#tabs button:last-child");
  await p.locator("#choices button").nth(1).click();
  await p.locator("#choices button").last().click();
  await p.click("#view-recipe");
  await p.click(".planner summary");
  const early=await p.evaluate(()=>new Date(Date.now()+3600000-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16));
  await require("./meal-picker.js")(p,early);
  await p.locator(".planner").evaluate(e=>e.scrollIntoView());
  await shot(p,"late44");
  await p.click("#guided");
  assert.ok(await p.isVisible(".planner.late summary"));
  await p.click(".walk-nav .primary");
  await p.click(".walk-nav .primary");
  const before=await p.innerText(".planner summary");
  await p.click(".edit-time");
  await p.click(".edit .picks button:first-child");
  await p.click(".edit .primary");
  assert.equal((await timers(p))[0].total,8*3600000);
  assert.notEqual(await p.innerText(".planner summary"),before);
  await shot(p,"active44");
  await p.click(".planner summary");
  await p.click(".planner .line button:first-child");
  assert.equal(await p.locator(".planner.late").count(),0);
});

test("a draft can be shared or copied while preserving the original",async t=>{
  const p=await setup(t);
  await p.evaluate(()=>Dough.recipes.save("Original",undefined,21));
  await p.click("#view-recipe");
  await p.press("#room-temp","ArrowRight");
  await shot(p,"copy44");
  await p.click('.recipe-tools button:text("Share draft")');
  assert.match(await p.innerText("#recipe-dialog"),/22 °C/);
  await p.locator("#recipe-dialog footer button").last().click();
  await p.click(".save-copy");
  assert.deepEqual(await p.evaluate(()=>Dough.recipes.list().map(r=>[r.name,r.room])),[["Original · 2",22],["Original",21]]);
});

test("silencing keeps the recipe visible and gives the pill to the other timer",async t=>{
  const p=await setup(t);
  await p.setViewportSize({width:390,height:830});
  for(const name of ["First","Second"]){
    await start(p,name);
    await p.click(".leave");
    await p.waitForSelector("#timersheet",{state:"hidden"});
  }
  await p.evaluate(()=>{
    const key="dough-ratio-assistant:timers:v1";
    const list=JSON.parse(localStorage.getItem(key));
    list[0].end=Date.now()-4000;
    localStorage.setItem(key,JSON.stringify(list));
    dispatchEvent(new StorageEvent("storage",{key}));
  });
  assert.match(await p.innerText(".alarm-amounts"),/20 g/);
  await shot(p,"ring44");
  await p.click(".silence");
  await shot(p,"silent44");
  assert.match(await p.innerText(".bake-card:first-child"),/First/);
  assert.match(await p.innerText("#timers"),/\d+:\d+/);
  await p.click(".continue-step");
  assert.match(await p.innerText(".walk-body h2"),/starter/);
});

test("returning to an earlier step elsewhere invalidates the finish prompt",async t=>{
  const p=await setup(t);
  await start(p,"Sunday",true);
  for(let i=0;i<3;i++)await p.click(".walk-nav .primary");
  await p.waitForSelector("#finish-choice[open]");
  const other=await p.context().newPage();
  await other.goto("http://127.0.0.1:8000/");
  await other.click("#timers");
  await other.click(".batch-resume");
  await other.click(".walk-nav .line button:first-child");
  await p.waitForSelector("#finish-choice",{state:"hidden"});
  assert.equal((await timers(p)).length,1);
  assert.match(await p.innerText(".walk-body h2"),/Proof/);
});

test("keyboard Done keeps the original and a second tab cannot silently replace the preview",async t=>{
  const p=await setup(t);
  await p.evaluate(()=>Dough.recipes.save("Original",undefined,21));
  await p.click("#view-recipe");
  await p.fill(".recipe-name","New name");
  await p.press(".recipe-name","Enter");
  assert.equal(await p.evaluate(()=>Dough.recipes.list()[0].name),"Original");
  const other=await p.context().newPage();
  await other.goto("http://127.0.0.1:8000/");
  await other.evaluate(()=>{
    const r=Dough.recipes.list()[0];
    Dough.recipes.update(r.id,"Winter",r.snap,25);
  });
  await p.waitForSelector('.saved-date:text("Winter")');
  assert.match(await p.innerText(".saved-date"),/25 °C/);
  assert.equal(await p.inputValue(".recipe-name"),"New name");
  await p.click(".save-copy");
  assert.deepEqual(await p.evaluate(()=>Dough.recipes.list().map(r=>r.name)),["New name","Winter"]);
});

test("short proof leaves 30 minutes for preheat",async t=>{
  const p=await setup(t);
  await p.click("#view-recipe");
  await p.click("#guided");
  for(let i=0;i<4;i++)await p.click(".walk-nav .primary");
  await p.click(".edit-time");
  await p.locator(".digits input").first().fill("0");
  await p.locator(".digits input").last().fill("5");
  await p.click(".edit .primary");
  assert.equal((await timers(p))[0].total,300000);
  await p.click(".planner summary");
  const times=await p.locator(".planner time").allTextContents();
  assert.equal(times[0],times[1]);
});
