# To'g'rivoyTV Telegram Boti (Karta + Chek orqali to'lov)

**To'g'rivoyTV** o'zbek animatsiya kanali uchun Node.js (`v24.21.0`) va **Telegraf v4+** asosida yaratilgan, **plastik karta + chek yuborish** orqali to'lov qabul qiladigan rasmiy Telegram bot.

## Asosiy imkoniyatlar

- **Majburiy kanal obunasi**: `/start` orqali kirganda kanalga obunani tekshiradi.
- **Pullik kurslar va chek tasdiqlash (`payments.js`)**:
  - Foydalanuvchi kursni tanlab **«💳 Sotib olish»** tugmasini bosganda, karta raqami (`CARD_NUMBER`) va egasi (`CARD_HOLDER`) ko'rsatiladi.
  - Foydalanuvchi to'lov chekini (skrinshot yoki PDF) botga yuboradi.
  - Chek darhol adminning shaxsiy chatiga **«✅ Tasdiqlash»** / **«❌ Rad etish»** tugmalari bilan boradi.
  - Admin tasdiqlashi bilan kurs materiali foydalanuvchiga avtomatik yuboriladi va **«🛍 Xaridlarim»** bo'limida saqlanadi.
- **Keyingi video mavzusi (Poll)** va **G'oya yuborish**.
- **Admin paneli (`/admin`)**: Statistika, Broadcast (50ms rate-limit, fon rejimida), pullik mahsulotlar CRUD, ovoz berishni yangilash.

## Texnologiyalar

- **Node.js 24+**, **Telegraf v4**
- **MongoDB** (Atlas) — foydalanuvchilar, mahsulotlar, buyurtmalar, g'oyalar va so'rovnoma shu yerda saqlanadi
- **HTTP server** (`/` va `/health`) — Render.com portni tekshirishi uchun

## Lokal ishga tushirish

1. Kutubxonalarni o'rnating:
   ```bash
   npm install
   ```

2. `.env.example` dan `.env` faylini yarating va to'ldiring:
   - `BOT_TOKEN` — [@BotFather](https://t.me/BotFather) dan olingan token
   - `CHANNEL_USERNAME` — Masalan `@togrivoytv`
   - `ADMIN_ID` — Admin Telegram ID raqami
   - `CARD_NUMBER` / `CARD_HOLDER` — To'lov kartasi ma'lumotlari
   - `MONGODB_URI` — MongoDB Atlas ulanish manzili
   - `MONGODB_DB_NAME` — (ixtiyoriy) baza nomi, standart `togrivoytv`
   - `PORT` — (ixtiyoriy) standart `3000`

3. Botni kanalga **Admin** qiling va ishga tushiring:
   ```bash
   npm start
   ```

## MongoDB Atlas sozlash

1. [cloud.mongodb.com](https://cloud.mongodb.com) da bepul (M0) klaster yarating.
2. **Database Access** bo'limida login/parolli foydalanuvchi yarating.
3. **Network Access** bo'limida `0.0.0.0/0` ni qo'shing (Render'ning IP manzili o'zgarib turadi).
4. **Connect → Drivers** dan ulanish manzilini olib, `MONGODB_URI` ga qo'ying (parolni almashtirishni unutmang; maxsus belgilar bo'lsa URL-encode qiling).

Kolleksiyalar (`users`, `products`, `orders`, `ideas`, `settings`) va indekslar bot birinchi ishga tushganda avtomatik yaratiladi.

## Render.com ga joylash

1. Loyihani GitHub'ga yuklang (`.env` yuklanmaydi — `.gitignore` da bor).
2. Render'da **New → Web Service** (yoki **Blueprint** — `render.yaml` tayyor) tanlang.
3. Sozlamalar: Build Command `npm install`, Start Command `npm start`, Health Check Path `/health`.
4. **Environment** bo'limiga `.env.example` dagi o'zgaruvchilarni kiriting (`PORT` ni kiritish shart emas — Render o'zi beradi).
5. Bepul reja 15 daqiqa so'rovsiz qolsa uxlab qoladi. Buning oldini olish uchun [UptimeRobot](https://uptimerobot.com) orqali `https://<servis-nomi>.onrender.com/health` manzilini har 5 daqiqada tekshirtiring (yoki `SELF_PING=true` qiling).
