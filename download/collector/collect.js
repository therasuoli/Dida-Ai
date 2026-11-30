/* ============================================================
 * Dida AI Data Collector
 * ماژول جمع‌آوری و به‌روزرسانی روزانه پایگاه داده عطر.
 * توسعه: هادی رسولی
 *
 * اصول اخلاقی و قانونی:
 *  - فقط از منابع مجاز (API عمومی، داده‌ی باز، یا مجوز صریح) استفاده می‌کند.
 *  - هرگز CAPTCHA را دور نمی‌زند، محدودیت‌های امنیتی را شکست نمی‌دهد
 *    و شرایط استفاده‌ی سایت‌ها را نقض نمی‌کند.
 *  - اگر منبعی دسترسی خودکار را محدود کرده باشد، از منبع جایگزین مجاز
 *    استفاده می‌شود یا رکورد به‌صورت دستی تغذیه می‌گردد.
 *  - تصاویر حجیم در Git ذخیره نمی‌شوند؛ فقط URL و متادیتا ثبت می‌شود.
 * ============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "data");
const SEED_FILE = path.join(__dirname, "seed.json");          // داده‌ی تغذیه دستی/مجاز
const ALLOWED_SOURCE = process.env.DIDA_DATA_SOURCE || "";     // URL منبع مجاز (اختیاری)

let GoogleGenAI = null;
try { GoogleGenAI = require("@google/genai").GoogleGenAI; } catch(e){}
const API_KEY = process.env.GEMINI_API_KEY || "";
const MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";

function load(name){ try{ return JSON.parse(fs.readFileSync(path.join(DATA_DIR,name),"utf8")) }catch(e){ return name==="perfumes.json"?[]:name==="update-log.json"?{}:[] } }
function save(name, obj){ fs.writeFileSync(path.join(DATA_DIR,name), JSON.stringify(obj,null,2),"utf8"); console.log("  ✓ "+name); }

// --- اعتبارسنجی رکورد ---
function validate(p){
  const req = ["id","name_en","brand","country","olfactory_family","top_notes","heart_notes","base_notes"];
  const missing = req.filter(k=>!p[k] || (Array.isArray(p[k]) && p[k].length===0));
  return { valid: missing.length===0, missing };
}

// --- شناسایی و حذف تکراری ---
function dedupe(perfumes){
  const seen = new Set(); const out=[]; let removed=0;
  for(const p of perfumes){
    const key = (p.name_en+"|"+p.brand).toLowerCase().trim();
    if(seen.has(key)){ removed++; continue; }
    seen.add(key); out.push(p);
  }
  return { out, removed };
}

// --- ترجمه توضیحات به فارسی با Gemini (در صورت داشتن کلید) ---
async function translateDescriptions(perfumes){
  if(!GoogleGenAI || !API_KEY){ console.log("  (Gemini موجود نیست — ترجمه رد شد)"); return perfumes; }
  const ai = new GoogleGenAI({ apiKey: API_KEY });
  let updated=0;
  for(const p of perfumes){
    if(p.description_fa && p.description_fa.length>10) continue;
    try{
      const prompt = `توضیح کوتاه (۱-۲ جمله) فارسی و روان برای عطر "${p.name_en}" از ${p.brand} با نت‌های ${[...p.top_notes,...p.heart_notes,...p.base_notes].join(", ")}. فقط متن فارسی.`;
      const resp = await ai.models.generateContent({ model:MODEL, contents:prompt });
      p.description_fa = (resp.text||"").trim(); p.updated_at = new Date().toISOString(); updated++;
    }catch(e){ console.log("  ترجمه ناموفق برای "+p.name_en+": "+e.message); }
  }
  console.log("  ترجمه‌شده: "+updated+" رکورد");
  return perfumes;
}

// --- دریافت از منبع مجاز (اختیاری) ---
async function fetchFromAllowedSource(){
  // این تابع نمونه است. در پروداکشن، API مجاز فرانت‌شده را اینجا پیاده کنید.
  // مثال: اگر منبعی JSON عمومی ارائه دهد، fetch کنید و به ساختار استاندارد تبدیل کنید.
  // هیچ‌گاه scraping غیرمجاز یا CAPTCHA bypass انجام ندهید.
  if(!ALLOWED_SOURCE){ console.log("  منبع خارجی تنظیم نشده (DIDA_DATA_SOURCE)"); return []; }
  console.log("  تلاش برای دریافت از منبع مجاز: "+ALLOWED_SOURCE);
  try{
    const res = await fetch(ALLOWED_SOURCE, { headers:{ "Accept":"application/json" } });
    if(!res.ok) throw new Error("HTTP "+res.status);
    const data = await res.json();
    // تبدیل به ساختار استاندارد (نمونه):
    return (Array.isArray(data)?data:[]).map(normalizeRecord).filter(Boolean);
  }catch(e){ console.log("  خطا در دریافت منبع: "+e.message+" — ادامه با داده‌ی محلی"); return []; }
}
function normalizeRecord(r){
  // نگاشت منبع دلخواه به ساختار استاندارد Dida
  if(!r || (!r.name && !r.name_en)) return null;
  return {
    id: (r.id||String(r.name_en||r.name).toLowerCase().replace(/[^a-z0-9]+/g,"-")).replace(/^|-$/g,""),
    name_en: r.name_en||r.name, name_fa: r.name_fa||"",
    brand: r.brand||r.brandName||"", brand_id: r.brand_id||"",
    country: r.country||"", country_name: r.country_name||"",
    year: r.year||null, perfumer: r.perfumer||"",
    concentration: r.concentration||r.conc||"", gender: r.gender||"",
    olfactory_family: r.olfactory_family||r.family||"",
    top_notes: r.top_notes||r.top||[], heart_notes: r.heart_notes||r.heart||[], base_notes: r.base_notes||r.base||[],
    description_fa: r.description_fa||r.desc||"", image_url: r.image_url||null,
    source: r.source||"allowed_source", retrieved_at: new Date().toISOString(), updated_at: new Date().toISOString()
  };
}

// --- اجرای اصلی ---
async function main(){
  console.log("Dida AI Data Collector — شروع");
  let perfumes = load("perfumes.json");
  console.log("  رکوردهای موجود: "+perfumes.length);

  // ۱. دریافت از منبع مجاز
  const fresh = await fetchFromAllowedSource();
  // ۲. ترکیب
  const combined = fresh.length ? [...perfumes, ...fresh] : perfumes;
  // ۳. حذف تکراری
  const { out, removed } = dedupe(combined);
  console.log("  تکراری حذف‌شده: "+removed);
  // ۴. اعتبارسنجی
  let incomplete=0; const validated=[];
  for(const p of out){
    const v = validate(p);
    if(v.valid) validated.push(p); else { incomplete++; console.log("  ناقص: "+(p.name_en||p.id)+" — MISSING: "+v.missing.join(",")); }
  }
  // ۵. ترجمه (در صورت داشتن کلید)
  const translated = await translateDescriptions(validated);
  // ۶. ذخیره
  save("perfumes.json", translated);
  // ۷. به‌روزرسانی log و metadata
  const log = {
    last_run: new Date().toISOString(),
    status: "success",
    added: fresh.length,
    updated: translated.filter(p=>p.updated_at && p.updated_at.startsWith(new Date().toISOString().slice(0,10))).length,
    duplicates_removed: removed,
    incomplete,
    total: translated.length,
    notes: fresh.length?("دریافت‌شده از منبع مجاز + داده‌ی محلی"):"فقط داده‌ی محلی — منبع خارجی تنظیم نشده"
  };
  save("update-log.json", log);
  const meta = load("metadata.json");
  meta.generated_at = new Date().toISOString();
  meta.perfume_count = translated.length;
  meta.last_collector_run = log.last_run;
  save("metadata.json", meta);
  console.log("پایان. کل: "+translated.length+" عطر، ناقص: "+incomplete);
}

main().catch(e=>{ console.error("خطای جمع‌آور:", e); process.exit(1); });
