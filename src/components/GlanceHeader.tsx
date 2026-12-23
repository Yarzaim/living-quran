"use client";

import { ArrowLeft, ChevronDown } from "lucide-react";
import { IconButton } from "./ui/Primitives";
import { getUiStrings } from "@/lib/i18n";
import type { LanguageCode, SeerahMetadata } from "@/types/surah";

interface GlanceHeaderProps {
  seerah: SeerahMetadata;
  lang: LanguageCode;
  isScrolled: boolean;
  isDisplayOpen: boolean;
  onGoHome: () => void;
  onOpenSurahs: () => void;
  onOpenDisplay: () => void;
}

/**
 * Phase 3 Reader Header:
 * - Left: Back (44px target)
 * - Center: Surah name trigger (opens Surah picker)
 * - Right: "Aa" reading display trigger (44px target)
 * Token-only, zero hardcoded hex.
 */
export function GlanceHeader({
  seerah,
  lang,
  isScrolled,
  isDisplayOpen,
  onGoHome,
  onOpenSurahs,
  onOpenDisplay,
}: GlanceHeaderProps) {
  const isUrdu = lang === "ur";
  const t = getUiStrings(lang);

  const surahLabel = isUrdu
    ? seerah.arabicName
    : seerah.title[lang].replace(/^Surah\s+/i, "");

  return (
    <header
      dir="ltr"
      className={`pointer-events-auto absolute inset-x-0 top-0 z-20 flex h-14 items-center justify-between gap-2 px-2 select-none transition-colors duration-200 ${
        isScrolled
          ? "bg-[var(--surface-scrim)] backdrop-blur-xl border-b border-[var(--hairline)]"
          : "bg-[var(--bg)] border-b border-transparent"
      }`}
    >
      {/* Left: Back to Home */}
      <IconButton label={t.backLabel} onClick={onGoHome}>
        <ArrowLeft className="w-5 h-5" />
      </IconButton>

      {/* Center: Surah Name (opens Surah Picker) */}
      <button
        type="button"
        onClick={onOpenSurahs}
        aria-label={t.allSurahsAndJuz}
        className="flex min-h-[44px] min-w-0 max-w-[65%] items-center justify-center gap-1.5 rounded-xl px-2 text-center hover:bg-[var(--surface)] transition-colors"
      >
        <span
          dir={isUrdu ? "rtl" : "ltr"}
          className={
            isUrdu
              ? "font-arabic text-[18px] leading-[1.4] font-medium text-[var(--text)] truncate"
              : "text-[15px] font-semibold text-[var(--text)] truncate"
          }
        >
          {surahLabel}
        </span>
        <ChevronDown className="w-4 h-4 text-[var(--muted)] shrink-0" />
      </button>

      {/* Right: "Aa" Reading Display Sheet */}
      <button
        type="button"
        onClick={onOpenDisplay}
        aria-label={t.readingDisplayTitle}
        aria-expanded={isDisplayOpen}
        className={`flex h-11 min-w-[44px] shrink-0 items-center justify-center rounded-full px-2.5 text-[15px] font-semibold transition-colors ${
          isDisplayOpen
            ? "bg-[var(--accent-soft)] text-[var(--accent)]"
            : "text-[var(--text)] hover:bg-[var(--surface)]"
        }`}
      >
        Aa
      </button>
    </header>
  );
}
