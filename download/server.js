/* ============================================================
 * Dida AI — Backend Proxy (Gemini API gateway)
 * توسعه: هادی رسولی
 *
 * این سرور کلید Gemini API را در سمت سرور نگه می‌دارد و سه
 * اندپوینت فراهم می‌کند: chat (با grounding داده واقعی)،
 * vision (تحلیل تصویر عطر) و explore (تحلیل زبان طبیعی).
 * کلید API هرگز به سمت کاربر نمی‌رود.
 * ============================================================ */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");

// @google/genai SDK (نسخه جدید). نصب: npm install @google/genai
let GoogleGenAI = null;
try { GoogleGenAI = require("@google/genai").GoogleGenAI; }
catch (e) {
  console.error("[Dida] پکیج @google/genai نصب نیست. اجرا: npm install @google/genai");
}

const PORT = process.env.PORT || 8787;
const API_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
const MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";
const VISION_MODEL = process.env.GEMINI_VISION_MODEL || "gemini-flash-latest";
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

const HTML_FILE = path.join(__dirname, "dida-ai.html");

// --- Rate limiting (in-memory, per IP) ---
const reqLog = new Map();
const WINDOW_MS = 60_000, MAX_REQ = 30;
function rateLimited(ip){
  const now = Date.now();
  const arr = (reqLog.get(ip)||[]).filter(t=>now-t<WINDOW_MS);
  arr.push(now); reqLog.set(ip,arr);
  return arr.length > MAX_REQ;
}

// --- AI client ---
let ai = null;
function getAI(){
  if(!GoogleGenAI) return null;
  if(!API_KEY){ console.warn("[Dida] GEMINI_API_KEY تنظیم نشده — حالت آفلاین"); return null; }
  if(!ai) ai = new GoogleGenAI({ apiKey: API_KEY });
  return ai;
}

// --- Helpers ---
function readBody(req){
  return new Promise((resolve,reject)=>{
    let data=""; let size=0;
    req.on("data",c=>{ size+=c.length; if(size>15*1024*1024){req.destroy();reject(new Error("payload too large"));return} data+=c });
    req.on("end",()=>resolve(data));
    req.on("error",reject);
  });
}
function send(res, code, obj, headers={}){
  const body = typeof obj==="string"?obj:JSON.stringify(obj);
  res.writeHead(code, Object.assign({"Content-Type":"application/json; charset=utf-8","Access-Control-Allow-Origin":ALLOWED_ORIGIN,"Access-Control-Allow-Headers":"Content-Type","Access-Control-Allow-Methods":"GET,POST,OPTIONS"}, headers));
  res.end(body);
}
function serveStatic(req,res){
  if(req.url==="/" || req.url==="/index.html"){
    fs.readFile(HTML_FILE,(err,buf)=>{
      if(err){ send(res,404,{error:"dida-ai.html not found"}); return; }
      res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-cache"});
      res.end(buf);
    });
    return true;
  }
  return false;
}

// --- System prompts (Persian, grounded) ---
const CHAT_SYSTEM = `تو «Dida» هستی، دستیار هوشمند تخصصی عطر به زبان فارسی (RTL).
قوانین:
- فقط و فقط بر اساس «داده واقعی پایگاه داده» که در context به تو داده می‌شود پاسخ بده.
- هرگز قیمت، ماندگاری دقیق ساعتی، یا مشخصات فabricated نساز. اگر اطلاعاتی در context نیست، بگو که در پایگاه داده موجود نیست.
- پاسخ‌ها را کوتاه، دوستانه و حرفه‌ای بنویس (۲ تا ۵ جمله).
- هنگام پیشنهاد عطر، نام فارسی و برند را ذکر کن و دلیل کوتاهی بیاور.
- اگر کاربر مقایسه خواست، تفاوت‌های کلیدی نت‌ها را بیان کن.
- خروجی را به صورت متن ساده فارسی بده (بدون markdown سنگین). می‌توانی از بولت (•) استفاده کنتی.`;

const VISION_PROMPT = `تو یک متخصص شناسایی عطر هستی. تصویر داده‌شده را تحلیل کن و اطلاعات زیر را به صورت JSON استخراج کن:
- name: نام دقیق عطر (انگلیسی) یا null
- brand: نام برند سازنده یا null
- model: نسخه/مدیل (مثلاً EDP, EDT, Parfum, Intense) یا null
- concentration: غلظت (EDT/EDP/Parfum/Eau Fraiche) یا null
- gender: مردانه/زنانه/مشترک یا null
- confidence: عدد ۰ تا ۱۰۰ بر اساس وضوح تصویر و قابل‌مشاهده‌بودن نام برند
- notes_seen: آرایه‌ای از نت‌ها یا کلمات قابل‌خواندن روی بسته
- authenticity_hints: توضیح کوتاه فارسی درباره نشانه‌های قابل مشاهده (بدون ادعای قطعی اصالت)
فقط JSON برگردان، بدون متن اضافه. اگر تصویر عطر نیست، {"name":null,"brand":null,"confidence":0} برگردان.`;

