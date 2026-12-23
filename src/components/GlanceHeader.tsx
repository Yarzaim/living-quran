"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bookmark, ChevronDown, Home, Languages, Search, Settings } from "lucide-react";
import { getUiStrings } from "@/lib/i18n";
import type { LanguageCode, SeerahMetadata } from "@/types/surah";

interface GlanceHeaderProps {
  seerah: SeerahMetadata;
  lang: LanguageCode;
  activeAyah: number;
  totalAyahs: number;
  showTranslation: boolean;
  isScrolled: boolean;
  showTitleInHeader: boolean;
  hasBookmarks: boolean;
  isSearchOpen: boolean;
  isBookmarksOpen: boolean;
  isSettingsOpen: boolean;
  reducedMotion: boolean;
  onGoHome: () => void;
  onOpenSurahs: () => void;
  onOpenSearch: () => void;
  onOpenBookmarks: () => void;
  onOpenSettings: () => void;
  onSelectTranslationMode: (mode: "off" | LanguageCode) => void;
}

const TRANSLATION_CHOICES: {
  id: "off" | LanguageCode;
  label: string;
  badge: string;
}[] = [
  { id: "off", label: "Off", badge: "Off" },
  { id: "en", label: "EN", badge: "EN" },
  { id: "roman", label: "RO", badge: "RO" },
  { id: "ur", label: "اردو", badge: "اردو" },
];

/**
 * Scroll-Reactive Reader Header (~54px, seamless at scrollTop = 0):
 * - Left: Bare Home icon + scroll-in `<Surah Name> ⌄` trigger (hidden at scrollTop = 0 while opener title is visible)
 * - Right: Compact Translation button (`Off | EN | RO | اردو` popover) + Search + Bookmark + Settings
 */
