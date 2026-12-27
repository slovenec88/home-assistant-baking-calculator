const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
const test=require("node:test");

async function setup(t){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(()=>browser.close());
  const context=await browser.newContext({locale:"en",timezoneId:"Europe/Ljubljana",hasTouch:true,viewport:{width:390,height:844},serviceWorkers:"block"});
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
test("meal calendar follows all seven app languages on the same English device",async t=>{
  const p=await setup(t);
  for(const [code,label,today] of [
    ["sl","Slovenščina","Danes"],["de","Deutsch","Heute"],["es","Español","Hoy"],["fr","Français","Aujourd’hui"],
    ["it","Italiano","Oggi"],["pt","Português","Hoje"],["en","English","Today"]
  ]){
    const small=["de","fr","en"].includes(code);
    await p.setViewportSize(small?{width:320,height:568}:code==="it"?{width:1200,height:840}:{width:390,height:844});
    await p.emulateMedia({colorScheme:small?"light":"dark",reducedMotion:small||code==="pt"?"reduce":"no-preference"});
    await p.tap("#sb");
    await p.tap("#language");
    await p.locator("#choice-list").getByRole("button",{name:label,exact:true}).tap();
    await p.tap("#rail button:first-child");
    await p.tap("#view-recipe");
    await p.tap(".planner summary");
    await p.tap(".meal-trigger");
    assert.equal(await p.innerText("#meal-picker header button"),today);
    assert.equal(await p.locator(".meal-clock>button").count(),code==="en"?1:0);
    assert.equal(await p.locator("input[type=datetime-local]").count(),0);
    assert.ok(await p.locator("#meal-picker").evaluate(el=>el.scrollWidth===el.clientWidth));
    if(code==="sl"){
      assert.equal(await p.innerText(".meal-apply"),"Uporabi");
      assert.match(await p.innerText(".meal-week span:first-child"),/pon/i);
    }
    await shot(p,"meal47-"+code);
    await p.goBack();
    await p.waitForSelector("#meal-picker",{state:"hidden"});
    assert.equal(await p.getAttribute(".meal-trigger","data-value"),"");
    await p.tap(".leave");
    await p.waitForSelector("#timersheet",{state:"hidden"});
  }
});
test("reject skipped spring hour and keep exact minutes after cancel",async t=>{
  const p=await setup(t);
  await p.goto("http://127.0.0.1:8000/?lang=sl");
  await p.click("#view-recipe");
  await p.click(".planner summary");
  await require("./meal-picker.js")(p,"2030-03-31T02:25");
  assert.ok(await p.isVisible("#meal-picker [role=alert]"));
  await p.fill(".meal-clock input:first-of-type","3");
  await p.click(".meal-apply");
  assert.equal(await p.getAttribute(".meal-trigger","data-value"),"2030-03-31T03:25");
  await p.click(".meal-trigger");
  await p.click(".meal-unit:last-child button:last-child");
  await p.keyboard.press("Escape");
  assert.equal(await p.getAttribute(".meal-trigger","data-value"),"2030-03-31T03:25");
});
test("swiping the calendar down leaves the underlying schedule open",async t=>{
  const p=await setup(t);
  await p.click("#view-recipe");
  await p.click(".planner summary");
  await p.click(".meal-trigger");
  await p.waitForTimeout(300);
  const {x,y}=await p.locator("#meal-picker header").boundingBox();
  await p.mouse.move(x+18,y+12);
  await p.mouse.down();
  await p.mouse.move(x+18,y+108,{steps:10});
  await p.mouse.up();
  await p.waitForSelector("#meal-picker",{state:"hidden"});
  assert.ok(await p.isVisible(".meal-trigger"));
  assert.equal(await p.getAttribute(".meal-trigger","data-value"),"");
});
test("clock steps cross hours, midnight and the year in both clock formats",async t=>{
  const p=await setup(t);
  for(const lang of ["sl","en"]){
    await p.goto("http://127.0.0.1:8000/?lang="+lang);
    await p.click("#view-recipe");
    await p.click(".planner summary");
    await require("./meal-picker.js")(p,"2031-12-31T23:58");
    await p.click(".meal-trigger");
    await p.click(".meal-unit:nth-of-type(2) button:last-child");
    await p.click(".meal-apply");
    assert.equal(await p.getAttribute(".meal-trigger","data-value"),"2032-01-01T00:03");
    await p.click(".meal-trigger");
    await p.click(".meal-unit:nth-of-type(2) button:first-child");
    await p.click(".meal-apply");
    assert.equal(await p.getAttribute(".meal-trigger","data-value"),"2031-12-31T23:58");
    await p.click(".leave");
    await p.waitForSelector("#timersheet",{state:"hidden"});
  }
});
test("the selected date follows month navigation and clamps to leap day",async t=>{
  const p=await setup(t);
  await p.click("#view-recipe");
  await p.click(".planner summary");
  await require("./meal-picker.js")(p,"2032-01-31T12:15");
  await p.click(".meal-trigger");
  await p.click(".meal-month button:last-child");
  assert.equal(await p.getAttribute(".meal-days [tabindex='0']","data-date"),"2032-02-29");
  await p.click(".meal-apply");
  assert.equal(await p.getAttribute(".meal-trigger","data-value"),"2032-02-29T12:15");
});
test("Today rolls over while open and a click below the desktop dialog cancels",async t=>{
  const p=await setup(t);
  await p.setViewportSize({width:1200,height:840});
  await p.clock.install({time:new Date("2031-02-02T22:59:30Z")});
  await p.click("#view-recipe");
  await p.click(".planner summary");
  await p.click(".meal-trigger");
  await p.click("#meal-picker header button");
  await p.clock.fastForward(60000);
  assert.equal(await p.getAttribute(".meal-days [aria-current=date]","data-date"),"2031-02-03");
  await p.click("#meal-picker header button");
  assert.equal(await p.getAttribute(".meal-days [aria-pressed=true]","data-date"),"2031-02-03");
  await p.mouse.click(600,830);
  await p.waitForSelector("#meal-picker",{state:"hidden"});
  assert.equal(await p.getAttribute(".meal-trigger","data-value"),"");
});
test("keyboard focus follows the selected date on a short landscape screen",async t=>{
  const p=await setup(t);
  await p.click("#view-recipe");
  await p.click(".planner summary");
  await p.click(".meal-trigger");
  await p.setViewportSize({width:740,height:310});
  await p.locator("#meal-picker").evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  await p.focus(".meal-days [tabindex='0']");
  for(let i=0;i<6;i++){
    await p.keyboard.press("ArrowDown");
    assert.ok(await p.evaluate(()=>{
      const day=document.activeElement,box=day.getBoundingClientRect();
      return day.getAttribute("aria-pressed")==="true" && box.top>=0 && box.bottom<=innerHeight;
    }));
  }
});
