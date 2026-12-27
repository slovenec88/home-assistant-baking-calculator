const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
const test=require("node:test");

async function setup(t){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(()=>browser.close());
  const p=await browser.newPage({locale:"en",viewport:{width:320,height:680},serviceWorkers:"block"});
  p.setDefaultTimeout(4000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  t.after(()=>assert.deepEqual(errors,[]));
  await p.goto("http://127.0.0.1:8000/");
  return p;
}

test("recipe draft survives reopening, replay reuses the saved recipe without private notes",async t=>{
  const p=await setup(t);
  await p.click("#view-recipe");
  await p.fill(".recipe-name","Test loaf");
  await p.press("#room-temp","ArrowRight");
  await p.click(".weigh");
  await p.click(".planner summary");
  const target="2031-02-04T18:35";
  await require("./meal-picker.js")(p,target);
  await p.click(".leave");
  await p.waitForSelector("#timersheet",{state:"hidden"});
  await p.click("#view-recipe");
  assert.equal(await p.inputValue(".recipe-name"),"Test loaf");
  assert.equal(await p.textContent("#room-temp b"),"23 °C");
  assert.equal(await p.getAttribute(".weigh","aria-pressed"),"true");
  assert.equal(await p.getAttribute(".meal-trigger","data-value"),target);
  await p.click("#guided");
  await p.click(".bake-notes summary");
  await p.fill(".bake-notes textarea","More water next time");
  for(let i=0;i<6;i++)await p.click(".walk-nav .primary");
  await p.waitForSelector("#journal[open]");
  assert.equal(await p.inputValue("#journal textarea"),"More water next time");
  await p.click('#journal button:text("Bake again")');
  await p.click("#guided");
  assert.equal(await p.inputValue(".bake-notes textarea"),"");
  assert.equal(await p.evaluate(()=>Dough.recipes.list().length),1);
});

test("quick save keeps the loaded temperature",async t=>{
  const p=await setup(t);
  await p.evaluate(()=>Dough.recipes.load(Dough.recipes.save("First",undefined,19).id));
  await p.click("#rail button:nth-child(2)");
  await p.fill("#dname","Second");
  await p.click("#dgo");
  assert.equal(await p.evaluate(()=>Dough.recipes.list().find(r=>r.name==="Second").room),19);
});

test("using a shared recipe preserves its temperature and isolates a matching local recipe",async t=>{
  const p=await setup(t);
  await p.evaluate(()=>Dough.recipes.save("Original",undefined,19));
  await p.goto("http://127.0.0.1:8000/#r1=s,400,70,5,t27&n=Shared");
  await p.click("#recipe-dialog footer button:first-child");
  await p.click("#view-recipe");
  assert.equal(await p.inputValue(".recipe-name"),"Shared");
  assert.equal(await p.textContent("#room-temp b"),"27 °C");
  await p.click("#guided");
  assert.deepEqual(await p.evaluate(()=>Dough.recipes.list().map(r=>[r.name,r.room])),[["Shared",27],["Original",19]]);
});
