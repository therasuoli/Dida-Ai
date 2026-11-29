// Visual check for Dida AI — screenshots at desktop + mobile widths
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const OUT = "/tmp/render";
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const shots = [];

  async function capture(page, name){
    const file = path.join(OUT, name+".jpg");
    await page.screenshot({ path: file, type:"jpeg", quality: 70, fullPage: true });
    shots.push(file);
    console.log("  ✓ "+name+" -> "+file);
  }

  // Desktop 1280
  const desktop = await browser.newContext({ viewport:{ width:1280, height:900 }, deviceScaleFactor:1 });
  const dp = await desktop.newPage();
  await dp.goto("file:///home/z/my-project/download/dida-ai.html", { waitUntil:"networkidle" });
  await dp.waitForTimeout(800);
  await capture(dp, "desktop-home");
  await dp.evaluate(()=>go("chat")); await dp.waitForTimeout(400); await capture(dp,"desktop-chat");
  await dp.evaluate(()=>go("scan")); await dp.waitForTimeout(400); await capture(dp,"desktop-scan");
  await dp.evaluate(()=>go("explore")); await dp.waitForTimeout(400); await capture(dp,"desktop-explore");
  await dp.evaluate(()=>go("similarity")); await dp.waitForTimeout(400); await capture(dp,"desktop-similarity");
  await dp.evaluate(()=>go("about")); await dp.waitForTimeout(400); await capture(dp,"desktop-about");

  // Run similarity to populate results
  await dp.evaluate(()=>{ go("similarity"); document.getElementById("simInput").value="Dior Sauvage"; runSimilar(); });
  await dp.waitForTimeout(500);
  await capture(dp, "desktop-similarity-results");

  // Explore with query
  await dp.evaluate(()=>{ go("explore"); document.getElementById("expInput").value="عطر خنک و تلخ برای تابستان مردانه"; runExplore(); });
  await dp.waitForTimeout(500);
  await capture(dp, "desktop-explore-results");

  await desktop.close();

  // Mobile 375
  const mobile = await browser.newContext({ viewport:{ width:375, height:780 }, deviceScaleFactor:2 });
  const mp = await mobile.newPage();
  await mp.goto("file:///home/z/my-project/download/dida-ai.html", { waitUntil:"networkidle" });
  await mp.waitForTimeout(800);
  await capture(mp, "mobile-home");
  await mp.evaluate(()=>go("chat")); await mp.waitForTimeout(400); await capture(mp,"mobile-chat");
  await mp.evaluate(()=>go("scan")); await mp.waitForTimeout(400); await capture(mp,"mobile-scan");
  await mp.evaluate(()=>go("explore")); await mp.waitForTimeout(400); await capture(mp,"mobile-explore");
  await mp.evaluate(()=>go("similarity")); await mp.waitForTimeout(400); await capture(mp,"mobile-similarity");
  await mp.evaluate(()=>go("about")); await mp.waitForTimeout(400); await capture(mp,"mobile-about");
  // check horizontal overflow at 375
  const overflow = await mp.evaluate(()=>document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log("  mobile horizontal overflow (px):", overflow);
  await mobile.close();

  await browser.close();
  console.log("\nScreenshots saved to /tmp/render/");
  console.log("Files:", shots.length);
})().catch(e=>{ console.error(e); process.exit(1); });
