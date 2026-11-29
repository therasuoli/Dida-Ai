# Dida AI | دستیار هوشمند کشف و شناسایی عطر

> **شعار:** «دنیای رایحه‌ها، هوشمندتر از همیشه.»
> **توسعه، طراحی و ایده:** هادی رسولی

دستیار تخصصی کشف و شناسایی عطر مبتنی بر هوش مصنوعی **Google Gemini** — چت‌بات، شناسایی از تصویر، اکسپلور هوشمند و **موتور تشابه عطرها** با الگوریتم وزن‌دار.

## ساختار مخزن

```
.
├── download/        ← پروژه‌ی اصلی (برنامه + Backend + داده + Collector)
│   ├── dida-ai.html      برنامه سمت‌کاربر (self-contained)
│   ├── server.js         پروکسی Backend (نگه‌دارنده‌ی کلید Gemini)
│   ├── package.json      وابستگی‌ها
│   ├── .env.example      الگوی متغیرها
│   ├── data/             پایگاه داده JSON
│   ├── collector/        Dida AI Data Collector
│   ├── .github/workflows/  زمان‌بندی روزانه GitHub Actions
│   └── README.md         راهنمای کامل نصب و استقرار ⬅
└── scripts/         ← اسکریپت‌های تست و ابزار
    ├── test_dida.js      تست موتور تشابه و اکسپلور
    ├── export_db.js      صادرکردن داده به JSON
    ├── audit.js          ممیزی محتوای رندرشده
    └── visual_check.js   بررسی بصری (Playwright)
```

**راهنمای کامل نصب (ویندوز/سرور)، امنیت کلید Gemini، GitHub Actions و محدودیت‌ها در [`download/README.md`](download/README.md).**

## شروع سریع

```bash
cd download
npm install
cp .env.example .env      # کلید GEMINI_API_KEY را وارد کنید
npm start                 # http://localhost:8787
```

## تست

```bash
node scripts/test_dida.js     # موتور تشابه + اکسپلور
```

---

**Dida AI © 2026 — توسعه: هادی رسولی**
