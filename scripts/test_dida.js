// Smoke test for Dida AI core logic (DB + similarity engine + explore parser)
const fs = require("fs");
const html = fs.readFileSync("/home/z/my-project/download/dida-ai.html","utf8");
const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// Minimal browser stubs
global.document = {
  getElementById: () => ({value:"",innerHTML:"",classList:{add(){},remove(){},toggle(){}},addEventListener(){},appendChild(){},style:{},children:[],scrollTop:0,scrollHeight:0,textContent:""}),
  querySelector: () => ({value:"",innerHTML:"",classList:{add(){},remove(){},toggle(){}},addEventListener(){},style:{},children:[1],textContent:""}),
  querySelectorAll: () => [],
  createElement: () => ({classList:{add(){},remove(){},toggle(){}},addEventListener(){},appendChild(){},innerHTML:"",style:{}}),
  addEventListener: () => {}
};
global.localStorage = { _d:{}, getItem(k){return this._d[k]||null}, setItem(k,v){this._d[k]=v} };
global.window = { scrollTo(){}, addEventListener(){} };
global.navigator = { share(){}, clipboard:{writeText(){}} };
global.location = { href:"http://x/", hash:"" };

// Evaluate the script in this scope; expose declarations via globalThis
const jsTest = js + "\n;globalThis._dida = { PERFUMES, COUNTRIES, BRANDS, NOTE_FA, findPerfumeByName, pById, similarity, parseQuery, scoreExplore, faNote, notesLower, jaccard, familySim, seasonOf, uniq };";
eval(jsTest);
const { PERFUMES, COUNTRIES, BRANDS, NOTE_FA, findPerfumeByName, pById, similarity, parseQuery, scoreExplore, faNote, notesLower, uniq } = globalThis._dida;

// Tests
const failures = [];
function assert(cond, msg){ if(!cond) failures.push(msg); console.log((cond?"✓":"✗")+" "+msg); }

console.log("=== Database ===");
assert(typeof PERFUMES !== "undefined" && PERFUMES.length >= 40, "PERFUMES has >=40 entries (got "+(typeof PERFUMES!=="undefined"?PERFUMES.length:0)+")");
const ids = PERFUMES.map(p=>p.id);
assert(new Set(ids).size === ids.length, "All perfume IDs unique");
PERFUMES.forEach(p=>{
  assert(p.top && p.top.length>0 && p.heart && p.heart.length>0 && p.base && p.base.length>0, p.name+" has all 3 note tiers");
});

console.log("\n=== Similarity Engine ===");
const sau = findPerfumeByName("Dior Sauvage");
assert(!!sau, "Find Dior Sauvage");
const sauedt = pById("dior-sauvage-edt");
const sim1 = similarity(sau, sauedt);
assert(sim1.score > 90, "Dior Sauvage EDP vs EDT very similar (>90): got "+sim1.score);

const adg = pById("adg");
const sim2 = similarity(sau, adg);
assert(sim2.score < 50, "Dior Sauvage vs Acqua di Gio dissimilar (<50): got "+sim2.score);

const hac = pById("nishane-hacivat");
const ave = pById("creed-aventus");
const sim3 = similarity(ave, hac);
assert(sim3.score > 40, "Aventus vs Hacivat moderate-high similar (>40, same family + shared pineapple top): got "+sim3.score);
assert(sim3.common.length > 0, "Aventus vs Hacivat share common notes: "+sim3.common.join(","));

console.log("\n=== Similar search ===");
// Re-run similarity ranking
const ranked = PERFUMES.filter(p=>p.id!==sau.id).map(p=>({p,s:similarity(sau,p)})).sort((a,b)=>b.s.score-a.s.score).slice(0,5);
console.log("Top 5 similar to Dior Sauvage EDP:");
ranked.forEach(r=>console.log("  "+r.p.nameFa+" — "+r.s.score+"% | common: "+r.s.common.slice(0,4).join(",")));
assert(ranked[0].s.score > 70, "Top similar has high score: "+ranked[0].s.score);

console.log("\n=== Explore parser ===");
const intent = parseQuery("عطر خنک و تلخ برای تابستان مردانه");
assert(intent.gender === "مردانه", "Gender parsed مردانه: got "+intent.gender);
assert(intent.season === "summer", "Season parsed summer: got "+intent.season);
assert(intent.notes.length >= 2, "Notes parsed (خنک,تلخ): got "+intent.notes.map(n=>n.kw).join(","));

const intent2 = parseQuery("عطر زنانه شیرین و گرم برای زمستان با وانیل");
assert(intent2.gender === "زنانه", "Gender زنانه");
assert(intent2.season === "winter", "Season winter");
assert(intent2.notes.some(n=>n.kw==="وانیل"), "Note وانیل detected");

console.log("\n=== Explore scoring ===");
const scored = PERFUMES.map(p=>({p,m:scoreExplore(p,intent)})).sort((a,b)=>b.m-a.m).slice(0,3);
console.log("Top 3 for 'خنک تلخ تابستان مردانه':");
scored.forEach(r=>console.log("  "+r.p.nameFa+" ("+r.p.gender+", "+r.p.family+") — "+r.m+"%"));

console.log("\n=== Notes glossary ===");
assert(faNote("bergamot") === "برگاموت", "bergamot -> برگاموت");
assert(faNote("vanilla") === "وانیل", "vanilla -> وانیل");
assert(faNote("unknownnote") === "unknownnote", "unknown note passes through");

console.log("\n=== RESULT ===");
if(failures.length){ console.log("FAILURES: "+failures.length); failures.forEach(f=>console.log("  - "+f)); process.exit(1); }
else console.log("ALL TESTS PASSED ✓");
