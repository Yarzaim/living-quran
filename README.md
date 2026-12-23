# Living Quran & Seerah — Surah Ad-Duha (Chapter 93)

An ultra-minimalist, dark-mode, PWA-ready prototype built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **Lucide Icons**, and the official **Quran Foundation Content API v4**.

## Architecture & Data Separation

- **Live Quranic Data (Server-Side Only)**: Verses (`text_uthmani` + `text_indopak_nastaleeq`), translations (English, Urdu, Roman Urdu), chapter info / tafsir, and chapter recitation audio with millisecond timestamps (`timestampFrom`, `timestampTo`, `segments`) are fetched dynamically from `https://apis.quran.foundation/content/api/v4` (or `prelive`) via server-side OAuth2 Client Credentials (`https://oauth2.quran.foundation/oauth2/token`).
- **7-Day Server Cache**: Responses are cached server-side for 7 days (`s-maxage=604800, stale-while-revalidate=86400`), with automatic 3,600s token renewal, HTTP `401` token retry, and HTTP `429` exponential backoff. **Never commit fetched Quran API data into a public repository or static un-synced bundle.**
- **Local UI / Seerah Metadata**: Custom UI labels, mood tags (`Hope`, `Comfort`), 23-year timeline phases (`610 CE – 622 CE – 632 CE`), 30-second Story Card summary, and Makkah map coordinates live separately in `src/data/seerah-93.json`.

## Setup

1. Copy `.env.example` to `.env.local` (`.env.local` is gitignored and strictly server-side):

```bash
cp .env.example .env.local
```

2. Add your Quran Foundation credentials in `.env.local`:

```env
QF_CLIENT_ID=your_client_id_here
QF_CLIENT_SECRET=your_client_secret_here
QF_ENV=production
QF_CONTENT_SCOPES=content.quran.read
```

3. Install dependencies and run the dev server:

```bash
npm install
npm run dev
```

4. Discover available English, Urdu, Roman Urdu translation IDs, tafsirs, and reciters by visiting:
   - `GET http://localhost:3000/api/resources` (also logs filtered EN / Urdu / Roman Urdu translation IDs to the server console)
   - `GET http://localhost:3000/api/surah/93`

Optionally pin specific resource IDs in `.env.local` (`QF_EN_TRANSLATION_ID`, `QF_UR_TRANSLATION_ID`, `QF_ROMAN_TRANSLATION_ID`, `QF_TAFSIR_ID`, `QF_RECITER_ID`).

## Attribution

Quran data provided by Quran Foundation.
