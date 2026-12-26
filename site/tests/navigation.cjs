const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const test = require("node:test");

test("fast tab changes reuse controls, keep scroll and leave only the last page interactive", async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(()=>browser.close());
  const page=await browser.newPage({locale:"sl",viewport:{width:360,height:720},hasTouch:true,serviceWorkers:"block"});
  page.setDefaultTimeout(3500);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:8000/");
  for(const part of [".loaf",".leaf",".hand","#sb path"]){
    const moving=await page.locator("#rail "+part).evaluate(async node=>{
      const tab=node.closest("button");
      tab.click();
      const animation=node.getAnimations()[0];
      tab.click();
      if(!animation || node.getAnimations()[0]!==animation)return false;
      const start=getComputedStyle(node).transform;
      animation.currentTime=animation.effect.getTiming().duration*.35;
      const changed=getComputedStyle(node).transform!==start;
      await animation.finished;
      return changed && !node.getAnimations().length;
    });
    assert(moving,part);
  }
  await page.evaluate(()=>{
    for(let i=0;i<12;i++)Dough.recipes.save("Kruh "+i);
    document.querySelector("#timers").click();
    document.querySelector("#sb").click();
    document.querySelector("#preferences").scrollTop=160;
  });
  const result=await page.evaluate(async()=>{
    const tabs=[...document.querySelectorAll("#rail button")];
    const controls=["#room-temp","#running .add","#dlist li","#out .hero"].map(s=>document.querySelector(s));
    for(let n=0;n<32;n++){
      await new Promise(requestAnimationFrame);
      tabs[n%4].click();
      if(document.querySelectorAll(".page:not([inert])").length!==1)throw Error("Multiple active pages");
    }
    tabs[3].click();
    for(let i=0;i<80;i++)Dough.set("flour",500+10*i);
    return controls.map(node=>node.isConnected);
  });
  assert.deepEqual(result,[true,true,true,true]);
  await page.waitForTimeout(300);
  assert.equal(await page.locator("#preferences").evaluate(n=>n.scrollTop),160);
  assert.equal(await page.locator(".page:visible").count(),1);
  assert.equal(await page.getAttribute("#rail [aria-current]","aria-controls"),"preferences");
  await page.tap("#rail button:nth-child(2)");
  assert.equal(await page.locator("#dlist .current").count(),0);
  await page.tap("#rail button:first-child");
  await page.tap("#tabs button:last-child");
  await page.tap("#tabs button:first-child");
  assert.equal(await page.textContent('[data-key="flour"] .val'),"1290");
  await page.evaluate(()=>{
    const key="dough-ratio-assistant:timers:v1";
    localStorage.setItem(key,JSON.stringify(["Rest","Bake"].map(step=>({
      id:"step:"+step,step,kind:"step",total:600000,end:Date.now()+600000
    }))));
    dispatchEvent(new StorageEvent("storage",{key}));
  });
  await page.tap("#timers");
  const cards=page.locator("#running .active");
  const first=await cards.first().elementHandle();
  await cards.first().locator(".details").tap();
  await cards.last().locator(".details").tap();
  await page.waitForTimeout(230);
  assert(await first.evaluate(el=>el.isConnected && el.querySelector(".timer-tools").inert));
  assert.equal(await cards.last().locator(".details").getAttribute("aria-expanded"),"true");
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+"/timers.png"});
  assert.deepEqual(errors,[]);
});

test("settings keep focus and animate the selected theme, units and loaf",async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(()=>browser.close());
  const page=await browser.newPage({locale:"sl",viewport:{width:320,height:680},serviceWorkers:"block"});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:8000/");
  await page.click("#sb");
  const theme=page.locator(".themes button").last();
  await theme.press("Enter");
  assert(await theme.evaluate(el=>document.activeElement===el && el.querySelector(".bun").getAnimations().length===1));
  assert.equal(await page.getAttribute("html","data-theme"),"dark");
  for(const row of await page.locator(".units").all()){
    await row.locator("button").last().click();
    assert.equal(await row.locator("button").last().getAttribute("aria-pressed"),"true");
  }
  assert.equal(await page.inputValue("#loaf-flour"),"14,11");
  assert.match(await page.locator("#room-temp").textContent(),/°F/);
  await page.click(".toss");
  await page.evaluate(async()=>{
    const motions=document.querySelector(".toss svg").getAnimations({subtree:true});
    if(motions.length!==3)throw Error("Missing loaf animation");
    await Promise.all(motions.map(a=>a.finished));
  });
  assert(await page.locator("#preferences").evaluate(el=>el.scrollWidth===el.clientWidth));
  assert.deepEqual(errors,[]);
});
