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
  versionCode: 2,
  versionName: "1.0.1",
  apkUrl: "https://living-quran.zaimrajput007.workers.dev/releases/living-quran-1.0.1.apk",
  sha256: "dbb37e0228fbbd8cb69a6f6d536a99a4c3413da685b19ed13b6faad555619357",
  releaseNotes:
    "Fixed online translation audio, added lock-screen media controls, Gallery saving & sharing, and in-app update checks.",
  publishedAt: "2026-12-27",
};
