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
  versionCode: 5,
  versionName: "1.0.4",
  apkUrl: "https://living-quran.zaimrajput007.workers.dev/releases/living-quran-1.0.4.apk",
  sha256: "3e78aa3baa3e7a9d073e199c9fd83f52885ccdfe9d69c99170d1c894104eeca8",
  releaseNotes: "Fixed audio stopping and buffering.",
  publishedAt: "2026-12-27",
};
