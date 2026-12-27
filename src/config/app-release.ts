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
  versionCode: 3,
  versionName: "1.0.2",
  apkUrl: "https://living-quran.zaimrajput007.workers.dev/releases/living-quran-1.0.2.apk",
  sha256: "4d72bac152abd57fe96f9dd0e60d9076b0b9a60bc88492a44334caf105db7102",
  releaseNotes:
    "Approved private offline English & Urdu translation downloads, fixed Android back button navigation, and instant translation-only playback with in-memory preloading.",
  publishedAt: "2026-12-27",
};
