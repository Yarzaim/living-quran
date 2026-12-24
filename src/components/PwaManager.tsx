"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import { isNativeCapacitor } from "@/lib/api-url";
import { getUiStrings } from "@/lib/i18n";

const LEGACY_OFFLINE_DB = "living-quran-offline-v1";
const LEGACY_CACHES = [
  "living-quran-audio-v1",
  "living-quran-api-v1",
  "living-quran-api-v2",
  "living-quran-shell-v1",
  "living-quran-shell-v2",
  "living-quran-shell-v3",
];

/**
 * Deletes any legacy offline surah text/translation/tafsir IndexedDB copies
 * and legacy offline audio Cache Storage entries on app upgrade.
 */
function purgeLegacyOfflineStorage() {
  try {
    if (typeof indexedDB !== "undefined") {
      indexedDB.deleteDatabase(LEGACY_OFFLINE_DB);
    }
  } catch {
    // Ignore storage errors
  }

  try {
    if (typeof caches !== "undefined") {
      for (const name of LEGACY_CACHES) {
        void caches.delete(name).catch(() => {});
      }
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Registers /sw.js in production, purges legacy offline Quran text/audio storage on upgrade,
 * and renders a subtle offline indicator when the device is offline.
 */
export function PwaManager() {
  const { settings } = useSettings();
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    purgeLegacyOfflineStorage();

    // Disable Service Worker completely on Android / Capacitor builds
    if (
      !isNativeCapacitor() &&
      process.env.NODE_ENV === "production" &&
      "serviceWorker" in navigator
    ) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore registration errors in restricted webviews
      });
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOffline(!navigator.onLine);

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  if (!isOffline) return null;

  const t = getUiStrings(settings.lang);
  const isUrdu = settings.lang === "ur";

  return (
    <div
      dir={isUrdu ? "rtl" : "ltr"}
      className="pointer-events-none absolute inset-x-4 top-[58px] z-30 flex justify-center"
    >
      <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface-sheet)] px-3 py-1 text-[11px] font-medium text-gold-200 backdrop-blur-xl shadow-lg">
        <WifiOff className="w-3 h-3 text-gold-300 shrink-0" />
        <span className={isUrdu ? "font-urdu text-[12px] leading-[1.4]" : ""}>
          {t.offlineBanner}
        </span>
      </div>
    </div>
  );
}
