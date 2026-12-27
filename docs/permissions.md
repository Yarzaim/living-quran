# Third-Party Content & Audio Permissions Log

This log tracks permission status for every external audio/content source used by **Living Quran**. Do **not** mark a source `Approved` until written permission or a verified license is on file.

| Source | Owner / Provider | Date Asked | Reply | Status |
|---|---|---|---|---|
| **Saheeh International (English Audio — Ibrahim Walk, 192kbps)** (`en-ibrahim-walk`, `everyayah.com/data/English/Sahih_Intnl_Ibrahim_Walk_192kbps/`) | EveryAyah.com / Saheeh International / Ibrahim Walk | 2026-12-27 | Permission confirmed by owner of app, 2026-12-27 (offline in-app private downloads enabled, no export) | **Approved** |
| **Urdu Translation Audio — Shamshad Ali Khan (46kbps)** (`ur-shamshad-khan`, `everyayah.com/data/translations/urdu_shamshad_ali_khan_46kbps/`) | EveryAyah.com / Shamshad Ali Khan | 2026-12-27 | Permission confirmed by owner of app, 2026-12-27 (offline in-app private downloads enabled, no export) | **Approved** |
| **Urdu Word-for-Word Audio — Dr. Farhat Hashmi (32kbps)** (`ur-farhat-hashmi`, `everyayah.com/data/translations/urdu_farhat_hashmi/`) | EveryAyah.com / Al-Huda International (Dr. Farhat Hashmi) | 2026-12-27 | Permission confirmed by owner of app, 2026-12-27 (offline in-app private downloads enabled, no export) | **Approved** |
| **Quran Foundation Content & Search APIs** (Arabic text, translations, tafsir, word-by-word, Arabic recitation audio via QuranicAudio) | Quran Foundation (`api-docs.quran.foundation`) | Production OAuth2 app approved | Approved (subject to QF Developer Terms; `< 7`-day API cache ceiling and daily Content Sync enforced) | **Approved** |
| **Google Fonts** (`Amiri`, `Noto Nastaliq Urdu`, `Plus Jakarta Sans`, `Inter`) | Google Fonts / Font Authors | N/A (open license) | SIL Open Font License (OFL) 1.1 | **Approved** |

## Controlling EveryAyah Sources
All EveryAyah sources are governed by a single server config file: [`src/config/translation-audio-sources.ts`](../src/config/translation-audio-sources.ts).

- Set `enabled: false` or `permissionStatus: "declined"` and redeploy to immediately remove a source from all menus and Credits, block its URLs in `/api/audio-proxy` (`HTTP 403`), and fall back affected users to Arabic-only audio with a localized notice.
- Set `allowInShare: false` and redeploy to disallow a source in Share Video exports while keeping live streaming available.
- Set `allowDownload: false` to disable private in-app offline downloads for a source while keeping online streaming available.
- Online translation audio streams use `Cache-Control: no-store`. Where `allowDownload: true`, user-requested offline downloads in the Android app are stored strictly in app-private storage (`Directory.Data`), excluded from Android backups, and cannot be exported.
