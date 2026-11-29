# Dida AI | دستیار هوشمند کشف و شناسایی عطر

> **شعار:** «دنیای رایحه‌ها، هوشمندتر از همیشه.»
>
> **توسعه، طراحی و ایده:** هادی رسولی

Dida AI یک دستیار تخصصی کشف و شناسایی عطر مبتنی بر هوش مصنوعی **Google Gemini** است که با ترکیب **پایگاه داده واقعی عطرها** و تحلیل معنایی، کاربر را در دنیای رایحه‌ها راهنمایی می‌کند: چت‌بات تخصصی، شناسایی عطر از تصویر، اکسپلور هوشمند، و **موتور تشابه عطرها** با الگوریتم وزن‌دار.

---

## فهرست

1. [قابلیت‌ها](#قابلیت‌ها)
2. [معماری و ساختار فایل‌ها](#معماری-و-ساختار-فایل‌ها)
3. [نصب روی ویندوز](#نصب-روی-ویندوز)
4. [استقرار روی سرور (Linux)](#استقرار-روی-سرور-linux)
5. [کلید Gemini و امنیت](#کلید-gemini-و-امنیت)
6. [راه‌اندازی GitHub و زمان‌بندی روزانه](#راه‌اندازی-github-و-زمان‌بندی-روزانه)
7. [تست](#تست)
8. [محدودیت‌ها](#محدودیت‌ها)

---

## قابلیت‌ها

- **چت‌بات هوشمند Dida** — گفت‌وگوی طبیعی فارسی، پیشنهاد بر اساس سلیقه/فصل/موقعیت/بودجه، مقایسه و تحلیل نت‌ها. پاسخ‌ها از پایگاه داده واقعی استخراج و توسط Gemini عبارت‌بندی می‌شوند (grounding).
- **شناسایی عطر از تصویر (AI Scanner)** — آپلود یا عکس با دوربین، پیش‌نمایش، تحلیل با **Gemini Vision** و استخراج نام، برند، غلظت، جنسیت و نشانه‌های قابل‌مشاهده (بدون ادعای قطعی اصالت)، سپس تطبیق با پایگاه داده.
- **اکسپلور هوشمند (AI Explore)** — جست‌وجوی زبان طبیعی، تبدیل به فیلتر ساختاریافته، رتبه‌بندی درصد تطابق و فیلترهای پیشرفته.
- **موتور تشابه (Smart Similarity Engine)** — الگوریتم وزن‌دار: نت ابتدایی ۱۵٪ · نت میانی ۲۰٪ · نت پایه ۲۵٪ · خانواده بویایی و آکوردها ۲۵٪ · ساختار کلی ۱۵٪. **بدون محدودیت برند و کشور**، با ذخیره بازخورد کاربران.
- **مقایسه و علاقه‌مندی** — مقایسه کنار هم با نمایش نت‌های مشترک/متفاوت و درصد شباهت محاسبه‌شده.
- **رابط لوکس RTL** — طراحی AI Luxury، رنگ مشکی/طلایی، glassmorphism کنترل‌شده، Bottom Navigation موبایل، کاملاً ریسپانسیو.

---

## معماری و ساختار فایل‌ها

```
download/
├── dida-ai.html            ← برنامه اصلی (Static, self-contained): UI + منطق + پایگاه داده + موتور تشابه
├── server.js               ← پروکسی Backend (Node.js) — نگه‌دارنده‌ی کلید Gemini
├── package.json            ← وابستگی‌ها (@google/genai)
├── .env.example            ← الگوی متغیرهای محیطی
├── .gitignore
│
├── data/                   ← پایگاه داده JSON (ساختار مخزن GitHub)
│   ├── perfumes.json       (۴۲ عطر واقعی با نت‌های واقعی)
│   ├── brands.json         (۱۰ برند)
│   ├── countries.json      (۱۰ کشور)
│   ├── notes.json          (۱۳۶ نت با ترجمه فارسی)
│   ├── metadata.json
│   └── update-log.json
│
├── collector/
│   ├── collect.js          ← Dida AI Data Collector (به‌روزرسانی روزانه، اعتبارسنجی، حذف تکراری، ترجمه)
│   └── seed.json           ← الگوی ساختار داده برای رکوردهای جدید
│
└── .github/workflows/
    └── daily-update.yml    ← زمان‌بندی GitHub Actions (روزانه ساعت ۰۶:۳۰ تهران)
```

**جریان داده:** پایگاه داده واقعی (`data/`) منبع حقیقت است. Gemini نقش تحلیلگر و مترجم را ایفا می‌کند و هرگز مشخصات یا قیمت جعلی تولید نمی‌کند. کلید API فقط در `server.js` (سمت سرور) قرار دارد و هرگز در `dida-ai.html` یا سمت کاربر نیست.

---

## نصب روی ویندوز

### ۱. نصب Node.js
- از [nodejs.org](https://nodejs.org/) نسخه‌ی **LTS (≥ ۱۸)** را دانلود و نصب کنید.
- در CMD یا PowerShell بررسی کنید:
  ```powershell
  node -v
  npm -v
  ```

### ۲. دریافت پروژه
```powershell
git clone https://github.com/therasuoli/Dida-Ai.git
cd Dida-Ai/download
```

### ۳. نصب وابستگی‌ها
```powershell
npm install
```

### ۴. تنظیم کلید Gemini
یک کپی از `.env.example` به نام `.env` بسازید و کلید را وارد کنید:
```powershell
copy .env.example .env
```
سپس فایل `.env` را ویرایش کنید و `GEMINI_API_KEY=` را پر کنید (کلید از [Google AI Studio](https://aistudio.google.com/apikey) — باید با `AIzaSy` شروع شود).

### ۵. اجرا
```powershell
npm start
```
مرورگر را روی **http://localhost:8787** باز کنید. برنامه و Backend روی یک پورت سرو می‌شوند؛ تشخیص خودکار اتصال Gemini در نوار وضعیت چت نمایش داده می‌شود.

> **بدون Backend:** می‌توانید `dida-ai.html` را مستقیماً با دابل‌کلیک باز کنید. در این حالت چت/اسکنر/اکسپلور در **حالت محلی** روی پایگاه داده داخلی کار می‌کنند (بدون فراخوانی واقعی Gemini). برای اتصال واقعی، Backend لازم است.

---

## استقرار روی سرور (Linux)

### ۱. نصب Node و کلون
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs git
git clone https://github.com/therasuoli/Dida-Ai.git
cd Dida-Ai/download
npm install --omit=dev
```

### ۲. متغیرهای محیطی
```bash
cp .env.example .env
nano .env   # کلید GEMINI_API_KEY را وارد کنید
```
برای پروداکشن، `ALLOWED_ORIGIN` را به دامنه‌ی خود محدود کنید:
```
ALLOWED_ORIGIN=https://dida.example.com
```

### ۳. اجرای دائمی با PM2
```bash
sudo npm install -g pm2
pm2 start server.js --name dida-ai
pm2 save
pm2 startup    # طبق دستور ظاهرشده اجرا کنید
```

### ۴. Reverse Proxy با Nginx + HTTPS
```nginx
server {
    listen 80;
    server_name dida.example.com;

    location / {
        proxy_pass http://127.0.0.1:8787;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        client_max_body_size 16M;   # برای آپلود تصویر عطر
    }
}
```
سپس HTTPS با Certbot:
```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d dida.example.com
```

---

## کلید Gemini و امنیت

- کلید API **فقط** در متغیر محیطی `GEMINI_API_KEY` روی سرور قرار می‌گیرد و از طریق `server.js` استفاده می‌شود.
- **هرگز** کلید را در `dida-ai.html`، کد سمت کاربر، یا Git commit نکنید.
- فایل `.env` در `.gitignore` قرار دارد و commit نمی‌شود.
- محدودیت نرخ: ۳۰ درخواست در دقیقه به ازای هر IP (قابل تنظیم در `server.js`).
- اعتبارسنجی ورودی و مدیریت خطا در همه‌ی اندپوینت‌ها پیاده شده است.
- اگر کلیدی لو رفت، فوراً در Google AI Studio آن را **revoke** کنید.

---

## راه‌اندازی GitHub و زمان‌بندی روزانه

### Push اولیه به مخزن
در پوشه‌ی ریشه‌ی پروژه (محلی که `.git` در آن است):
```bash
git remote add origin https://github.com/therasuoli/Dida-Ai.git
git branch -M main
git push -u origin main
```
> اگر با خطای احراز هویت مواجه شدید، از یک **Personal Access Token** (با دسترسی `repo`) به‌جای پسورد استفاده کنید، یا GitHub CLI (`gh auth login`) را راه‌اندازی کنید.

### افزودن Secret برای GitHub Actions
در GitHub: مخزن → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**:
- نام: `GEMINI_API_KEY` — مقدار: کلید Gemini شما.
- (اختیاری) `DIDA_DATA_SOURCE`: URL منبع داده‌ی مجاز.

### زمان‌بندی روزانه
فایل `.github/workflows/daily-update.yml` هر روز ساعت **۰۳:۰۰ UTC (۰۶:۳۰ تهران)** اجرا می‌شود:
1. Collector را اجرا می‌کند (دریافت از منبع مجاز → حذف تکراری → اعتبارسنجی → ترجمه فارسی با Gemini).
2. فایل‌های `data/*.json` را به‌روز می‌کند.
3. تغییرات را commit و push می‌کند.

می‌توانید از تب **Actions** در GitHub آن را به‌صورت دستی (Run workflow) هم اجرا کنید.

---

## تست

اسکریپت‌های تست در پوشه‌ی `scripts/` (یک سطح بالاتر از `download/):

```bash
# تست موتور تشابه، پایگاه داده و اکسپلور
node ../scripts/test_dida.js

# صادرکردن پایگاه داده به data/*.json
node ../scripts/export_db.js
```

موارد تست‌شده:
- ✓ پایگاه داده ≥ ۴۰ عطر با تمام سطوح نت (ابتدایی/میانی/پایه)
- ✓ یکتایی شناسه‌ها
- ✓ موتور تشابه: شباهت بالای دو نسخه‌ی یکسان، تشابه پایین عطرهای نامرتبط
- ✓ تشابه Aventus ↔ Hacivat (هم‌خانواده + نت آناناس مشترک)
- ✓ تحلیلگر اکسپلور: تشخیص جنسیت/فصل/نت از زبان طبیعی فارسی
- ✓ واژه‌نامه‌ی ترجمه نت‌ها

---

## محدودیت‌ها (شفاف)

- **Fragrantica:** این سایت دسترسی خودکار را محدود می‌کند. Collector به‌جای scraping غیرمجاز یا دور زدن CAPTCHA، از **منابع مجاز** (API عمومی یا داده‌ی تغذیه‌شده در `collector/seed.json`) استفاده می‌کند. در صورت نبود منبع خارجی، داده‌ی محلی اعتبارسنجی‌شده به‌کار می‌رود.
- **تصاویر عطرها:** طبق مستر پرامپت، تصاویر حجیم در Git ذخیره نمی‌شوند؛ در `data/perfumes.json` فیلد `image_url` فعلاً `null` است و در UI از نمایشگر گرادیانی استفاده می‌شود. برای تصاویر واقعی، یک فضای ذخیره‌سازی مجاز (S3/OSS/CDN) پیکربندی و URL را در دیتابیس ثبت کنید.
- **PostgreSQL/Vector Search:** نسخه‌ی فعلی از پایگاه داده‌ی JSON داخلی + الگوریتم Jaccard وزن‌دار استفاده می‌کند. ساختار دیتابیس (طبق مستر پرامپت) برای مهاجرت به PostgreSQL با Full-Text Search و Vector Search آماده است؛ متغیرهای `DATABASE_URL` در `.env.example` پیش‌بینی شده‌اند.
- **اصالت عطر:** تشخیص اصالت قطعی از روی تصویر مقدور نیست؛ سیستم فقط نشانه‌های قابل‌مشاهده را گزارش می‌کند.

---

**Dida AI © 2026 — توسعه: هادی رسولی**
