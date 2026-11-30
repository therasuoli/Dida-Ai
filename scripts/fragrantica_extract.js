/* ============================================================
 * Dida AI — Fragrantica Extraction (Phase 2 + images) — fetch-based
 * استخراج عکس اصلی + نت‌ها + توضیحات از صفحات عطر Fragrantica.
 *
 * نکته‌ی فنی: obscura scrape در مقیاس بالا (worker recycling) متن را خراب می‌کند
 * (حرف 's' به space تبدیل می‌شود). fetch تک‌تک این مشکل را ندارد (بدون worker pool).
 * بنابراین استخراج به‌صورت fetch تک‌تک انجام می‌شود.
 *
 * ورودی:  download/data/fragrantica-url-map.json  (از فاز ۱)
 * خروجی: download/data/fragrantica-extract.json + download/images/perfumes/*
 * ============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = "/home/z/my-project";
const DATA = path.join(ROOT, "download/data");
const IMG_DIR = path.join(ROOT, "download/images/perfumes");
const OBSCURA = process.env.OBSCURA_BIN || "/tmp/obscura-bin/obscura";
const perfumes = JSON.parse(fs.readFileSync(path.join(DATA, "perfumes.json"), "utf8"));
const urlMap = JSON.parse(fs.readFileSync(path.join(DATA, "fragrantica-url-map.json"), "utf8"));

// payload استخراج v3: عکس + نت‌ها (کارت‌های نت زیر هدینگ) + توضیحات + خانواده/سال/عطار
const EXTRACT_EVAL = '(function(){var h1=document.querySelector("h1");var name=h1?h1.textContent.trim():"";var img="";var imgs=Array.from(document.querySelectorAll("img"));for(var i=0;i<imgs.length;i++){var s=imgs[i].currentSrc||imgs[i].src;if(s&&s.indexOf("perfume-thumbs")>=0&&/375x500/.test(s)){img=s;break;}}if(!img){for(var j=0;j<imgs.length;j++){var s2=imgs[j].currentSrc||imgs[j].src;if(s2&&s2.indexOf("perfume-thumbs")>=0){img=s2;break;}}}function notesFor(label){var hs=Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6"));var h=null;for(var i=0;i<hs.length;i++){if(hs[i].textContent.trim().toLowerCase().indexOf(label)>=0){h=hs[i];break;}}if(!h)return [];var out=[];var seen={};var n=h.nextElementSibling;while(n){var tag=n.tagName.toLowerCase();if(["h1","h2","h3","h4","h5","h6"].indexOf(tag)>=0)break;var links=Array.from(n.querySelectorAll("a")).filter(function(a){return (a.getAttribute("href")||"").indexOf("/notes/")>=0;});for(var k=0;k<links.length;k++){var nm=links[k].textContent.replace(/\s+/g," ").trim();if(nm&&!seen[nm.toLowerCase()]){seen[nm.toLowerCase()]=1;out.push(nm);}}n=n.nextElementSibling;}return out;}var top=notesFor("top notes");var heart=notesFor("middle notes").concat(notesFor("heart notes"));var base=notesFor("base notes");var descEl=null;var cand=Array.from(document.querySelectorAll("p,div,span,li,td"));for(var c=0;c<cand.length;c++){var t=cand[c].textContent;if(t&&t.indexOf("fragrance for")>=0&&t.indexOf("launched in")>=0&&(t.indexOf("Top note")>=0||t.indexOf("Top notes")>=0)&&t.length>80&&t.length<1800){if(!descEl||cand[c].textContent.length<descEl.textContent.length)descEl=cand[c];}}var dt=descEl?descEl.textContent.replace(/\s+/g," ").trim():"";function rx(re){var m=dt.match(re);return m?m[1].trim():"";}var fam=rx(/is an? ([^.]+?) fragrance for/);var gender=rx(/fragrance for (\w+)/);var year=rx(/launched in (\d{4})/);var perfumer=rx(/nose behind this fragrance is ([^.]+)/);if(top.length===0){var m1=dt.match(/Top notes? (?:is|are) ([^;]+);/);if(m1)top=m1[1].split(/,\s*|\s+and\s+/).map(function(x){return x.trim();}).filter(Boolean);}if(heart.length===0){var m2=dt.match(/(?:middle|heart) notes are ([^;]+);/);if(m2)heart=m2[1].split(/,\s*|\s+and\s+/).map(function(x){return x.trim();}).filter(Boolean);}if(base.length===0){var m3=dt.match(/base notes are ([^.]+)\./);if(m3)base=m3[1].split(/,\s*|\s+and\s+/).map(function(x){return x.trim();}).filter(Boolean);}return JSON.stringify({name:name,image_url:img,family:fam,gender:gender,year:year,perfumer:perfumer,top_notes:top,heart_notes:heart,base_notes:base,description_en:dt});})()';

// --- fetch تک‌URL با eval؛ نتیجه‌ی eval (JSON) را از stdout/stderr استخراج می‌کند ---
function fetchEval(url, evalJs, timeoutMs) {
  const r = spawnSync(OBSCURA, ["fetch", url, "--stealth", "--eval", evalJs, "--timeout", String(timeoutMs || 30000)],
    { encoding: "utf8", maxBuffer: 50 * 1024 * 1024, timeout: (timeoutMs || 30000) + 15000 });
  const combined = (r.stdout || "") + "\n" + (r.stderr || "");
  const lines = combined.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const s = lines[i].trim();
    if (s && (s[0] === "[" || s[0] === "{")) { try { return JSON.parse(s); } catch (e) {} }
  }
  return null;
}

// --- تشخیص متن garbled ('s'→space) ---
function isGarbled(desc) {
  if (!desc) return false;
  return /(^|[^a-z])i  a |(^|[^a-z])wa |Inten e|note  are|ba e note|Ro e and|Demac y|no e behind|thi  fragrance|Françoi /.test(desc);
}

async function main() {
  const ids = perfumes.filter(p => urlMap[p.id]).map(p => p.id);
  console.log("Phase 2: extract " + ids.length + " perfumes (obscura fetch, sequential)");
  const extracts = [];

  // --- استخراج تک‌تک با fetch ---
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const url = urlMap[id];
    let e = {};
    const raw = fetchEval(url, EXTRACT_EVAL, 30000);
    if (raw) e = raw;
    e.id = id; e.fragrantica_url = url;
    if (!Array.isArray(e.top_notes)) e.top_notes = [];
    if (!Array.isArray(e.heart_notes)) e.heart_notes = [];
    if (!Array.isArray(e.base_notes)) e.base_notes = [];
    extracts.push(e);
    const nn = e.top_notes.length + e.heart_notes.length + e.base_notes.length;
    console.log("  [" + (i + 1) + "/" + ids.length + "] " + id.padEnd(20) +
      " notes:" + nn + " desc:" + (e.description_en ? "Y" : "N") + (isGarbled(e.description_en) ? " GARBLED" : ""));
    if (i % 4 === 0) fs.writeFileSync(path.join(DATA, "fragrantica-extract.json"), JSON.stringify(extracts, null, 2));
  }
  fs.writeFileSync(path.join(DATA, "fragrantica-extract.json"), JSON.stringify(extracts, null, 2));

  // --- re-fetch موارد garbled (ایمنی) ---
  let refetched = 0;
  for (const e of extracts) {
    if (isGarbled(e.description_en) || (e.description_en && e.top_notes.length === 0 && e.heart_notes.length === 0)) {
      console.log("  re-fetch garbled/incomplete: " + e.id);
      const re = fetchEval(e.fragrantica_url, EXTRACT_EVAL, 40000);
      if (re && !isGarbled(re.description_en)) { Object.assign(e, re); refetched++; }
      else if (re && isGarbled(re.description_en)) console.log("    still garbled: " + e.id);
    }
  }
  console.log("  refetched: " + refetched);

  // --- فاز ۳: دانلود عکس اصلی محصول ---
  fs.mkdirSync(IMG_DIR, { recursive: true });
  let dlOk = 0;
  for (const e of extracts) {
    if (!e.image_url) continue;
    const ext = (e.image_url.match(/\.(webp|jpe?g|png)$/i) || [, "webp"])[1].toLowerCase();
    const dest = path.join(IMG_DIR, e.id + "." + ext);
    try {
      const res = await fetch(e.image_url, { headers: { Referer: "https://www.fragrantica.com/" } });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 500) { fs.writeFileSync(dest, buf); e.image_local = "images/perfumes/" + e.id + "." + ext; e.image_ext = ext; dlOk++; }
        else console.log("  img too small " + e.id);
      } else console.log("  img fail " + e.id + ": HTTP " + res.status);
    } catch (err) { console.log("  img err " + e.id + ": " + err.message); }
  }
  console.log("  images downloaded: " + dlOk);

  fs.writeFileSync(path.join(DATA, "fragrantica-extract.json"), JSON.stringify(extracts, null, 2));
  console.log("\n=== SUMMARY ===");
  let okCount = 0;
  extracts.forEach(e => {
    const nn = e.top_notes.length + e.heart_notes.length + e.base_notes.length;
    const garb = isGarbled(e.description_en);
    const ok = e.image_url && nn > 0 && e.description_en && !garb;
    if (ok) okCount++;
    console.log("  [" + (ok ? "OK" : garb ? "GARBLE" : "..") + "] " + e.id.padEnd(20) +
      " img:" + (e.image_url ? "Y" : "N") + " notes:" + nn + " fam:" + (e.family || "-") + (garb ? " GARBLED" : ""));
  });
  console.log("\nOK: " + okCount + "/" + extracts.length);
}
main().catch(e => { console.error("FATAL:", e); process.exit(1); });
