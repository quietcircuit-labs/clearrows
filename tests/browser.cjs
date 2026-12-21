// Optional development tests only. The app has no runtime dependencies.
const {chromium, firefox, webkit} = require("playwright");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {pathToFileURL} = require("node:url");
const {resolve} = require("node:path");
const {parse} = require("../dist/csv.js");

async function run() {
  const engine = process.argv[2] || "chromium";
  const browser = engine === "firefox" ? await firefox.launch() :
    engine === "webkit" ? await webkit.launch() :
    await chromium.launch(engine === "chromium" ? {} : {channel:engine});
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(7000);
    const issues = [], local = new Set();
    page.on("request", request => {
      const url = new URL(request.url());
      if (url.protocol === "file:") local.add(url.pathname.split("/").pop());
      else if (url.protocol !== "blob:") issues.push(url.protocol);
    });
    page.on("pageerror", e => issues.push(e.message));
    page.on("console", m => { if (m.type()==="error") issues.push(m.text()); });
    await page.addInitScript(() => {
      window.violations = [];
      document.addEventListener("securitypolicyviolation", e => window.violations.push(e.violatedDirective));
    });
    const file = (data, name="sample.csv") => page.setInputFiles("#file",{name,mimeType:"text/csv",buffer:Buffer.from(data)});
    const download = async () => {
      const [d] = await Promise.all([page.waitForEvent("download"),page.click("#download")]);
      assert.equal(d.suggestedFilename(),"cleaned.csv");
      return parse(readFileSync(await d.path(),"utf8"));
    };
    const clear = async () => {
      await page.click("#clear");
      assert.deepEqual(await page.evaluate(() => [
        original.length, cleaned.length, urls.size, document.querySelector("#table").textContent,
        document.querySelector("#filename").textContent, document.querySelector("#file").files.length,
        document.activeElement.id
      ]),[0,0,0,"","",0,"choose"]);
    };
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await page.waitForSelector("#workspace");
    assert.equal(await page.locator("#tbody tr").count(),4);
    await page.locator("#dedupe").press("Space");
    assert.equal(await page.locator("#tbody tr").count(),3);
    await page.click("#originalTab");
    assert.equal(await page.locator("#tbody tr").count(),5);
    assert.equal(await page.locator("#tbody td").first().textContent(),"  A-01  ");
    await page.click("#cleanTab");
    await page.check("#headers");
    assert.equal((await download())[0][0],"Item_code");
    await clear();

    for (const [data,name,pattern] of [
      ["","a.csv",/empty/],["a","b.txt",/Choose one/],[Buffer.from([255]),"bad.csv",/UTF-8/],
      [Buffer.alloc(10485761,65),"large.csv",/10 MiB/],['a\n"oops',"bad.csv",/not closed/]
    ]) {
      await file(data,name);
      await page.locator("#error").filter({hasText:pattern}).waitFor();
    }
    const literal = '<img src=x><script>invalid()</script>';
    await page.locator("#drop").evaluate((el,value) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(["value\n"+value+"\n=1+1\n-2.5"],"drop.csv"));
      el.dispatchEvent(new DragEvent("drop",{bubbles:true,cancelable:true,dataTransfer:transfer}));
    },literal);
    await page.waitForSelector("#safety");
    assert.equal(await page.locator("#tbody td").first().innerText(),literal);
    assert.equal(await page.locator("#table img,#table script").count(),0);
    assert.deepEqual(await download(),[["value"],[literal],["'=1+1"],["-2.5"]]);
    await page.uncheck("#protect");
    assert.equal((await download())[2][0],"=1+1");
    await file("a,b\nbad");
    await page.getByText(/previous CSV/).waitFor();
    assert.equal(await page.innerText("#filename"),"drop.csv");
    await clear();

    const rows = Array.from({length:125},(_,i)=>Array.from({length:52},(_,j)=>i+"-"+j).join(","));
    await file(rows.join("\n"));
    await page.waitForSelector("#tbody tr");
    assert.equal(await page.locator("#tbody tr").count(),100);
    assert.equal(await page.locator("#thead th").count(),51);
    assert.equal((await download())[124][51],"124-51");
    for (const width of [320,390,768,1280]) {
      await page.setViewportSize({width,height:760});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), "width "+width);
    }
    await clear();
    await file("label\n"+"z".repeat(10485760-6));
    await page.waitForSelector("#tbody tr");
    assert.equal((await page.locator("#tbody td").innerText()).length,501);
    await clear();
    assert.deepEqual(await page.evaluate(()=>window.violations),[]);
    assert.deepEqual(issues,[]);
    console.log(engine, browser.version(),"passed. Local requests observed:",[...local]);
  } finally {
    await browser.close();
  }
}
run().catch(error=>{console.error(error); process.exitCode=1;});
