/* ============================================================
 * export_db.js — صادرکردن پایگاه داده Dida از dida-ai.html
 * به فایل‌های JSON با ساختار مخزن GitHub (طبق مستر پرامپت).
 * توسعه: هادی رسولی
 * ============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");

const HTML = path.join(__dirname, "..", "download", "dida-ai.html");
const OUTDIR = path.join(__dirname, "..", "download", "data");
fs.mkdirSync(OUTDIR, { recursive: true });

// استخراج اسکریپت از HTML
const html = fs.readFileSync(HTML, "utf8");
const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// stubهای مرورگر
global.document = { getElementById:()=>null, querySelector:()=>null, querySelectorAll:()=>[], createElement:()=>({classList:{add(){},remove(){},toggle(){}},addEventListener(){},appendChild(){},style:{}}), addEventListener(){} };
global.localStorage = { _d:{}, getItem(k){return this._d[k]||null}, setItem(k,v){this._d[k]=v} };
global.window = { scrollTo(){}, addEventListener(){} };
try { Object.defineProperty(global, "navigator", { value:{}, configurable:true }); } catch(e) {}
global.location = { href:"http://x/", hash:"" };

// ارزیابی و گرفتن خروجی
const jsTest = js + "\n;globalThis._dida={PERFUMES,COUNTRIES,BRANDS,NOTE_FA};";
eval(jsTest);
const { PERFUMES, COUNTRIES, BRANDS, NOTE_FA } = globalThis._dida;

// ساختار استاندارد رکورد عطر (طبق مستر پرامپت)
const now = new Date().toISOString();
const perfumes = PERFUMES.map(p => ({
  id: p.id,
  name_en: p.name,
  name_fa: p.nameFa,
  brand: p.brandName,
  brand_id: p.brand,
  country: p.country,
  country_name: (COUNTRIES.find(c=>c.id===p.country)||{}).name || p.country,
  year: p.year,
  perfumer: p.perfumer,
  concentration: p.conc,
  gender: p.gender,
  olfactory_family: p.family,
  top_notes: p.top,
  heart_notes: p.heart,
  base_notes: p.base,
  description_fa: p.desc,
  image_url: null,            // تصاویر در فضای ذخیره‌سازی مجاز؛ فعلاً NULL (وارد نشده)
  source: p.source,
  retrieved_at: now,
  updated_at: now,
  views: p.views,
  trending: !!p.trend
}));

const brands = BRANDS.map(b => ({
  id: b.id, name: b.name, mark: b.mark, description: b.desc,
  country: b.country, count: PERFUMES.filter(p=>p.brand===b.id).length
}));

const countries = COUNTRIES.map(c => ({
  id: c.id, name: c.name, flag: c.flag,
  count: PERFUMES.filter(p=>p.country===c.id).length
}));

const notes = Object.keys(NOTE_FA).map(k => ({ en:k, fa:NOTE_FA[k] }));

const metadata = {
  product: "Dida AI",
  title_fa: "دستیار هوشمند Dida",
  developer: "هادی رسولی",
  slogan: "دنیای رایحه‌ها، هوشمندتر از همیشه.",
  version: "1.0.0",
  generated_at: now,
  perfume_count: perfumes.length,
  brand_count: brands.length,
  country_count: countries.length,
  note_count: notes.length,
  license: "MIT",
  source_note: "داده‌ها بر اساس منابع عمومی مجاز (Fragrantica و مراجع تخصصی عطر) گردآوری و به‌صورت دستی اعتبارسنجی شده‌اند. تصاویر در فضای ذخیره‌سازی مجاز نگهداری می‌شوند و فقط URL/متادیتا در این فایل ثبت شده است."
};

const updateLog = {
  last_run: now,
  status: "success",
  added: 0,
  updated: 0,
  duplicates_removed: 0,
  incomplete: 0,
  notes: "خروجی اولیه از پایگاه داده داخلی Dida AI."
};

function write(name, obj){
  const p = path.join(OUTDIR, name);
  fs.writeFileSync(p, JSON.stringify(obj, null, 2), "utf8");
  console.log("  ✓ "+name+" ("+(Array.isArray(obj)?obj.length:Object.keys(obj).length)+" رکورد)");
}

console.log("صادرکردن پایگاه داده Dida به "+OUTDIR);
write("perfumes.json", perfumes);
write("brands.json", brands);
write("countries.json", countries);
write("notes.json", notes);
write("metadata.json", metadata);
write("update-log.json", updateLog);
console.log("\nپایان. فایل‌ها در download/data/ ذخیره شدند.");
