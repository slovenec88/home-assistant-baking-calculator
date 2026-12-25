// Run with Playwright against the unpacked APK assets.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const test = require("node:test");
const path = require("node:path");

test("permission setup preserves the timer and waits for explicit confirmation", async t => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(() => browser.close());
  const page = await browser.newPage({locale:"sl",viewport:{width:375,height:760},hasTouch:true});
  page.setDefaultTimeout(3000);
  const errors=[];
  page.on("pageerror",err=>errors.push(err.message));
  await page.route("https://appassets.androidplatform.net/**",route=>{
    const file=new URL(route.request().url()).pathname;
    return route.fulfill({path:path.join(process.env.ASSETS,file)});
  });
  await page.addInitScript(()=>{
    window.access={notifications:false,channel:false,prompt:true,exact:false,volume:0,max:10,quiet:false,live:false,test:0};
    window.requests=[];
    window.starts=[];
    window.BakeAndroid={
      theme:()=>true,ringDuration:()=>120,list:()=>"[]",
      alarmAccess:()=>JSON.stringify(access),
      requestAccess:key=>requests.push(key),
      schedule:(...args)=>{starts.push(args);return true},
      testAlarm:()=>{access.test=Date.now()+30000;return true},
      stop:()=>{access.test=0}
    };
  });
  const click=s=>page.click(s);
  const next=()=>click("#alarm-access .next");
  const refresh=data=>page.evaluate(data=>{
    Object.assign(access,data);
    dispatchEvent(new Event("bake-permissions"));
  },data);
  const shot=async n=>{
    await page.waitForTimeout(360);
    if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,n+".png")});
    assert(await page.locator("#alarm-access").evaluate(d=>d.scrollWidth<=d.clientWidth));
  };
  await page.goto("https://appassets.androidplatform.net/index.html");
  await click("#rail button:nth-child(3)");
  await click("#running .add");
  await click(".edit .primary");
  await shot("01");
  await next();
  await refresh({prompt:false});
  assert.equal(await page.textContent("#alarm-access .next"),"Odpri nastavitve");
  await click("#alarm-access .later");
  assert.deepEqual(await page.evaluate(()=>starts),[]);
  await click(".edit .primary");
  await next();
  await refresh({notifications:true,channel:true});
  await shot("02");
  await next();
  await refresh({exact:true});
  await shot("03");
  await next();
  await refresh({volume:6});
  await shot("04");
  assert.deepEqual(await page.evaluate(()=>requests),["notifications","notifications","exact","volume"]);
  assert.deepEqual(await page.evaluate(()=>starts),[]);
  await next();
  assert.equal(await page.evaluate(()=>starts.length),1);
  await page.waitForTimeout(450);
  await click("#sb");
  await click("#settings .bake-action:not(#show-privacy)");
  await shot("05");
  await next();
  assert(await page.evaluate(()=>access.test>Date.now()));
  await next();
  assert.equal(await page.evaluate(()=>access.test),0);
  await page.setViewportSize({width:320,height:560});
  await refresh({quiet:true});
  await shot("06");
  await page.evaluate(()=>document.documentElement.dataset.theme="light");
  await refresh({quiet:false,notifications:false,channel:false,prompt:true});
  await shot("07");
  await refresh({notifications:true,channel:false,prompt:false});
  assert.equal(await page.textContent("#alarm-access-title"),"Vklopi opozorila za alarme");
  await refresh({channel:true,live:false});
  assert.equal(await page.textContent("#alarm-access .next"),"Preizkusi alarm čez 30 s");
  assert.deepEqual(errors,[]);
});
