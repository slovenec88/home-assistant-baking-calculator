const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const test = require("node:test");

test("privacy is readable offline without replacing the calculator", async t => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(() => browser.close());
  const page = await browser.newPage({locale:"sl",viewport:{width:360,height:640}});
  page.setDefaultTimeout(4000);
  const base = "http://127.0.0.1:8000/";
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.goto(base+"privacy/");
  assert.match(await page.locator("#en").innerText(),/davor@juringari.com/);
  await page.context().setOffline(true);
  await page.goto(base);
  await page.click("#sb");
  await page.click("#show-privacy");
  assert.equal(await page.locator("#privacy h1").innerText(),"Zasebnost v Bake");
  await page.click("#privacy button");
  assert.equal(await page.locator("#privacy").isVisible(),false);
});
