/* ============================================================
 * Dida AI — Catalog/Browser page generator
 * تولید صفحه‌ی مرورگر کاتالوگ عطرها (تک‌فایلی، واکنش‌گرا، RTL فارسی).
 * داده‌ی perfumes.json + notes.json به‌صورت JSON درون HTML embed می‌شود
 * تا صفحه بدون سرور و به‌صورت آفلاین کار کند.
 * خروجی: download/catalog.html
 * ============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const DATA = "/home/z/my-project/download/data";
const OUT = "/home/z/my-project/download/catalog.html";
const perfumes = JSON.parse(fs.readFileSync(path.join(DATA, "perfumes.json"), "utf8"));
const notes = JSON.parse(fs.readFileSync(path.join(DATA, "notes.json"), "utf8"));

// نقشه‌ی ترجمه‌ی نت‌ها (case-insensitive)
const noteFa = {};
notes.forEach(n => { if (n.en) noteFa[n.en.toLowerCase()] = n.fa || ""; });

// داده‌ی минималь برای embed
const items = perfumes.map(p => ({
  id: p.id,
  name_en: p.name_en || "",
  name_fa: p.name_fa || "",
  brand: p.brand || "",
  family: p.family_en || p.olfactory_family || "",
  gender: p.gender || "",
  year: p.year || null,
  perfumer: p.perfumer || "",
  top: p.top_notes || [],
  heart: p.heart_notes || [],
  base: p.base_notes || [],
  desc_en: p.description_en || "",
  desc_fa: p.description_fa || "",
  img: p.image_local || p.image_url || "",
  url: p.fragrantica_url || ""
}));

const html = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dida AI — کاتالوگ عطرها</title>
<style>
:root{
  --bg:#0f1115; --card:#171a21; --card2:#1f242d; --txt:#e8eaf0; --muted:#9aa3b2;
  --accent:#c9a96a; --top:#6cb4a3; --heart:#d98cb0; --base:#b08968; --line:#2a2f3a;
}
*{box-sizing:border-box}
body{margin:0;font-family:"Vazirmatn","Segoe UI",Tahoma,sans-serif;background:var(--bg);color:var(--txt);line-height:1.7}
header{position:sticky;top:0;z-index:10;background:rgba(15,17,21,.92);backdrop-filter:blur(8px);border-bottom:1px solid var(--line);padding:14px clamp(12px,4vw,32px)}
.head-row{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:clamp(1.1rem,3vw,1.5rem)}
.brand .dot{width:10px;height:10px;border-radius:50%;background:var(--accent);box-shadow:0 0 12px var(--accent)}
.brand small{color:var(--muted);font-weight:400;font-size:.8rem}
.controls{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
input[type=search],select{background:var(--card2);border:1px solid var(--line);color:var(--txt);border-radius:10px;padding:10px 14px;font-size:.95rem;font-family:inherit;outline:none}
input[type=search]{flex:1;min-width:180px}
input[type=search]:focus,select:focus{border-color:var(--accent)}
select{cursor:pointer}
.count{color:var(--muted);font-size:.85rem}
main{padding:clamp(12px,4vw,32px)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:clamp(12px,2.5vw,22px)}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:hidden;display:flex;flex-direction:column;transition:transform .18s,border-color .18s}
.card:hover{transform:translateY(-4px);border-color:var(--accent)}
.card .imgwrap{position:relative;aspect-ratio:3/4;background:var(--card2);display:flex;align-items:center;justify-content:center}
.card img{max-width:100%;max-height:100%;object-fit:contain}
.card .noimg{color:var(--muted);font-size:.8rem;text-align:center;padding:20px}
.badge{position:absolute;top:10px;right:10px;background:rgba(0,0,0,.6);color:var(--accent);font-size:.7rem;padding:4px 10px;border-radius:20px;backdrop-filter:blur(4px)}
.card .body{padding:14px 16px 18px;display:flex;flex-direction:column;gap:8px;flex:1}
.ttl{font-weight:700;font-size:1.05rem;line-height:1.4}
.ttl .fa{color:var(--muted);font-weight:400;font-size:.9rem;display:block}
.meta{display:flex;flex-wrap:wrap;gap:6px;font-size:.78rem;color:var(--muted)}
.meta span{background:var(--card2);padding:3px 9px;border-radius:6px}
.notes{display:flex;flex-direction:column;gap:6px;margin-top:4px}
.nrow{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.nrow .lbl{font-size:.7rem;font-weight:700;width:38px;flex-shrink:0;border-radius:4px;padding:2px 0;text-align:center}
.nrow.top .lbl{background:rgba(108,180,163,.18);color:var(--top)}
.nrow.heart .lbl{background:rgba(217,140,176,.18);color:var(--heart)}
.nrow.base .lbl{background:rgba(176,137,104,.18);color:var(--base)}
.chip{font-size:.72rem;background:var(--card2);padding:2px 8px;border-radius:10px;color:var(--txt);border:1px solid var(--line)}
.chip .fa{color:var(--muted);font-size:.68rem}
.desc{font-size:.82rem;color:var(--muted);margin-top:6px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.src{margin-top:auto;padding-top:8px}
.src a{color:var(--accent);font-size:.75rem;text-decoration:none;border:1px solid var(--line);padding:4px 10px;border-radius:8px}
.src a:hover{background:var(--card2)}
.empty{grid-column:1/-1;text-align:center;color:var(--muted);padding:60px 20px}
footer{text-align:center;color:var(--muted);font-size:.8rem;padding:30px 20px;border-top:1px solid var(--line);margin-top:20px}
footer a{color:var(--accent);text-decoration:none}
@media (max-width:560px){.grid{grid-template-columns:1fr}}
</style>
</head>
<body>
<header>
  <div class="head-row">
    <div class="brand"><span class="dot"></span> Dida AI <small>کاتالوگ عطرها — استخراج‌شده از Fragrantica</small></div>
    <div class="count" id="count"></div>
  </div>
  <div class="controls">
    <input type="search" id="q" placeholder="جستجو بر اساس نام، برند یا نت…" autocomplete="off">
    <select id="fam"><option value="">همه‌ی خانواده‌ها</option></select>
    <select id="gen"><option value="">همه‌ی جنسیت‌ها</option><option value="مردانه">مردانه</option><option value="زنانه">زنانه</option><option value="مشترک">مشترک</option></select>
  </div>
</header>
<main><div class="grid" id="grid"></div></main>
<footer>داده‌ی <b id="n"></b> عطر از Fragrantica با مرورگر اجنت <a href="https://github.com/h4ckf0r0day/obscura" target="_blank" rel="noopener">obscura</a> (stealth) + curl استخراج شده است. — <a href="dida-ai.html">دستیار هوشمند Dida ←</a></footer>
<script>
const PERFUMES = ${JSON.stringify(items)};
const NOTE_FA = ${JSON.stringify(noteFa)};
const fams = [...new Set(PERFUMES.map(p=>p.family).filter(Boolean))].sort();
const famSel = document.getElementById('fam');
fams.forEach(f=>{const o=document.createElement('option');o.value=f;o.textContent=f;famSel.appendChild(o);});
const grid=document.getElementById('grid'), count=document.getElementById('count');
document.getElementById('n').textContent=PERFUMES.length;
function chip(n){const fa=NOTE_FA[(n||'').toLowerCase()];return '<span class="chip">'+esc(n)+(fa?' <span class="fa">'+esc(fa)+'</span>':'')+'</span>';}
function esc(s){return (s||'').replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));}
function render(){
  const q=(document.getElementById('q').value||'').toLowerCase().trim();
  const f=famSel.value, g=document.getElementById('gen').value;
  let arr=PERFUMES.filter(p=>{
    if(f && p.family!==f) return false;
    if(g && p.gender!==g) return false;
    if(!q) return true;
    const hay=(p.name_en+' '+p.name_fa+' '+p.brand+' '+p.family+' '+(p.top||[]).join(' ')+(p.heart||[]).join(' ')+(p.base||[]).join(' ')).toLowerCase();
    return hay.indexOf(q)>=0;
  });
  count.textContent=arr.length+' / '+PERFUMES.length+' عطر';
  if(!arr.length){grid.innerHTML='<div class="empty">نتیجه‌ای یافت نشد.</div>';return;}
  grid.innerHTML=arr.map(p=>{
    const notes=[['top','بالا',p.top],['heart','قلب',p.heart],['base','پایه',p.base]].filter(x=>x[2]&&x[2].length)
      .map(x=>'<div class="nrow '+x[0]+'"><span class="lbl">'+x[1]+'</span>'+x[2].map(chip).join('')+'</div>').join('');
    const desc=p.desc_fa||p.desc_en||'';
    return '<div class="card">'
      +'<div class="imgwrap">'+(p.img?'<img loading="lazy" src="'+esc(p.img)+'" alt="'+esc(p.name_en)+'">':'<div class="noimg">بدون عکس</div>')+(p.year?'<span class="badge">'+p.year+'</span>':'')+'</div>'
      +'<div class="body"><div class="ttl">'+esc(p.name_en)+(p.name_fa?'<span class="fa">'+esc(p.name_fa)+'</span>':'')+'</div>'
      +'<div class="meta"><span>'+esc(p.brand)+'</span>'+(p.family?'<span>'+esc(p.family)+'</span>':'')+(p.gender?'<span>'+esc(p.gender)+'</span>':'')+'</div>'
      +(notes?'<div class="notes">'+notes+'</div>':'')
      +(desc?'<div class="desc">'+esc(desc)+'</div>':'')
      +(p.url?'<div class="src"><a href="'+esc(p.url)+'" target="_blank" rel="noopener">صفحه‌ی Fragrantica ↗</a></div>':'')
      +'</div></div>';
  }).join('');
}
['q','fam','gen'].forEach(id=>document.getElementById(id).addEventListener('input',render));
render();
</script>
</body>
</html>`;

fs.writeFileSync(OUT, html);
console.log("catalog.html generated: " + OUT + " (" + items.length + " perfumes, " + Math.round(html.length / 1024) + " KB)");
