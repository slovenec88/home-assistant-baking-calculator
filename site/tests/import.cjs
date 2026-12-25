// Run against a local Bake server with Playwright installed.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const test = require("node:test");

test("shared recipe validation, preview and offline use", async t => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
  t.after(() => browser.close());
  const page = await browser.newPage({locale:"sl"});
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => {
    window.violations = [];
    document.addEventListener("securitypolicyviolation", e => violations.push(e.effectiveDirective));
  });
  const base = "https://bake.juringari.com/#r1=";
  const bread = "s,500,70,5&n=";
  await page.goto("http://127.0.0.1:8000/#r1=" + bread + encodeURIComponent("<b>Test</b>"));
  const dialog = page.locator("#recipe-dialog");
  const title = () => dialog.locator("h2").innerText();
  const close = () => dialog.locator("footer button").last().click();
  assert.equal(await title(), "Neveljavna povezava");
  await close();
  await page.click('[aria-controls="drawer"]:not(#recipe-link)');
  async function preview(value) {
    await page.click("#recipe-actions button:last-child");
    await dialog.locator("input").fill(value);
    await dialog.locator("footer button").first().click();
  }
  for (const link of [
    "https://other.invalid/#r1=i,500,70", base+"s,0,70,5", base+"p,2,70,test,nextDay,0.1", base+"i,500,70,1",
    base+"s,800,70,5,l49", base+"i,800,70,l0", base+"p,2,70,instant,nextDay,0.11,w0",
    base+"p,2,70,instant,nextDay,0.11,w250,extra",base+"p,2,70,instant,nextDay,0.11,w2500",
    ...["%zz","%3Cb%3E","%00","%E2%80%AE","a&n=b","a&x=b","x".repeat(41),"x".repeat(801)].map(x => base+bread+x)
  ]) {
    await preview(link);
    assert.equal(await title(), "Neveljavna povezava");
    await close();
  }
  for (const [i, data] of ["s,500,70,5","i,500,70","p,8,64,instant,nextDay,0.11"].entries()) {
    const name = "Čokolada & droži 🍞";
    await preview(base + data + "&n=" + encodeURIComponent(name));
    assert.equal(await title(), name);
    assert.equal(await page.evaluate(() => Dough.recipes.list().length), i);
    await dialog.locator("footer button").nth(1).click();
    await close();
  }
  await page.click("#recipe-actions button:first-child");
  assert(await dialog.locator("canvas").isVisible());
  await close();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  await page.reload();
  assert.equal(await page.evaluate(() => Dough.recipes.list().length), 3);
  assert.deepEqual(await page.evaluate(() => violations), []);
  assert.deepEqual(errors, []);
});
