/* ============================================================
 * Dida AI — Fragrantica Extraction (curl-based + markdown fallback)
 * استخراج عکس اصلی + نت‌ها + توضیحات از صفحات عطر Fragrantica.
 *
 * مسیر اصلی: curl (سریع، تمیز، عبور از Cloudflare با cookie jar).
 * fallback: اگر نت‌ها در HTML استاتیک نبودند (JS-rendered)، از obscura --dump markdown
 *   (رندرشده، تمیز) استفاده می‌شود.
 *
 * ورودی:  download/data/fragrantica-url-map.json
 * خروجی: download/data/fragrantica-extract.json + download/images/perfumes/*
 * ============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = "/home/z/my-project";
const DATA = path.join(ROOT, "download/data");
const IMG_DIR = path.join(ROOT, "download/images/perfumes");
const OBSCURA = "/tmp/obscura-bin/obscura";
const perfumes = JSON.parse(fs.readFileSync(path.join(DATA, "perfumes.json"), "utf8"));
const urlMap = JSON.parse(fs.readFileSync(path.join(DATA, "fragrantica-url-map.json"), "utf8"));
const COOKIES = "/tmp/frag.cookies";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

function curlHtml(url) {
  try {
    return execFileSync("curl", ["-s", "-m", "25", "-A", UA, "-b", COOKIES, "-c", COOKIES, "-H", "Accept-Language: en-US,en;q=0.9", url],
      { encoding: "utf8", maxBuffer: 20 * 1024 * 1024, timeout: 30000 });
  } catch (e) { return ""; }
}
function fetchMarkdown(url) {
  try {
    return execFileSync(OBSCURA, ["fetch", url, "--stealth", "--dump", "markdown", "--timeout", "30000"],
      { encoding: "utf8", maxBuffer: 50 * 1024 * 1024, timeout: 45000 });
  } catch (e) { return ""; }
}
function stripTags(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/&amp;/gi, "&").replace(/&[a-z]+;/gi, " ").replace(/\s+/g, " ").trim();
}
function mdToText(md) {
  return md.replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s*/gm, " ").replace(/\s+/g, " ").trim();
}

// --- parse کارت‌های نت از markdown بر اساس هدینگ (مستقیم‌ترین منبع) ---
function notesFromMarkdown(md) {
  const section = (label) => {
    const re = new RegExp("#{1,6}\\s*" + label + "[\\s\\S]*?(?=#{1,6}\\s*(?:Top|Middle|Heart|Base) Notes|$)", "i");
    const m = md.match(re);
    if (!m) return [];
    const cardRe = /!\[[^\]]*\]\([^)]*\)\s*([^\]]+?)\]\([^)]*\/notes\//g;
    const out = []; let mm;
    while ((mm = cardRe.exec(m[0]))) { const nm = mm[1].trim(); if (nm) out.push(nm); }
    return out;
  };
  return { top: section("Top Notes"), heart: section("Middle Notes").concat(section("Heart Notes")), base: section("Base Notes") };
}

// --- استخراج فیلدها از متن تمیز (HTML یا markdown) ---
function extractFromText(text) {
  // بلوک توضیحات: از «[Name] by [Brand] is a/an ... fragrance for» تا «base notes are ....»
  // (هر دو فرمت «nose behind» و «created by» را پوشش می‌دهد)
  const dm = text.match(/([A-Z][^.]*? by [^.]+? is an? [^.]+? fragrance for \w+\.[\s\S]*?base notes are [^.]+\.)/);
  let desc = dm ? dm[1].replace(/\s+/g, " ").trim() : "";
  // fallback: حداقل جمله‌ی «is a...fragrance for» برای خانواده
  if (!desc) {
    const fm = text.match(/([A-Z][^.]*? by [^.]+? is an? [^.]+? fragrance for \w+\. [A-Z][^.]*? was launched in \d{4}\.)/);
    desc = fm ? fm[1].replace(/\s+/g, " ").trim() : "";
  }
  const rx = (re) => { const m = desc.match(re); return m ? m[1].trim() : ""; };
  const fam = rx(/is an? ([^.]+?) fragrance for/);
  const gender = rx(/fragrance for (\w+)/);
  const year = rx(/launched in (\d{4})/);
  const perfumer = rx(/nose behind this fragrance is ([^.]+)/) || rx(/was created by ([^.]+)/);
  const sp = (s) => s ? s.split(/,\s*|\s+and\s+/).map(x => x.trim()).filter(Boolean) : [];
  const top = sp(rx(/Top notes? (?:is|are) ([^;]+);/));
  const heart = sp(rx(/(?:middle|heart) notes are ([^;]+);/));
  const base = sp(rx(/base notes are ([^.]+)\./));
  return { description_en: desc, family: fam, gender, year, perfumer, top_notes: top, heart_notes: heart, base_notes: base };
}

