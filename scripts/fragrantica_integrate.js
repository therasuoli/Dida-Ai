/* ============================================================
 * Dida AI — Integrate Fragrantica extract into Dida data files
 * ادغام داده‌ی استخراج‌شده (عکس + نت + توضیح) در perfumes.json و notes.json.
 *
 * سیاست ادغام:
 *  - image_url / image_local / fragantica_url / description_en: همیشه اضافه می‌شوند.
 *  - نت‌ها: اگر Fragrantica نت داد، جایگزین می‌شود؛ وگرنه نت‌های curated کاتالوگ نگه داشته می‌شوند.
 *  - family_en / gender_en / year / perfumer: از Fragrantica (دقیق‌تر)؛ فیلدهای فارسی حفظ می‌شوند.
 *  - description_fa (فارسی curated) حفظ می‌شود.
 *  - notes.json: نت‌های جدید با fa="" اضافه می‌شوند (برای ترجمه‌ی بعدی).
 * ============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const DATA = "/home/z/my-project/download/data";
const perfumes = JSON.parse(fs.readFileSync(path.join(DATA, "perfumes.json"), "utf8"));
const notes = JSON.parse(fs.readFileSync(path.join(DATA, "notes.json"), "utf8"));
const extracts = JSON.parse(fs.readFileSync(path.join(DATA, "fragrantica-extract.json"), "utf8"));
const extractById = {};
extracts.forEach(e => { extractById[e.id] = e; });

// نقشه‌ی نت‌ها (case-insensitive) برای جلوگیری از تکرار
const notesMap = {};
notes.forEach(n => { notesMap[n.en.toLowerCase()] = { en: n.en, fa: n.fa || "" }; });

function ensureNote(name) {
  const key = (name || "").trim().toLowerCase();
  if (!key) return;
  if (!notesMap[key]) notesMap[key] = { en: name.trim(), fa: "" };
}

// نگاشت جنسیت Fragrantica → فارسی
function genderFa(g) {
  if (!g) return "";
  const s = g.toLowerCase();
  if (s.indexOf("women and men") >= 0 || s.indexOf("men and women") >= 0 || s === "unisex") return "مشترک";
  if (s.indexOf("women") >= 0) return "زنانه";
  if (s.indexOf("men") >= 0) return "مردانه";
  return "";
}

let updated = 0, notesReplaced = 0, newNotes = 0, imgAdded = 0;
const before = notes.length;

perfumes.forEach(p => {
  const e = extractById[p.id];
  if (!e) return;
  updated++;
  // عکس و لینک
  if (e.image_url) { p.image_url = e.image_url; imgAdded++; }
  if (e.image_local) p.image_local = e.image_local;
  p.fragrantica_url = e.fragrantica_url;
  p.source = "Fragrantica (obscura stealth + curl)";
  // توضیح انگلیسی (با حذف نویز پیشوند مثل «K ) » از hint جستجوی Ctrl+K)
  if (e.description_en) p.description_en = e.description_en.replace(/^[A-Z]\s*\)\s+/, "").replace(/^Ctrl\s*K\s*/i, "").trim();
  // خانواده/جنسیت/سال/عطار (فارسی + انگلیسی)
  if (e.family) p.family_en = e.family;
  if (e.gender) { p.gender_en = e.gender; const gf = genderFa(e.gender); if (gf) p.gender = gf; }
  if (e.year) p.year = parseInt(e.year, 10) || p.year;
  if (e.perfumer) p.perfumer = e.perfumer;
  // نت‌ها: اگر Fragrantica داد، جایگزین
  const hasNotes = (e.top_notes && e.top_notes.length) || (e.heart_notes && e.heart_notes.length) || (e.base_notes && e.base_notes.length);
  if (hasNotes) {
    p.top_notes = e.top_notes || [];
    p.heart_notes = e.heart_notes || [];
    p.base_notes = e.base_notes || [];
    notesReplaced++;
    p.top_notes.forEach(ensureNote);
    p.heart_notes.forEach(ensureNote);
    p.base_notes.forEach(ensureNote);
  }
  p.updated_at = new Date().toISOString();
});

// ذخیره‌ی notes.json (مرتب، بدون تکرار)
const newNotesArr = Object.values(notesMap).sort((a, b) => a.en.toLowerCase().localeCompare(b.en.toLowerCase()));
newNotes = newNotesArr.length - before;
fs.writeFileSync(path.join(DATA, "notes.json"), JSON.stringify(newNotesArr, null, 2));
// ذخیره‌ی perfumes.json
fs.writeFileSync(path.join(DATA, "perfumes.json"), JSON.stringify(perfumes, null, 2));

// به‌روزرسانی metadata + update-log
const meta = JSON.parse(fs.readFileSync(path.join(DATA, "metadata.json"), "utf8"));
meta.generated_at = new Date().toISOString();
meta.perfume_count = perfumes.length;
meta.note_count = newNotesArr.length;
meta.last_collector_run = new Date().toISOString();
meta.fragrantica_enriched = true;
meta.fragrantica_enriched_at = new Date().toISOString();
fs.writeFileSync(path.join(DATA, "metadata.json"), JSON.stringify(meta, null, 2));

const log = {
  last_run: new Date().toISOString(),
  status: "success",
  source: "Fragrantica (obscura stealth + curl extraction)",
  perfumes_updated: updated,
  images_added: imgAdded,
  notes_replaced_from_fragrantica: notesReplaced,
  new_notes_added: newNotes,
  total_notes: newNotesArr.length,
  total_perfumes: perfumes.length,
  notes: "غنی‌سازی از Fragrantica — عکس اصلی + نت‌ها + توضیحات انگلیسی برای " + updated + " عطر."
};
fs.writeFileSync(path.join(DATA, "update-log.json"), JSON.stringify(log, null, 2));

console.log("=== INTEGRATION COMPLETE ===");
console.log("  perfumes updated:      " + updated + "/" + perfumes.length);
console.log("  images added:          " + imgAdded);
console.log("  notes replaced (Frag): " + notesReplaced);
console.log("  new notes added:       " + newNotes + " (total " + newNotesArr.length + ")");
console.log("  files saved: perfumes.json, notes.json, metadata.json, update-log.json");
// نمونه
const s = perfumes.find(p => p.id === "creed-aventus");
if (s) {
  console.log("\n--- sample: creed-aventus ---");
  console.log("  image_local:", s.image_local);
  console.log("  family_en:", s.family_en, "| gender:", s.gender);
  console.log("  top_notes:", s.top_notes);
  console.log("  desc_en:", (s.description_en || "").slice(0, 120));
}