export function GlanceHeader({
  seerah,
  lang,
  activeAyah,
  totalAyahs,
  showTranslation,
  isScrolled,
  showTitleInHeader,
  hasBookmarks,
  isSearchOpen,
  isBookmarksOpen,
  isSettingsOpen,
  reducedMotion,
  onGoHome,
  onOpenSurahs,
  onOpenSearch,
  onOpenBookmarks,
  onOpenSettings,
  onSelectTranslationMode,
}: GlanceHeaderProps) {
  const [isTrOpen, setIsTrOpen] = useState(false);
  const isUrdu = lang === "ur";
  const t = getUiStrings(lang);
  const eraLabel = seerah.eraTheme === "madani" ? t.madani : t.makki;
  const safeTotal = totalAyahs > 0 ? totalAyahs : seerah.ayahCount;
  const safeAyah = Math.min(Math.max(1, activeAyah), safeTotal);

  const activeMode: "off" | LanguageCode = showTranslation ? lang : "off";
  const activeBadge =
    TRANSLATION_CHOICES.find((c) => c.id === activeMode)?.badge ?? "EN";

  // Close Translation popover on Escape
  useEffect(() => {
    if (!isTrOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setIsTrOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isTrOpen]);

  return (
    <header
      dir="ltr"
      className={`pointer-events-auto absolute inset-x-0 top-0 z-20 flex h-[60px] items-center justify-between gap-1.5 px-2.5 select-none transition-all duration-300 ${
        isScrolled
          ? "bg-[var(--surface-header)] backdrop-blur-xl border-b border-[var(--hairline)]"
          : "bg-transparent border-b border-transparent"
      }`}
    >
      {/* Left Cluster: Home + Scroll-Reactive Surah Name */}
      <div className="flex flex-1 min-w-0 items-center gap-0.5">
        <button
          type="button"
          onClick={() => {
            setIsTrOpen(false);
            onGoHome();
          }}
          aria-label="Back to Home"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/65 hover:text-gold-200 hover:bg-white/[0.06] transition-colors"
        >
          <Home className="w-[17px] h-[17px]" />
        </button>

        <motion.button
          type="button"
          onClick={() => {
            setIsTrOpen(false);
            onOpenSurahs();
          }}
          tabIndex={showTitleInHeader ? 0 : -1}
          aria-hidden={!showTitleInHeader}
          aria-label="Open Surah picker"
          initial={false}
          animate={{
            opacity: showTitleInHeader ? 1 : 0,
            y: showTitleInHeader ? 0 : 10,
            scale: showTitleInHeader ? 1 : 0.97,
          }}
          transition={
            reducedMotion
              ? { duration: 0.08 }
              : { type: "spring", stiffness: 360, damping: 32 }
          }
          style={{ pointerEvents: showTitleInHeader ? "auto" : "none" }}
          className="flex min-h-[40px] min-w-0 flex-1 flex-col items-start justify-center rounded-xl px-1 text-left focus:outline-none group"
        >
          <span className="flex min-w-0 max-w-full items-center gap-1 leading-tight">
            <span
              dir={isUrdu ? "rtl" : "ltr"}
              className={
                isUrdu
                  ? "font-arabic text-[16.5px] leading-[1.2] font-medium text-[#F5EFE2] group-hover:text-gold-200 transition-colors whitespace-nowrap truncate"
                  : "text-[14px] leading-tight font-semibold tracking-normal [word-spacing:0.03em] text-[#F5EFE2] group-hover:text-gold-200 transition-colors whitespace-nowrap truncate"
              }
            >
              {isUrdu
                ? seerah.arabicName
                : seerah.title[lang].replace(/^Surah\s+/i, "")}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-white/50 group-hover:text-gold-300 transition-colors shrink-0" />
          </span>

          {isUrdu ? (
            <span
              dir="rtl"
              className="inline-flex max-w-full items-center gap-1 text-[10.5px] text-[var(--ink-muted)] overflow-visible whitespace-nowrap"
            >
              <bdi dir="ltr" className="font-sans text-[10.5px] leading-none tabular-nums">
                #{seerah.id}
              </bdi>
              <span className="opacity-55 leading-none">·</span>
              <span className="font-urdu text-[11.5px] leading-[1.85] overflow-visible">
                {eraLabel}
              </span>
              <span className="opacity-55 leading-none">·</span>
              <bdi dir="ltr" className="font-sans text-[10.5px] leading-none tabular-nums">
                {safeAyah}/{safeTotal}
              </bdi>
            </span>
          ) : (
            <span className="mt-0.5 max-w-full truncate text-[10.5px] font-medium leading-none tracking-[0.01em] text-[var(--ink-muted)] tabular-nums">
              #{seerah.id} · {eraLabel} · {safeAyah}/{safeTotal}
            </span>
          )}
        </motion.button>
      </div>

      {/* Right Cluster: Compact Translation Button + Search + Bookmark + Settings */}
      <div className="relative flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => setIsTrOpen((prev) => !prev)}
          aria-label="Translation & Language"
          aria-expanded={isTrOpen}
          className={`inline-flex min-h-[30px] items-center gap-1 rounded-full border px-2 transition-colors overflow-visible ${
            isTrOpen || showTranslation
              ? "border-[var(--tab-active-border)] bg-[var(--tab-active-bg)] text-gold-100"
              : "border-[var(--hairline)] bg-transparent text-white/60 hover:text-gold-200"
          }`}
        >
          <Languages className="w-3.5 h-3.5 shrink-0" />
          <span
            className={
              activeMode === "ur"
                ? "font-urdu text-[12px] leading-[1.35]"
                : "text-[10.5px] font-semibold tracking-tight"
            }
          >
            {activeBadge}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsTrOpen(false);
            onOpenSearch();
          }}
          aria-label={t.searchAriaLabel}
          className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
            isSearchOpen
              ? "text-gold-200 bg-[var(--tab-active-bg)]"
              : "text-white/65 hover:text-gold-200 hover:bg-white/[0.06]"
          }`}
        >
          <Search className="w-[17px] h-[17px]" />
        </button>

        <button
          type="button"
          onClick={() => {
            setIsTrOpen(false);
            onOpenBookmarks();
          }}
          aria-label={t.bookmarksTab}
          className={`relative flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
            isBookmarksOpen
              ? "text-gold-200 bg-[var(--tab-active-bg)]"
              : "text-white/65 hover:text-gold-200 hover:bg-white/[0.06]"
          }`}
        >
          <Bookmark className="w-[17px] h-[17px]" />
          {hasBookmarks && (
            <span
              aria-hidden="true"
              className="absolute top-[8px] right-[8px] h-1.5 w-1.5 rounded-full bg-[#E3C27A]"
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setIsTrOpen(false);
            onOpenSettings();
          }}
          aria-label={t.settingsTitle}
          className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
            isSettingsOpen
              ? "text-gold-200 bg-[var(--tab-active-bg)]"
              : "text-white/65 hover:text-gold-200 hover:bg-white/[0.06]"
          }`}
        >
          <Settings className="w-[17px] h-[17px]" />
        </button>

        {/* Crisp 4-Choice Translation Popover: Off | EN | RO | اردو */}
        <AnimatePresence>
          {isTrOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setIsTrOpen(false)}
              />
              <motion.div
                role="radiogroup"
                aria-label="Translation language"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
                transition={{ duration: reducedMotion ? 0 : 0.15 }}
                className="absolute right-0 top-full mt-2 z-40 flex items-center gap-1 rounded-full border border-[var(--hairline)] bg-[var(--surface-sheet)] p-1 backdrop-blur-2xl shadow-[0_14px_38px_rgba(0,0,0,0.65)]"
              >
                {TRANSLATION_CHOICES.map((opt) => {
                  const active = opt.id === activeMode;
                  const isUr = opt.id === "ur";
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        onSelectTranslationMode(opt.id);
                        setIsTrOpen(false);
                      }}
                      className={`min-h-[34px] rounded-full border transition-colors overflow-visible ${
                        active
                          ? "bg-[var(--tab-active-bg)] border-[var(--tab-active-border)] text-gold-100"
                          : "border-transparent text-white/65 hover:text-white"
                      } ${
                        isUr
                          ? "font-urdu text-[14px] leading-[1.5] px-3 py-0.5"
                          : "text-[11.5px] font-medium px-2.5 py-1"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
}
