/* ============================================================
 * Dida AI — Fragrantica Extraction Orchestrator
 * موتور استخراج محصولات Fragrantica با مرورگر اجنت obscura (stealth).
 *
 * فاز ۱: جستجوی هر عطر در Fragrantica → resolve URL دقیق صفحه
 * فاز ۲: استخراج موازی (عکس اصلی + نت‌ها + توضیحات + خانواده/سال/عطار)
 * فاز ۳: دانلود عکس اصلی محصول به صورت محلی
 *
 * خروجی: download/data/fragantica-extract.json + download/images/perfumes/*
 *
 * نکته‌ی اخلاقی: از stealth فقط برای عبور از چالش Cloudflare استفاده می‌شود؛
 * CAPTCHA تعاملی دور زده نمی‌شود و درخواست‌ها با concurrency محدود و مودبانه ارسال می‌شوند.
 * ============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = "/home/z/my-project";
const DATA = path.join(ROOT, "download/data");
const IMG_DIR = path.join(ROOT, "download/images/perfumes");
const OBSCURA = process.env.OBSCURA_BIN || "/tmp/obscura-bin/obscura";

const perfumes = JSON.parse(fs.readFileSync(path.join(DATA, "perfumes.json"), "utf8"));

// --- payload جستجو: ۱۵ نتیجه‌ی اول به‌صورت {text, href} ---
const SEARCH_EVAL = '(function(){var r=Array.from(document.querySelectorAll("a")).filter(function(a){return (a.getAttribute("href")||"").indexOf("/perfume/")>=0;}).map(function(a){return {t:a.textContent.trim(),h:a.getAttribute("href")}}).filter(function(x){return x.t&&x.t.length>3;});return JSON.stringify(r.slice(0,15));})()';

// --- payload استخراج v3: عکس + نت‌ها (از کارت‌های نت زیر هدینگ) + توضیحات ---
const EXTRACT_EVAL = '(function(){var h1=document.querySelector("h1");var name=h1?h1.textContent.trim():"";var img="";var imgs=Array.from(document.querySelectorAll("img"));for(var i=0;i<imgs.length;i++){var s=imgs[i].currentSrc||imgs[i].src;if(s&&s.indexOf("perfume-thumbs")>=0&&/375x500/.test(s)){img=s;break;}}if(!img){for(var j=0;j<imgs.length;j++){var s2=imgs[j].currentSrc||imgs[j].src;if(s2&&s2.indexOf("perfume-thumbs")>=0){img=s2;break;}}}function notesFor(label){var hs=Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6"));var h=null;for(var i=0;i<hs.length;i++){if(hs[i].textContent.trim().toLowerCase().indexOf(label)>=0){h=hs[i];break;}}if(!h)return [];var out=[];var seen={};var n=h.nextElementSibling;while(n){var tag=n.tagName.toLowerCase();if(["h1","h2","h3","h4","h5","h6"].indexOf(tag)>=0)break;var links=Array.from(n.querySelectorAll("a")).filter(function(a){return (a.getAttribute("href")||"").indexOf("/notes/")>=0;});for(var k=0;k<links.length;k++){var nm=links[k].textContent.replace(/\s+/g," ").trim();if(nm&&!seen[nm.toLowerCase()]){seen[nm.toLowerCase()]=1;out.push(nm);}}n=n.nextElementSibling;}return out;}var top=notesFor("top notes");var heart=notesFor("middle notes").concat(notesFor("heart notes"));var base=notesFor("base notes");var descEl=null;var cand=Array.from(document.querySelectorAll("p,div,span,li,td"));for(var c=0;c<cand.length;c++){var t=cand[c].textContent;if(t&&t.indexOf("fragrance for")>=0&&t.indexOf("launched in")>=0&&(t.indexOf("Top note")>=0||t.indexOf("Top notes")>=0)&&t.length>80&&t.length<1800){if(!descEl||cand[c].textContent.length<descEl.textContent.length)descEl=cand[c];}}var dt=descEl?descEl.textContent.replace(/\s+/g," ").trim():"";function rx(re){var m=dt.match(re);return m?m[1].trim():"";}var fam=rx(/is an? ([^.]+?) fragrance for/);var gender=rx(/fragrance for (\w+)/);var year=rx(/launched in (\d{4})/);var perfumer=rx(/nose behind this fragrance is ([^.]+)/);if(top.length===0){var m1=dt.match(/Top notes? (?:is|are) ([^;]+);/);if(m1)top=m1[1].split(/,\s*|\s+and\s+/).map(function(x){return x.trim();}).filter(Boolean);}if(heart.length===0){var m2=dt.match(/(?:middle|heart) notes are ([^;]+);/);if(m2)heart=m2[1].split(/,\s*|\s+and\s+/).map(function(x){return x.trim();}).filter(Boolean);}if(base.length===0){var m3=dt.match(/base notes are ([^.]+)\./);if(m3)base=m3[1].split(/,\s*|\s+and\s+/).map(function(x){return x.trim();}).filter(Boolean);}return JSON.stringify({name:name,image_url:img,family:fam,gender:gender,year:year,perfumer:perfumer,top_notes:top,heart_notes:heart,base_notes:base,description_en:dt});})()';

// --- اجرای obscura scrape روی چند URL با eval مشخص ---
function scrape(urls, evalJs, concurrency) {
  const args = ["scrape", ...urls, "--stealth", "--concurrency", String(concurrency),
                "--eval", evalJs, "--format", "json", "--timeout", "45000"];
  console.log("  obscura scrape: " + urls.length + " url (concurrency=" + concurrency + ") ...");
  const out = execFileSync(OBSCURA, args, {
    encoding: "utf8", maxBuffer: 200 * 1024 * 1024,
    timeout: 300000, stdio: ["ignore", "pipe", "inherit"]
  });
  return JSON.parse(out.trim());
}

// --- slug برای تطبیق نام ---
function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

// --- بهترین تطبیق از نتایج جستجو برای یک عطر کاتالوگ ---
function bestMatch(results, p) {
  const want = slug(p.name_en);
  const wantTokens = (p.name_en || "").toLowerCase().split(/\s+/).filter(t => t.length > 2);
  let best = null, bestScore = -1;
  for (const r of results) {
    const txt = ((r.t || "") + " " + (r.h || "")).toLowerCase();
    let score = 0;
    for (const t of wantTokens) if (txt.includes(t)) score++;
    if (p.year && txt.includes(String(p.year))) score += 2;
    const hslug = slug(r.h || "");
    const hcore = hslug.split(/-\d+$/)[0];
    if (hslug.includes(want) || (hcore && want.includes(hcore))) score += 3;
    if (score > bestScore) { bestScore = score; best = r; }
  }
  return best;
}

async function main() {
  console.log("Dida Fragrantica Orchestrator — " + perfumes.length + " عطر");

  // --- فاز ۱: resolve URLها با جستجو ---
  const searchUrls = perfumes.map(p =>
    "https://www.fragrantica.com/search/?query=" + encodeURIComponent(p.name_en));
  const sres = scrape(searchUrls, SEARCH_EVAL, 3);
  const urlMap = {};
  sres.results.forEach((r, i) => {
    const p = perfumes[i];
    let arr = [];
    try { arr = JSON.parse(r.eval || "[]"); } catch (e) {}
    const m = bestMatch(arr, p);
    if (m) urlMap[p.id] = "https://www.fragrantica.com" + m.h;
    else console.log("  [NO MATCH] " + p.id + " — " + p.name_en);
  });
  const ids = Object.keys(urlMap);
  console.log("  resolved: " + ids.length + "/" + perfumes.length + " url");

  // --- فاز ۲: استخراج از صفحات عطر ---
  const pageUrls = ids.map(id => urlMap[id]);
  const pres = scrape(pageUrls, EXTRACT_EVAL, 3);
  const extracts = [];
  pres.results.forEach((r, i) => {
    const id = ids[i];
    let e = {};
    try { e = JSON.parse(r.eval || "{}"); } catch (err) {}
    extracts.push(Object.assign({ id, fragrantica_url: r.url }, e));
  });

  // --- ذخیره‌ی زودهنگام نتایج استخراج (پیش از دانلود عکس، برای حفظ داده در صورت خطا) ---
  fs.writeFileSync(path.join(DATA, "fragrantica-extract.json"), JSON.stringify(extracts, null, 2));

  // --- فاز ۳: دانلود عکس اصلی محصول ---
  fs.mkdirSync(IMG_DIR, { recursive: true });
  let dlOk = 0;
  for (const e of extracts) {
    if (!e.image_url) { console.log("  [NO IMG] " + e.id); continue; }
    let ext = (e.image_url.match(/\.(webp|jpe?g|png)$/i) || [, "webp"])[1].toLowerCase();
    const dest = path.join(IMG_DIR, e.id + "." + ext);
    try {
      const res = await fetch(e.image_url, { headers: { Referer: "https://www.fragrantica.com/" } });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        fs.writeFileSync(dest, buf);
        e.image_local = "images/perfumes/" + e.id + "." + ext;
        e.image_ext = ext;
        dlOk++;
      } else {
        console.log("  [IMG FAIL] " + e.id + " — HTTP " + res.status);
      }
    } catch (err) { console.log("  [IMG ERR] " + e.id + " — " + err.message); }
  }
  console.log("  downloaded images: " + dlOk);

  // --- ذخیره‌ی نتایج ---
  fs.writeFileSync(path.join(DATA, "fragrantica-extract.json"), JSON.stringify(extracts, null, 2));
  console.log("  saved: download/data/fragrantica-extract.json");

  // --- خلاصه‌ی هر رکورد ---
  console.log("\n=== SUMMARY ===");
  extracts.forEach(e => {
    const nn = (e.top_notes || []).length + (e.heart_notes || []).length + (e.base_notes || []).length;
    const ok = e.image_url && nn > 0 && e.description_en;
    console.log("  [" + (ok ? "OK" : "..") + "] " + e.id.padEnd(24) +
      " img:" + (e.image_url ? "Y" : "N") + " notes:" + nn + " desc:" + (e.description_en ? "Y" : "N") +
      " fam:" + (e.family || "-"));
  });
}

main().catch(e => { console.error("FATAL:", e); process.exit(1); });
