/**
 * Single Server Config for Android APK Update Checks (/api/app-version).
 *
 * Host the signed release APK for free on GitHub Releases (or Cloudflare Workers static
 * assets / R2 free tier) and update versionCode, versionName, apkUrl, and sha256 here.
 * The Android app verifies the downloaded APK's SHA-256 against `sha256` before opening
 * Android's native package installer.
 */

export interface AndroidAppReleaseConfig {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  sha256: string;
  releaseNotes: string;
  publishedAt: string;
}

export const ANDROID_APP_RELEASE: AndroidAppReleaseConfig = {
  versionCode: 4,
  versionName: "1.0.3",
  apkUrl: "https://living-quran.zaimrajput007.workers.dev/releases/living-quran-1.0.3.apk",
  sha256: "9c3f4699c45697be0c56086d8ad8b5e149fedccc5c5898d17a7a566731010ea6",
  releaseNotes:
    "Tafsir and context for Surah Ad-Duha. Unreviewed summaries hidden on Al-Fatihah and Al-Baqarah. Fixes.",
  publishedAt: "2026-12-27",
};