function imageFromHtml(html, url) {
  const numId = (url.match(/-(\d+)\.html$/) || [, ""])[1];
  const imgs = html.match(/https:\/\/fimgs\.net\/mdimg\/perfume-thumbs\/[^"') ]+\.(?:webp|jpe?g|png)/gi) || [];
  if (numId) { const m = imgs.find(u => u.includes("375x500." + numId) && /\.webp$/i.test(u)) || imgs.find(u => u.includes("375x500." + numId)); if (m) return m; }
  return imgs.find(u => /dark-375x500/.test(u)) || imgs.find(u => /375x500/.test(u)) || imgs[0] || "";
}
function imageFromMarkdown(md, url) {
  const numId = (url.match(/-(\d+)\.html$/) || [, ""])[1];
  const imgs = md.match(/https:\/\/fimgs\.net\/mdimg\/perfume-thumbs\/[^)"]+\.(?:webp|jpe?g|png)/gi) || [];
  if (numId) { const m = imgs.find(u => u.includes("375x500." + numId)); if (m) return m; }
  return imgs.find(u => /375x500/.test(u)) || imgs[0] || "";
}

async function main() {
  console.log("warmup: fresh Cloudflare cookie...");
  curlHtml("https://www.fragrantica.com/");
  const ids = perfumes.filter(p => urlMap[p.id]).map(p => p.id);
  console.log("curl-based extract: " + ids.length + " perfumes");
  const extracts = [];
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i], url = urlMap[id];
    const html = curlHtml(url);
    let e = {};
    if (html && html.length > 5000 && !/just a moment/i.test(html)) {
      e = extractFromText(stripTags(html));
      e.image_url = imageFromHtml(html, url);
    }
    // fallback: markdown برای صفحاتی که نت‌ها در HTML نیستند (کارت‌های نت JS-rendered)
    if ((!e.top_notes || !e.top_notes.length) && !(e.heart_notes && e.heart_notes.length)) {
      console.log("  [md-fallback] " + id);
      const md = fetchMarkdown(url);
      if (md) {
        const me = extractFromText(mdToText(md));   // توضیحات/خانواده/سال/عطار
        const nc = notesFromMarkdown(md);            // کارت‌های نت (مستقیم‌ترین منبع)
        if (nc.top.length || nc.heart.length || nc.base.length) {
          e.top_notes = nc.top; e.heart_notes = nc.heart; e.base_notes = nc.base;
        } else if (me.top_notes.length) {
          e.top_notes = me.top_notes; e.heart_notes = me.heart_notes; e.base_notes = me.base_notes;
        }
        if (!e.description_en && me.description_en) e.description_en = me.description_en;
        if (!e.family && me.family) e.family = me.family;
        if (!e.gender && me.gender) e.gender = me.gender;
        if (!e.year && me.year) e.year = me.year;
        if (!e.perfumer && me.perfumer) e.perfumer = me.perfumer;
        if (!e.image_url) e.image_url = imageFromMarkdown(md, url);
      }
    }
    e.id = id; e.fragrantica_url = url;
    if (!Array.isArray(e.top_notes)) e.top_notes = [];
    if (!Array.isArray(e.heart_notes)) e.heart_notes = [];
    if (!Array.isArray(e.base_notes)) e.base_notes = [];
    extracts.push(e);
    const nn = e.top_notes.length + e.heart_notes.length + e.base_notes.length;
    console.log("  [" + (i + 1) + "/" + ids.length + "] " + id.padEnd(20) + " notes:" + nn + " desc:" + (e.description_en ? "Y" : "N") + " img:" + (e.image_url ? "Y" : "N") + " fam:" + (e.family || "-"));
    if (i % 5 === 0) fs.writeFileSync(path.join(DATA, "fragrantica-extract.json"), JSON.stringify(extracts, null, 2));
  }
  fs.writeFileSync(path.join(DATA, "fragrantica-extract.json"), JSON.stringify(extracts, null, 2));

  // --- دانلود عکس اصلی محصول ---
  fs.mkdirSync(IMG_DIR, { recursive: true });
  let dlOk = 0;
  for (const e of extracts) {
    if (!e.image_url) continue;
    const ext = (e.image_url.match(/\.(webp|jpe?g|png)$/i) || [, "webp"])[1].toLowerCase();
    const dest = path.join(IMG_DIR, e.id + "." + ext);
    e.image_local = "images/perfumes/" + e.id + "." + ext; e.image_ext = ext;
    if (fs.existsSync(dest) && fs.statSync(dest).size > 500) { dlOk++; continue; }
    try {
      const res = await fetch(e.image_url, { headers: { Referer: "https://www.fragrantica.com/" } });
      if (res.ok) { const buf = Buffer.from(await res.arrayBuffer()); if (buf.length > 500) { fs.writeFileSync(dest, buf); dlOk++; } }
    } catch (err) { console.log("  img err " + e.id); }
  }
  console.log("images: " + dlOk);
  fs.writeFileSync(path.join(DATA, "fragrantica-extract.json"), JSON.stringify(extracts, null, 2));

  console.log("\n=== SUMMARY ===");
  let ok = 0;
  extracts.forEach(e => {
    const nn = e.top_notes.length + e.heart_notes.length + e.base_notes.length;
    const good = e.image_url && nn > 0 && e.description_en;
    if (good) ok++;
    console.log("  [" + (good ? "OK" : "..") + "] " + e.id.padEnd(20) + " img:" + (e.image_url ? "Y" : "N") + " notes:" + nn + " fam:" + (e.family || "-"));
  });
  console.log("\nOK: " + ok + "/" + extracts.length);
}
main().catch(e => { console.error("FATAL:", e); process.exit(1); });
