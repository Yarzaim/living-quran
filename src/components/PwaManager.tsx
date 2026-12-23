"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import { getUiStrings } from "@/lib/i18n";

/**
 * Registers /sw.js STRICTLY in production (never in `next dev` so HMR/chunks stay clean)
 * and renders a subtle, quiet offline pill ONLY when the device is offline.
 */
export function PwaManager() {
  const { settings } = useSettings();
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (
      process.env.NODE_ENV === "production" &&
      typeof window !== "undefined" &&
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
