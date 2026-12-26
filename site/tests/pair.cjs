const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
const test=require("node:test");
const base="http://127.0.0.1:8000/";
async function setup(t,serviceWorkers="block"){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(()=>browser.close());
  const context=await browser.newContext({locale:"sl",viewport:{width:360,height:740},serviceWorkers});
  const page=await context.newPage();
  page.setDefaultTimeout(4000);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  t.after(()=>assert.deepEqual(errors,[]));
  if(serviceWorkers==="allow"){
    await page.goto(base+"privacy/");
    await page.evaluate(async()=>{await caches.open("other");await caches.open("bake-v1")});
  }
  await page.goto(base);
  return page;
}

test("same-name copies keep their own temperature and selection",async t=>{
  const p=await setup(t);
  await p.evaluate(()=>{
    const r=Dough.recipes,a=r.save("Kruh");
    r.setRoom(a.id,19);
    r.setRoom(r.save("Kruh").id,26);
    r.load(a.id);
  });
  assert.equal(await p.locator("#dlist li.current").count(),1);
  await p.click("#view-recipe");
  assert.equal(await p.textContent("#room-temp"),"19 °C");
  await p.click(".leave");
  await p.waitForSelector("#timersheet",{state:"hidden"});
  await p.click("#timers");
  await p.click("#running .add");
  await p.click('.recent button:text("26 °C")');
  assert.match(await p.innerText(".edit"),/26 °C/);
  await p.click('.recent button:text("19 °C")');
  assert.match(await p.innerText(".edit"),/19 °C/);
});

test("timer uses the chosen recipe, preserving manual duration on a switch",async t=>{
  const p=await setup(t);
  const id=await p.evaluate(()=>{
    const r=Dough.recipes,a=r.save("Hladno");
    r.setRoom(a.id,19);
    r.setRoom(r.save("Toplo").id,26);
    return a.id;
  });
  await p.click("#timers");
  await p.click("#running .add");
  const duration=async()=>Number(await p.getAttribute(".edit .scale","aria-valuenow"));
  assert.equal(await duration(),180);
  await p.click('.recent button:text("Hladno")');
  assert.equal(await duration(),295);
  await p.click('.recent button:text("Toplo")');
  await p.locator(".edit .picks button").first().click();
  const manual=await duration();
  await p.click('.recent button:text("Hladno")');
  assert.equal(await duration(),manual);
  assert.match(await p.innerText(".edit"),/19 °C/);
  await p.click(".edit .primary");
  const timer=await p.evaluate(()=>JSON.parse(localStorage.getItem("dough-ratio-assistant:timers:v1"))[0]);
  assert.equal(JSON.parse(timer.recipe).recipeId,id);
  assert.equal(timer.total,manual*60000);
});

test("a second tab changing the bake cannot detach the temperature picker",async t=>{
  const p=await setup(t);
  await p.click("#view-recipe");
  await p.click("#guided");
  const other=await p.context().newPage();
  await other.goto(base);
  await other.click("#timers");
  await other.click(".batch-resume");
  await other.click("#room-temp");
  await other.click('#choice-list button:text-is("25 °C")');
  await p.waitForFunction(()=>document.querySelector("#room-temp").textContent==="25 °C",null,{timeout:1500});
  await p.click("#room-temp");
  await p.click('#choice-list button:text-is("18 °C")');
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("bake:guided:v1"))[0].model.room),18);
});

test("offline reload uses the installed shell across online and offline navigation",async t=>{
  const p=await setup(t,"allow");
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  assert.deepEqual(await p.evaluate(async()=>[await caches.has("other"),await caches.has("bake-v1")]),[true,false]);
  await p.evaluate(async()=>{
    const version=(await caches.keys()).find(k=>/^bake-v\d+$/.test(k));
    const cache=await caches.open(version);
    const html=await (await cache.match("/")).text();
    await cache.put("/",new Response(html.replace("<body>",'<body data-installed="true">'),
      {headers:{"Content-Type":"text/html; charset=utf-8"}}));
  });
  await p.reload();
  assert.equal(await p.getAttribute("body","data-installed"),"true");
  await p.context().setOffline(true);
  await p.goto(base+"?lang=fr");
  assert.equal(await p.getAttribute("body","data-installed"),"true");
  assert.equal(await p.evaluate(()=>BK.lang),"fr");
  assert.equal(await p.evaluate(()=>typeof Dough.model),"function");
});
