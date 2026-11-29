// Programmatic content audit of rendered Dida AI pages
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport:{ width:1280, height:900 } });
  const page = await ctx.newPage();
  const logs = [];
  const ok = (m)=>{ logs.push("✓ "+m) };
  const bad = (m)=>{ logs.push("✗ "+m) };

  const consoleErrors = [];
  page.on("console", m => { if(m.type()==="error") consoleErrors.push(m.text()); });
  page.on("pageerror", e => consoleErrors.push("PAGEERROR: "+e.message));

  await page.goto("file:///home/z/my-project/download/dida-ai.html", { waitUntil:"networkidle" });
  await page.waitForTimeout(500);

  // ---- Home ----
  const bodyText = await page.evaluate(()=>document.body.innerText);

  if(bodyText.includes("هادی رسولی")) ok("نام توسعه‌دهنده (هادی رسولی) در صفحه"); else bad("نام توسعه‌دهنده غایب");
  if(bodyText.includes("دنیای رایحه‌ها، هوشمندتر از همیشه")) ok("شعار در فوتر"); else bad("شعار غایب");
  if(bodyText.includes("Dida AI")) ok("نام محصول Dida AI");

  const countryCount = await page.locator("#countrySlider .ccard").count();
  ok("کارت کشورها: "+countryCount);
  const brandCount = await page.locator("#brandSlider .bcard").count();
  ok("کارت برندها: "+brandCount);
  const trendCount = await page.locator("#trendSlider .pcard").count();
  ok("کارت ترندها: "+trendCount);
  const viewedCount = await page.locator("#viewedSlider .pcard").count();
  ok("کارت پربازدیدها: "+viewedCount);
  if(countryCount>=8 && brandCount>=8 && trendCount>0 && viewedCount>0) ok("اسلایدرهای خانه پر شده‌اند"); else bad("اسلایدر ناقص");

  // ---- Similarity results ----
  await page.evaluate(()=>{ document.getElementById("simInput").value="Dior Sauvage"; runSimilar(); });
  await page.waitForTimeout(400);
  const simCards = await page.locator("#simList .sim-card").count();
  ok("کارت عطرهای مشابه: "+simCards);
  if(simCards>=5) ok("موتور تشابه نتایج کافی تولید کرد"); else bad("نتایج تشابه کم");
  const firstScore = await page.locator("#simList .sim-card .sscore .num").first().textContent().catch(()=>"");
  ok("امتیاز شباهت اول: "+(firstScore||"نامشخص"));

  // ---- Explore results ----
  await page.evaluate(()=>{ go("explore"); document.getElementById("expInput").value="عطر خنک و تلخ برای تابستان مردانه"; runExplore(); });
  await page.waitForTimeout(400);
  const expResults = await page.locator("#expResults .result-list .pcard").count();
  ok("نتایج اکسپلور: "+expResults);
  if(expResults>0) ok("اکسپلور نتیجه داد"); else bad("اکسپلور نتیجه‌ای ندارد");
  const matchText = await page.locator("#expResults .match-bar i").first().getAttribute("style").catch(()=>"");
  ok("نوار تطابق: "+(matchText||"نامشخص"));

  // ---- Scan page (demo pick) ----
  await page.evaluate(()=>{ go("scan"); });
  await page.waitForTimeout(200);
  const dzVisible = await page.locator("#dropzone").isVisible();
  ok("صفحه اسکنر: dropzone مرئی="+dzVisible);

  // ---- Chat page ----
  await page.evaluate(()=>{ go("chat"); });
  await page.waitForTimeout(200);
  const chatInputVisible = await page.locator("#chatInput").isVisible();
  ok("صفحه چت: input مرئی="+chatInputVisible);

  // ---- About ----
  await page.evaluate(()=>{ go("about"); });
  await page.waitForTimeout(200);
  const aboutText = await page.evaluate(()=>document.getElementById("page-about").innerText);
  if(aboutText.includes("هادی رسولی")) ok("صفحه درباره: نام توسعه‌دهنده"); else bad("صفحه درباره بدون نام توسعه‌دهنده");

  // ---- Placeholder scan (visible text only, excludes <script> source) ----
  const placeholders = await page.evaluate(()=>{
    const vis = document.body.innerText || "";
    const hits = [];
    ["XXX","TODO","待补充","【】","____","undefined","NaN"].forEach(p=>{ if(vis.includes(p)) hits.push(p); });
    if(/\*\*[^*]+\*\*/.test(vis)) hits.push("**bold markdown**");
    if(/^#{1,6}\s/m.test(vis)) hits.push("# heading markdown");
    return hits;
  });
  if(placeholders.length===0) ok("بدون نشانگر placeholder یا markdown باقی‌مانده"); else bad("نشانگرهای باقی‌مانده: "+placeholders.join(", "));

  // ---- Bottom nav mobile ----
  await page.setViewportSize({ width:375, height:780 });
  await page.waitForTimeout(200);
  const bottomNavVisible = await page.locator(".bottomnav").isVisible();
  ok("ناوبری پایین موبایل مرئی="+bottomNavVisible);
  const overflow = await page.evaluate(()=>document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("سرریز افقی ۳۷۵px: "+overflow+"px");

  // ---- Console errors ----
  if(consoleErrors.length===0) ok("بدون خطای console/pageerror"); else bad("خطاهای کنسول: "+consoleErrors.length+" — "+consoleErrors.slice(0,3).join(" | "));

  await browser.close();
  console.log("\n=== AUDIT ===");
  logs.forEach(l=>console.log(l));
  const fails = logs.filter(l=>l.startsWith("✗"));
  console.log("\n"+(fails.length? fails.length+" FAILED":"ALL PASSED ✓"));
  process.exit(fails.length?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
