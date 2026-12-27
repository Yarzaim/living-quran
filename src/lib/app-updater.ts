"use client";

import { apiUrl } from "@/lib/api-url";
import { getNativePlugin } from "@/lib/native-bridge";
import type { AndroidAppReleaseConfig } from "@/config/app-release";

export interface AppUpdateCheckResult {
  installedVersionCode: number;
  installedVersionName: string;
  latest: AndroidAppReleaseConfig | null;
  hasUpdate: boolean;
  canInstall: boolean;
}

export async function checkForAppUpdate(): Promise<AppUpdateCheckResult> {
  const native = getNativePlugin();
  let installedVersionCode = 3;
  let installedVersionName = "1.0.2";

  if (native) {
    try {
      const info = await native.getAppVersion();
      installedVersionCode = Number(info.versionCode) || 1;
      installedVersionName = info.versionName || "1.0.0";
    } catch {
      // Keep fallback
    }
  }

  const res = await fetch(apiUrl("/api/app-version"), { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Could not check for updates right now.");
  }
  const latest = (await res.json()) as AndroidAppReleaseConfig;
  const hasUpdate =
    typeof latest?.versionCode === "number" && latest.versionCode > installedVersionCode;
  const canInstall =
    hasUpdate &&
    Boolean(native) &&
    typeof latest.apkUrl === "string" &&
    latest.apkUrl.startsWith("https://") &&
    typeof latest.sha256 === "string" &&
    latest.sha256.trim().length === 64;

  return {
    installedVersionCode,
    installedVersionName,
    latest,
    hasUpdate,
    canInstall,
  };
}
