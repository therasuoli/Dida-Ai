/* Dida AI — resolve NOMATCH perfumes with refined queries + auto-pick */
"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const ROOT = "/home/z/my-project";
const DATA = path.join(ROOT, "download/data");
const OBSCURA = "/tmp/obscura-bin/obscura";
const perfumes = JSON.parse(fs.readFileSync(path.join(DATA, "perfumes.json"), "utf8"));
const mapFile = path.join(DATA, "fragrantica-url-map.json");
const urlMap = JSON.parse(fs.readFileSync(mapFile, "utf8"));

const SEARCH_EVAL = '(function(){var r=Array.from(document.querySelectorAll("a")).filter(function(a){return (a.getAttribute("href")||"").indexOf("/perfume/")>=0;}).map(function(a){return {t:a.textContent.trim(),h:a.getAttribute("href")}}).filter(function(x){return x.t&&x.t.length>3;});return JSON.stringify(r.slice(0,15));})()';

function fetchEval(url, evalJs, t) {
  const r = spawnSync(OBSCURA, ["fetch", url, "--stealth", "--eval", evalJs, "--timeout", String(t || 20000)],
    { encoding: "utf8", maxBuffer: 50 * 1024 * 1024, timeout: (t || 20000) + 15000 });
  const c = (r.stdout || "") + "\n" + (r.stderr || "");
  const lines = c.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) { const s = lines[i].trim(); if (s && (s[0] === "[" || s[0] === "{")) { try { return JSON.parse(s); } catch (e) {} } }
  return null;
}
function slug(s) { return (s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
function hrefSlug(h) { let s = (h || "").replace(/^https?:\/\/[^/]+/, "").replace("/perfume/", "").replace(/\.html$/, ""); s = s.replace(/-\d+$/, "").replace(/\//g, "-"); return slug(s); }
function bestMatch(results, p) {
  const nameSlug = slug(p.name_en); const tokens = (p.name_en || "").toLowerCase().split(/\s+/).filter(t => t.length > 2);
  let best = null, bs = -1;
  for (const r of results) {
    const rslug = hrefSlug(r.h || ""); const txt = ((r.t || "") + " " + (r.h || "")).toLowerCase();
    let sc = 0;
    if (rslug === nameSlug) sc += 60;
    else if (nameSlug.startsWith(rslug + "-")) sc += 25;
    else if (rslug.startsWith(nameSlug + "-")) sc -= 8;
    for (const t of tokens) if (txt.includes(t)) sc += 1;
    if (p.year && txt.includes(String(p.year))) sc += 15;
    if (sc > bs) { bs = sc; best = r; }
  }
  return { best, score: bs };
}

// کوئری اصلاح‌شده برای عطرهای NOMATCH
const queries = {
  "adg": "Acqua di Gio",
  "jpg-lemale": "Le Male Gaultier",
  "mugler-angel": "Angel Mugler",
  "mb-legend": "Montblanc Legend",
  "bvlgari-aqva": "Bvlgari Aqva"
};

(async function main() {
  for (const id of Object.keys(queries)) {
    const p = perfumes.find(x => x.id === id);
    const url = "https://www.fragrantica.com/search/?query=" + encodeURIComponent(queries[id]);
    const arr = fetchEval(url, SEARCH_EVAL, 20000) || [];
    const { best, score } = bestMatch(arr, p);
    console.log("\n=== " + id + " | name: " + p.name_en + " | year: " + p.year + " | query: " + queries[id] + " ===");
    arr.slice(0, 6).forEach(r => console.log("   [" + (best && r.h === best.h ? "PICK" : "   ") + "] " + (r.t || "").slice(0,42) + " | " + r.h));
    if (best && score >= 2) { urlMap[id] = "https://www.fragrantica.com" + best.h; console.log("   -> picked (score " + score + "): " + best.h); }
    else console.log("   -> no confident pick (score " + score + ")");
  }
  fs.writeFileSync(mapFile, JSON.stringify(urlMap, null, 2));
  console.log("\nresolved total: " + Object.keys(urlMap).length + "/42 -> " + mapFile);
})();
