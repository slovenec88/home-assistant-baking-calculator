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
    const controls=["#language","#running .add","#dlist li","#out .hero"].map(s=>document.querySelector(s));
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
  assert.equal(await page.locator("#settings #room-temp").count(),0);
  await page.click(".toss");
  await page.evaluate(async()=>{
    const motions=document.querySelector(".toss svg").getAnimations({subtree:true});
    if(motions.length!==3)throw Error("Missing loaf animation");
    await Promise.all(motions.map(a=>a.finished));
  });
  assert(await page.locator("#preferences").evaluate(el=>el.scrollWidth===el.clientWidth));
  assert.deepEqual(errors,[]);
});

test("pickers dismiss without changes and temperatures follow each bake independently",async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(()=>browser.close());
  const page=await browser.newPage({locale:"fr",viewport:{width:360,height:740},hasTouch:true,serviceWorkers:"block"});
  page.setDefaultTimeout(4000);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:8000/");
  await page.tap("#sb");
  await page.tap(".themes button:last-child");
  const pick=async text=>page.locator("#choice-list").getByRole("button",{name:text,exact:true}).tap();
  await page.tap("#language");
  await page.waitForTimeout(300);
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+"/language.png"});
  await page.keyboard.press("Escape");
  assert.equal(await page.textContent("#language"),"Français");
  await page.tap("#language");
  await pick("Slovenščina");
  await page.tap(".themes button:nth-child(2)");
  await page.tap("#rail button:first-child");
  await page.tap("#view-recipe");
  const times=()=>page.locator(".guide .step-title small").allTextContents();
  assert.equal(await page.textContent("#room-temp b"),"22 °C");
  const base=await times();
  await page.locator(".weigh").first().tap();
  const room=page.locator("#room-temp");
  const touch=await page.context().newCDPSession(page);
  const send=(type,...touchPoints)=>touch.send("Input.dispatchTouchEvent",{type,touchPoints});
  async function slide(degrees,end="touchEnd"){
    const box=await room.boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height/2;
    await send("touchStart",{x,y});
    for(let i=1;i<=4;i++)await send("touchMove",{x:x+degrees*4*i,y});
    await send(end);
  }
  await slide(4,"touchCancel");
  assert.equal(await room.getAttribute("aria-valuenow"),"22");
  assert.deepEqual(await times(),base);
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+"/temperature.png"});
  await slide(4);
  assert.equal(await room.getAttribute("aria-valuetext"),"26 °C");
  assert.equal(await page.locator("#choice-sheet").isVisible(),false);
  const warm=await times();
  assert.notDeepEqual(warm,base);
  assert.equal(warm[0],base[0]);
  assert.equal(warm.at(-1),base.at(-1));
  assert.equal(await page.locator(".weigh").first().getAttribute("aria-pressed"),"true");
  await slide(-4);
  assert.deepEqual(await times(),base);
  await slide(-3);
  assert.equal(await room.getAttribute("aria-valuenow"),"19");
  await page.tap("#guided");
  await page.waitForSelector(".walk:not(.recipe-view) #room-temp");
  await slide(6);
  assert.equal(await room.getAttribute("aria-valuenow"),"25");
  await page.reload();
  await page.tap("#view-recipe");
  assert.equal(await page.textContent("#room-temp b"),"19 °C");
  await page.tap("#guided");
  const temps=await page.evaluate(()=>JSON.parse(localStorage.getItem("bake:guided:v1")).map(w=>w.model.room));
  assert.deepEqual(temps,[19,25]);
  assert.deepEqual(errors,[]);
});

test("Fahrenheit ruler steps, limits and vertical recipe scrolling",async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(()=>browser.close());
  const page=await browser.newPage({locale:"en",viewport:{width:320,height:640},colorScheme:"dark",isMobile:true,hasTouch:true,serviceWorkers:"block"});
  page.setDefaultTimeout(4000);
  await page.goto("http://127.0.0.1:8000/");
  await page.tap("#sb");
  await page.tap(".units button:text-is('°F')");
  await page.tap("#rail button:first-child");
  await page.tap("#view-recipe");
  const room=page.locator("#room-temp");
  await room.press("Home");
  assert.equal(await room.getAttribute("aria-valuetext"),"59 °F");
  await room.press("End");
  await room.press("ArrowRight");
  assert.equal(await room.getAttribute("aria-valuetext"),"86 °F");
  await room.press("ArrowLeft");
  assert.equal(await room.getAttribute("aria-valuetext"),"85 °F");
  await page.waitForTimeout(360);
  const cdp=await page.context().newCDPSession(page);
  async function scroll(el){
    const box=await el.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    const touch=(type,...touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
    await touch("touchStart",{x,y});
    for(let i=1;i<=6;i++)await touch("touchMove",{x,y:y-i*14});
    await touch("touchEnd");
  }
  await scroll(room);
  assert(await page.locator("#timersheet").evaluate(s=>s.scrollTop>0));
  assert.equal(await room.getAttribute("aria-valuetext"),"85 °F");
  await scroll(page.locator("#guided"));
  assert(await page.locator("#guided").isVisible());
});