const EXPLORE_PROMPT = `تحلیلگر درخواست عطر. درخواست کاربر را به JSON با کلیدهای زیر تبدیل کن:
- gender: مردانه|زنانه|مشترک|null
- season: spring|summer|autumn|winter|null
- families: آرایه از خانواده‌های بویایی (فونر، شیپر، آبی، گل‌دار، چوبی، شرقی، کهربایی، آروماتیک، مرکباتی)
- notes: آرایه از نت‌های موردنظر (انگلیسی، مثلاً vanilla, oud, bergamot)
- occasion: رسمی|مهمانی|روزمره|null
- budget: low|high|null
فقط JSON، بدون توضیح.`;

// --- Gemini call helpers ---
async function genText(prompt, { model=MODEL, json=false }={}){
  const client = getAI(); if(!client) throw new Error("AI unavailable (no API key)");
  const cfg = { model, contents: prompt };
  if(json){ cfg.config = { responseMimeType: "application/json" }; }
  const resp = await client.models.generateContent(cfg);
  return resp.text || "";
}

async function handleChat(req,res, body){
  let { message, context, history } = {};
  try{ ({message, context, history}=JSON.parse(body||"{}")); }catch(e){ return send(res,400,{error:"invalid json"}); }
  if(!message) return send(res,400,{error:"message required"});
  const ctx = context ? `\n\n[CONTEXT — داده واقعی پایگاه داده]\n${context}\n[پایان CONTEXT]\n` : "";
  const hist = Array.isArray(history) ? history.slice(-8).map(h=>`${h.role==="user"?"کاربر":"Dida"}: ${h.text}`).join("\n")+"\n" : "";
  const prompt = `${CHAT_SYSTEM}${ctx}\n\n${hist}کاربر: ${message}\nDida:`;
  try{
    const text = await genText(prompt);
    send(res,200,{ text, model:MODEL });
  }catch(e){
    console.error("[chat]", e.message);
    send(res,502,{ error:"gemini_failed", detail:e.message });
  }
}

async function handleVision(req,res, body){
  let { image } = {};
  try{ ({image}=JSON.parse(body||"{}")); }catch(e){ return send(res,400,{error:"invalid json"}); }
  if(!image || !image.startsWith("data:image")) return send(res,400,{error:"image data URL required"});
  const m = image.match(/^data:(image\/[a-zA-Z]+);base64,(.+)$/);
  if(!m) return send(res,400,{error:"bad data URL"});
  const client = getAI(); if(!client) return send(res,503,{error:"AI unavailable"});
  try{
    const resp = await client.models.generateContent({
      model: VISION_MODEL,
      contents: [{ role:"user", parts:[
        { inlineData: { mimeType: m[1], data: m[2] } },
        { text: VISION_PROMPT }
      ]}]
    });
    let txt = resp.text || "";
    txt = txt.replace(/```json|```/g,"").trim();
    let parsed = {};
    try{ parsed = JSON.parse(txt); }catch(e){ parsed = { raw: txt }; }
    send(res,200, parsed);
  }catch(e){
    console.error("[vision]", e.message);
    send(res,502,{ error:"gemini_vision_failed", detail:e.message });
  }
}

async function handleExplore(req,res, body){
  let { query } = {};
  try{ ({query}=JSON.parse(body||"{}")); }catch(e){ return send(res,400,{error:"invalid json"}); }
  if(!query) return send(res,400,{error:"query required"});
  try{
    const txt = await genText(EXPLORE_PROMPT+"\n\nدرخواست: "+query, { json:true });
    let parsed = {}; try{ parsed = JSON.parse(txt); }catch(e){ parsed = { raw: txt }; }
    send(res,200, parsed);
  }catch(e){
    send(res,502,{ error:"gemini_failed", detail:e.message });
  }
}

// --- Router ---
const server = http.createServer(async (req,res)=>{
  if(req.method==="OPTIONS"){ send(res,204,""); return; }
  const ip = (req.headers["x-forwarded-for"]||req.socket.remoteAddress||"").split(",")[0];
  if(["/api/chat","/api/vision","/api/explore"].includes(req.url) && rateLimited(ip)){
    return send(res,429,{error:"rate_limited"});
  }
  if(req.method==="GET" && (req.url==="/" || req.url==="/index.html")){
    serveStatic(req,res); return;
  }
  if(req.url==="/api/health"){
    send(res,200,{ ok:true, gemini: !!getAI(), model:MODEL, time:new Date().toISOString() }); return;
  }
  if(req.method==="POST" && req.url==="/api/chat"){ try{const b=await readBody(req);await handleChat(req,res,b)}catch(e){send(res,400,{error:e.message})} return; }
  if(req.method==="POST" && req.url==="/api/vision"){ try{const b=await readBody(req);await handleVision(req,res,b)}catch(e){send(res,400,{error:e.message})} return; }
  if(req.method==="POST" && req.url==="/api/explore"){ try{const b=await readBody(req);await handleExplore(req,res,b)}catch(e){send(res,400,{error:e.message})} return; }
  send(res,404,{error:"not found"});
});

server.listen(PORT, ()=>{
  console.log(`\n  Dida AI Backend Proxy`);
  console.log(`  -----------------------------`);
  console.log(`  سرور:        http://localhost:${PORT}`);
  console.log(`  کلید Gemini: ${API_KEY?"تنظیم‌شده ✓":"تنظیم نشده ✗ (فایل .env را بسازید)"}`);
  console.log(`  مدل:         ${MODEL}`);
  console.log(`  محدودیت:     ${MAX_REQ} درخواست/دقیقه/IP\n`);
});
