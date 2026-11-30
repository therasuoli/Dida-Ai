/* ============================================================
 * Dida AI — Fragrantica URL Resolver (Phase 1)
 * resolve دقیق URL صفحه‌ی هر عطر در Fragrantica با جستجو.
 *
 * نکته‌ی فنی: obscura scrape جستجو را فیلتر نمی‌کند (لیست پیش‌فرض می‌دهد)،
 * ولی obscura fetch با wait پیش‌فرض جستجوی Fragrantica را به‌درستی فیلتر می‌کند.
 * بنابراین فاز ۱ به‌صورت تک‌تک با fetch انجام می‌شود.
 *
 * خروجی: download/data/fragrantica-url-map.json  (resumable)
 * ============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = "/home/z/my-project";
const DATA = path.join(ROOT, "download/data");
const OBSCURA = process.env.OBSCURA_BIN || "/tmp/obscura-bin/obscura";
const perfumes = JSON.parse(fs.readFileSync(path.join(DATA, "perfumes.json"), "utf8"));

// payload جستجو: ۱۵ نتیجه‌ی اول به‌صوت {text, href}
const SEARCH_EVAL = '(function(){var r=Array.from(document.querySelectorAll("a")).filter(function(a){return (a.getAttribute("href")||"").indexOf("/perfume/")>=0;}).map(function(a){return {t:a.textContent.trim(),h:a.getAttribute("href")}}).filter(function(x){return x.t&&x.t.length>3;});return JSON.stringify(r.slice(0,15));})()';

// --- fetch تک‌URL با eval؛ نتیجه‌ی eval (JSON) را از stdout/stderr استخراج می‌کند ---
function fetchEval(url, evalJs, timeoutMs) {
  const r = spawnSync(OBSCURA, ["fetch", url, "--stealth", "--eval", evalJs, "--timeout", String(timeoutMs || 20000)],
    { encoding: "utf8", maxBuffer: 50 * 1024 * 1024, timeout: (timeoutMs || 20000) + 15000 });
  const combined = (r.stdout || "") + "\n" + (r.stderr || "");
  const lines = combined.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const s = lines[i].trim();
    if (s && (s[0] === "[" || s[0] === "{")) { try { return JSON.parse(s); } catch (e) {} }
  }
  return null;
}

function slug(s) { return (s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

// --- slug از href: "/perfume/Dior/Sauvage-31861.html" -> "dior-sauvage" ---
function hrefSlug(h) {
  let s = (h || "").replace(/^https?:\/\/[^/]+/, "").replace("/perfume/", "").replace(/\.html$/, "");
  s = s.replace(/-\d+$/, "").replace(/\//g, "-");
  return slug(s);
}

// --- بهترین تطبیق: اولویت با تطابق دقیق، سپس base/original، با جریمه‌ی flanker ---
function bestMatch(results, p) {
  const nameSlug = slug(p.name_en);
  const tokens = (p.name_en || "").toLowerCase().split(/\s+/).filter(t => t.length > 2);
  let best = null, bestScore = -1;
  for (const r of results) {
    const rslug = hrefSlug(r.h || "");
    const txt = ((r.t || "") + " " + (r.h || "")).toLowerCase();
    let score = 0;
    if (rslug === nameSlug) score += 60;                       // تطابق دقیق
    else if (nameSlug.startsWith(rslug + "-")) score += 25;    // result = base/original
    else if (rslug.startsWith(nameSlug + "-")) score -= 8;     // result = flanker (جریمه)
    for (const t of tokens) if (txt.includes(t)) score += 1;   // هم‌پوشانی توکن
    if (p.year && txt.includes(String(p.year))) score += 15;   // تطابق سال
    if (score > bestScore) { bestScore = score; best = r; }
  }
  if (bestScore < 4) return null;  // حداقل اطمینان
  return best;
}

function main() {
  console.log("Phase 1: resolve URLs for " + perfumes.length + " perfumes (obscura fetch)");
  const mapFile = path.join(DATA, "fragrantica-url-map.json");
  const urlMap = {};
  if (fs.existsSync(mapFile)) { try { Object.assign(urlMap, JSON.parse(fs.readFileSync(mapFile, "utf8"))); } catch (e) {} }
  let resolved = Object.keys(urlMap).length;

  for (let i = 0; i < perfumes.length; i++) {
    const p = perfumes[i];
    if (urlMap[p.id]) continue;
    const url = "https://www.fragrantica.com/search/?query=" + encodeURIComponent(p.name_en);
    const arr = fetchEval(url, SEARCH_EVAL, 20000);
    if (!arr) { console.log("  [" + (i + 1) + "/" + perfumes.length + "] FAIL " + p.id); continue; }
    const m = bestMatch(arr, p);
    if (m) {
      urlMap[p.id] = "https://www.fragrantica.com" + m.h; resolved++;
      console.log("  [" + (i + 1) + "/" + perfumes.length + "] OK   " + p.id + " -> " + m.h);
    } else {
      console.log("  [" + (i + 1) + "/" + perfumes.length + "] NOMATCH " + p.id + " (results:" + arr.length + ")");
    }
    if (i % 5 === 0) fs.writeFileSync(mapFile, JSON.stringify(urlMap, null, 2));
  }
  fs.writeFileSync(mapFile, JSON.stringify(urlMap, null, 2));
  console.log("\nresolved " + resolved + "/" + perfumes.length + " -> " + mapFile);
}
main();
