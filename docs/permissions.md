# Third-Party Content & Audio Permissions Log

This log tracks permission status for every external audio/content source used by **Living Quran**. Do **not** mark a source `Approved` until written permission or a verified license is on file.

| Source | Owner / Provider | Date Asked | Reply | Status |
|---|---|---|---|---|
| **Saheeh International (English Audio — Ibrahim Walk, 192kbps)** (`en-ibrahim-walk`, `everyayah.com/data/English/Sahih_Intnl_Ibrahim_Walk_192kbps/`) | EveryAyah.com / Saheeh International / Ibrahim Walk | [INPUT NEEDED: Date asked] | None yet | **Pending** |
| **Urdu Translation Audio — Shamshad Ali Khan (46kbps)** (`ur-shamshad-khan`, `everyayah.com/data/translations/urdu_shamshad_ali_khan_46kbps/`) | EveryAyah.com / Shamshad Ali Khan | [INPUT NEEDED: Date asked] | None yet | **Pending** |
| **Urdu Word-for-Word Audio — Dr. Farhat Hashmi (32kbps)** (`ur-farhat-hashmi`, `everyayah.com/data/translations/urdu_farhat_hashmi/`) | EveryAyah.com / Al-Huda International (Dr. Farhat Hashmi) | [INPUT NEEDED: Date asked] | None yet | **Pending** |
| **Quran Foundation Content & Search APIs** (Arabic text, translations, tafsir, word-by-word, Arabic recitation audio via QuranicAudio) | Quran Foundation (`api-docs.quran.foundation`) | Production OAuth2 app approved | Approved (subject to QF Developer Terms; `< 7`-day cache ceiling enforced) | **Approved** |
| **Google Fonts** (`Amiri`, `Noto Nastaliq Urdu`, `Plus Jakarta Sans`, `Inter`) | Google Fonts / Font Authors | N/A (open license) | SIL Open Font License (OFL) 1.1 | **Approved** |

## Controlling EveryAyah Sources
All EveryAyah sources are governed by a single server config file: [`src/config/translation-audio-sources.ts`](../src/config/translation-audio-sources.ts).

- Set `enabled: false` or `status: "declined"` and redeploy to immediately remove a source from all menus and Credits, block its URLs in `/api/audio-proxy` (`HTTP 403`), and fall back affected users to Arabic-only audio with a localized notice.
- Set `allowInShare: false` and redeploy to disallow a source in Share Video exports while keeping live streaming available.
- Translation audio is streamed with `Cache-Control: no-store` and is never stored in IndexedDB, Cache Storage, or the Service Worker.
