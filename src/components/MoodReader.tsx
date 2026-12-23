"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Bookmark,
  ChevronDown,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  ScrollText,
  Share2,
  X,
} from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import { useBookmarks } from "@/context/BookmarksContext";
import { formatPronunciation } from "@/lib/format-pronunciation";
import { getUiStrings } from "@/lib/i18n";
import type {
  ApiErrorDiagnostic,
  ApiVerseItem,
  RomanSourceType,
  SeerahMetadata,
} from "@/types/surah";

interface MoodReaderProps {
  seerah: SeerahMetadata;
  verses: ApiVerseItem[];
  totalVerses: number;
  hasMorePages: boolean;
  isLoadingMore: boolean;
  isLoading: boolean;
  isApiConfigured: boolean;
  isFallbackPreview: boolean;
  fallbackNotice?: string;
  romanSource: RomanSourceType;
  apiError?: string;
  diagnostic?: ApiErrorDiagnostic;
  isBlurred: boolean;
  playingAyah: number | null;
  activeWordSelection: { ayahNumber: number; wordIndex: number } | null;
  isAudioPlaying: boolean;
  isAudioCapsuleVisible: boolean;
  scrollToAyahRequest: { ayah: number; nonce: number } | null;
  onSelectAyah: (ayahNumber: number) => void;
  onSelectWord: (ayahNumber: number, wordIndex: number) => void;
  onOpenSurahs: () => void;
  onOpenerVisibilityChange?: (isVisible: boolean) => void;
  onToggleListen: () => void;
  onPlayFromAyah: (ayahNumber: number) => void;
  onOpenStory: () => void;
  onOpenShare: () => void;
  onRetry: () => void;
  onLoadMore: () => void;
  onScrollChange?: (scrolled: boolean) => void;
}

const ARABIC_INDIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

function toArabicIndicDigits(n: number): string {
  return String(n)
    .split("")
    .map((ch) => ARABIC_INDIC_DIGITS[Number(ch)] ?? ch)
    .join("");
}

/**
 * Defensive client-side strip of PUA (U+E000–U+F8FF) & U+06DD end-of-ayah glyphs
 * so □ tofu boxes never render beside our ornamental verse medallions.
 */
function cleanArabicText(raw: string): string {
  return raw.replace(/[\uE000-\uF8FF\u06DD]/g, "").replace(/\s+/g, " ").trim();
}

/**
 * Pure, full-screen Book & Mushaf Reader:
 * - Translation ON: Editorial printed book flow (right-aligned Arabic + aligned translation + flat hairline dividers)
 * - Translation OFF: Continuous inline Mushaf paragraph flow (justified RTL Arabic + ornamental medallions)
 * - Zero bottom dock; tapping any ayah reveals a slim floating `<surah:ayah> · Context · Share · ×` pill
 */
export function MoodReader({
  seerah,
  verses,
  totalVerses,
  hasMorePages,
  isLoadingMore,
  isLoading,
  isApiConfigured,
  isFallbackPreview,
  fallbackNotice,
  romanSource,
  apiError,
  diagnostic,
  isBlurred,
  playingAyah,
  activeWordSelection,
  isAudioPlaying,
  isAudioCapsuleVisible,
  scrollToAyahRequest,
  onSelectAyah,
  onSelectWord,
  onOpenSurahs,
  onOpenerVisibilityChange,
  onToggleListen,
  onPlayFromAyah,
  onOpenStory,
  onOpenShare,
  onRetry,
  onLoadMore,
  onScrollChange,
}: MoodReaderProps) {
  const { settings, updateSetting } = useSettings();
  const { isBookmarked, toggleBookmark } = useBookmarks();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const openerTitleRef = useRef<HTMLButtonElement | null>(null);
  const ayahRefs = useRef<Map<number, HTMLElement>>(new Map());
  const toastTimerRef = useRef<number | null>(null);
  const pillHideTimerRef = useRef<number | null>(null);
  const lastScrollTopRef = useRef<number>(0);
  const handledScrollNonceRef = useRef<number | null>(null);
  const pendingLoadMoreScrollTopRef = useRef<number | null>(null);
  const [selectedActionAyah, setSelectedActionAyah] = useState<number | null>(null);
  const [bookmarkToast, setBookmarkToast] = useState<string | null>(null);
  const [isContainerScrolled, setIsContainerScrolled] = useState(false);

  const lang = settings.lang;
  const t = getUiStrings(lang);
  const isUrdu = lang === "ur";

  // Observe chapter opener title visibility so GlanceHeader smoothly slides the Surah name in once scrolled past
  useEffect(() => {
    const root = containerRef.current;
    const target = openerTitleRef.current;
    if (!root || !target || !onOpenerVisibilityChange) return;

    onOpenerVisibilityChange(true);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          onOpenerVisibilityChange(entry.isIntersecting);
        }
      },
      {
        root,
        threshold: 0.05,
        rootMargin: "-6px 0px 0px 0px",
      }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [seerah.id, onOpenerVisibilityChange]);

  // Gently auto-hide the floating tapped-ayah pill after ~6s of inactivity when audio capsule is visible
  useEffect(() => {
    if (pillHideTimerRef.current) {
      window.clearTimeout(pillHideTimerRef.current);
      pillHideTimerRef.current = null;
    }
    if (selectedActionAyah !== null && isAudioCapsuleVisible) {
      pillHideTimerRef.current = window.setTimeout(() => {
        setSelectedActionAyah(null);
      }, 6000);
    }
    return () => {
      if (pillHideTimerRef.current) window.clearTimeout(pillHideTimerRef.current);
    };
  }, [selectedActionAyah, isAudioCapsuleVisible]);

  // Reset tap selection & scroll cleanly to top ONLY when Surah changes
  useEffect(() => {
    setSelectedActionAyah(null);
    pendingLoadMoreScrollTopRef.current = null;
    if (containerRef.current && !scrollToAyahRequest) {
      containerRef.current.scrollTo({ top: 0, behavior: "auto" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seerah.id]);

  // Gently auto-scroll currently reciting ayah into view when Auto-scroll is enabled
  useEffect(() => {
    if (!playingAyah || !settings.autoScroll) return;
    const el = ayahRefs.current.get(playingAyah);
    if (el) {
      el.scrollIntoView({
        behavior: settings.reducedMotion ? "auto" : "smooth",
        block: "center",
      });
    }
  }, [playingAyah, settings.autoScroll, settings.reducedMotion]);

  // Scroll to target ayah ONCE per scrollToAyahRequest.nonce (never re-fires on pagination append!)
  useEffect(() => {
    if (!scrollToAyahRequest) return;
    if (handledScrollNonceRef.current === scrollToAyahRequest.nonce) return;

    if (scrollToAyahRequest.ayah === 1 && containerRef.current) {
      handledScrollNonceRef.current = scrollToAyahRequest.nonce;
      containerRef.current.scrollTo({
        top: 0,
        behavior: settings.reducedMotion ? "auto" : "smooth",
      });
      setSelectedActionAyah(1);
      return;
    }

    const el = ayahRefs.current.get(scrollToAyahRequest.ayah);
    const container = containerRef.current;
    if (el && container) {
      handledScrollNonceRef.current = scrollToAyahRequest.nonce;
      setSelectedActionAyah(scrollToAyahRequest.ayah);
      // Position target ayah comfortably in the upper-middle band below GlanceHeader
      // so tall verses like 2:255 never tuck behind the floating action pill.
      window.requestAnimationFrame(() => {
        if (!containerRef.current || !el.isConnected) return;
        const containerRect = containerRef.current.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        const upperOffset = Math.min(108, containerRef.current.clientHeight * 0.16);
        const desiredTop =
          containerRef.current.scrollTop + (elRect.top - containerRect.top) - upperOffset;
        containerRef.current.scrollTo({
          top: Math.max(0, desiredTop),
          behavior: settings.reducedMotion ? "auto" : "smooth",
        });
      });
    }
  }, [scrollToAyahRequest, verses.length, settings.reducedMotion]);

  // Keep user anchored smoothly at the boundary when "Load next ... ayahs" appends verses
  useEffect(() => {
    if (pendingLoadMoreScrollTopRef.current === null || !containerRef.current) return;
    const savedTop = pendingLoadMoreScrollTopRef.current;
    pendingLoadMoreScrollTopRef.current = null;
    window.requestAnimationFrame(() => {
      if (containerRef.current) {
        containerRef.current.scrollTo({ top: savedTop, behavior: "auto" });
      }
    });
  }, [verses.length]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setBookmarkToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setBookmarkToast(null);
    }, 2200);
  };

  const hasLocalRoman = Object.keys(seerah.romanUrduLocal ?? {}).length > 0;
  const isRomanUnavailable =
    !isLoading &&
    lang === "roman" &&
    !hasLocalRoman &&
    isApiConfigured &&
    !apiError &&
    romanSource === "unavailable";

  // Show centered Bismillah only for Surahs other than Al-Fatihah (1) and At-Tawbah (9)
  const showBismillahHeader =
    settings.showBismillah !== false && seerah.id !== 1 && seerah.id !== 9;

  const useIndoPak =
    settings.arabicScript === "indopak" ||
    (settings.arabicScript === "auto" && isUrdu);

  const arabicLineHeight =
    settings.lineSpacing === "compact"
      ? useIndoPak
        ? 2.3
        : 2.0
      : settings.lineSpacing === "airy"
      ? 2.65
      : useIndoPak
      ? 2.5
      : 2.25;

  const translationLineHeight = isUrdu
    ? settings.lineSpacing === "compact"
      ? 2.25
      : settings.lineSpacing === "airy"
      ? 2.65
      : 2.38
    : settings.lineSpacing === "compact"
    ? 1.5
    : settings.lineSpacing === "airy"
    ? 1.9
    : 1.68;

  const resolveArabic = (ayah: ApiVerseItem) =>
    cleanArabicText(
      useIndoPak && ayah.textIndopakNastaleeq
        ? ayah.textIndopakNastaleeq
        : ayah.textUthmani
    );

  const resolveTranslation = (ayah: ApiVerseItem) => {
    if (!settings.showTranslation) return "";
    const localRomanText = seerah.romanUrduLocal?.[String(ayah.number)]?.trim();
    if (lang === "en") return ayah.translations.en;
    if (lang === "ur") return ayah.translations.ur;
    if (localRomanText) return localRomanText;
    if (romanSource === "quran-foundation" && ayah.translations.roman) {
      return ayah.translations.roman;
    }
    return "";
  };

  const isParchment = settings.theme === "parchment";
  const resolvedEraTheme =
    settings.theme === "parchment"
      ? "parchment"
      : settings.theme === "obsidian" || !settings.ambientGlow
      ? "obsidian"
      : settings.theme === "makki"
      ? "makki"
      : settings.theme === "madani"
      ? "madani"
      : seerah.eraTheme;

  const topFadeGradient =
    resolvedEraTheme === "parchment"
      ? "linear-gradient(to bottom, #F7F1E7 0%, rgba(247, 241, 231, 0.72) 55%, rgba(247, 241, 231, 0) 100%)"
      : resolvedEraTheme === "obsidian"
      ? "linear-gradient(to bottom, #08090C 0%, rgba(8, 9, 12, 0.7) 55%, rgba(8, 9, 12, 0) 100%)"
      : resolvedEraTheme === "madani"
      ? "linear-gradient(to bottom, #0B1214 0%, rgba(11, 18, 20, 0.72) 55%, rgba(11, 18, 20, 0) 100%)"
      : "linear-gradient(to bottom, #0D111A 0%, rgba(13, 17, 26, 0.72) 55%, rgba(13, 17, 26, 0) 100%)";

  const bottomFadeGradient =
    resolvedEraTheme === "parchment"
      ? "linear-gradient(to top, rgba(239, 227, 207, 0.82) 0%, rgba(239, 227, 207, 0.28) 45%, rgba(239, 227, 207, 0) 100%)"
      : resolvedEraTheme === "obsidian"
      ? "linear-gradient(to top, rgba(8, 9, 12, 0.72) 0%, rgba(8, 9, 12, 0.22) 45%, rgba(8, 9, 12, 0) 100%)"
      : resolvedEraTheme === "madani"
      ? "linear-gradient(to top, rgba(13, 19, 17, 0.72) 0%, rgba(13, 19, 17, 0.22) 45%, rgba(13, 19, 17, 0) 100%)"
      : "linear-gradient(to top, rgba(18, 15, 13, 0.72) 0%, rgba(18, 15, 13, 0.22) 45%, rgba(18, 15, 13, 0) 100%)";

  const highlightBg =
    resolvedEraTheme === "parchment"
      ? "rgba(124, 86, 24, 0.11)"
      : resolvedEraTheme === "madani"
      ? "rgba(110, 196, 158, 0.14)"
      : "rgba(227, 194, 122, 0.11)";

  const bookHighlightBg =
    resolvedEraTheme === "parchment"
      ? "rgba(124, 86, 24, 0.08)"
      : resolvedEraTheme === "madani"
      ? "rgba(110, 196, 158, 0.1)"
      : "rgba(227, 194, 122, 0.075)";

  const renderArabicContent = (ayah: ApiVerseItem, isSelectedForWords: boolean) => {
    const isWordActiveInAyah = activeWordSelection?.ayahNumber === ayah.number;
    if ((isSelectedForWords || isWordActiveInAyah) && ayah.words && ayah.words.length > 0) {
      return ayah.words.map((w, idx) => {
        const isTappedWord =
          isWordActiveInAyah && activeWordSelection?.wordIndex === idx;
        return (
          <Fragment key={w.id || `${ayah.number}-${idx}`}>
            <span
              onClick={(e) => {
                e.stopPropagation();
                onSelectWord(ayah.number, idx);
              }}
              className={`inline cursor-pointer rounded px-0.5 transition-colors underline-offset-4 [box-decoration-break:clone] [-webkit-box-decoration-break:clone] ${
                isTappedWord
                  ? isParchment
                    ? "bg-[#7C5618]/20 text-[#231C14] underline decoration-[#7C5618]/75"
                    : "bg-[#E3C27A]/24 text-[#FFF7E2] underline decoration-[#E3C27A]/80"
                  : "hover:underline decoration-gold-300/45"
              }`}
            >
              {cleanArabicText(useIndoPak && w.textIndopak ? w.textIndopak : w.textUthmani)}
            </span>
            {idx < ayah.words!.length - 1 ? " " : ""}
          </Fragment>
        );
      });
    }
    return resolveArabic(ayah);
  };

  const eraMetaLabel = isUrdu
    ? null
    : `${t.surahSingular} ${seerah.id} · ${
        seerah.eraTheme === "madani" ? t.madani : t.makki
      } · ${seerah.ayahCount} ${t.ayahs}`;

  const renderBismillahDivider = () => (
    <div aria-hidden="true" className="flex w-full items-center justify-center gap-2.5">
      <span
        className="h-px flex-1"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, var(--bismillah-rule) 100%)",
        }}
      />
      <span className="h-[4px] w-[4px] rotate-45 bg-[var(--accent)] opacity-65 shrink-0" />
      <span
        className="h-px flex-1"
        style={{
          background:
            "linear-gradient(90deg, var(--bismillah-rule) 0%, transparent 100%)",
        }}
      />
    </div>
  );

  const selectedActionVerse = selectedActionAyah
    ? verses.find((v) => v.number === selectedActionAyah)
    : null;

  return (
    <div
      className={`relative flex-1 min-h-0 flex flex-col pt-[60px] transition-all duration-300 ${
        isBlurred ? "pointer-events-none" : ""
      }`}
    >
      {/* Smooth Downward Gradient Scrim ONLY once scrolled (eliminates sharp band seam at scrollTop = 0) */}
      {isContainerScrolled && (
        <div
          className="pointer-events-none absolute inset-x-0 top-[60px] z-10 h-8"
          style={{ background: topFadeGradient }}
        />
      )}

      {/* Pinned API Error Banner (if any) */}
      {!isLoading && apiError && (
        <div
          dir="ltr"
          className="relative z-20 mx-4 mt-1 mb-1.5 rounded-2xl border border-amber-400/25 bg-[#1B1610]/92 px-3.5 py-2.5 text-left text-[11.5px] leading-relaxed text-amber-100/90 backdrop-blur-md"
        >
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-0.5 min-w-0">
                <p className="font-medium text-amber-100">{apiError}</p>
                {diagnostic && (
                  <p className="text-[10.5px] text-amber-200/70">
                    {diagnostic.environment ? `${diagnostic.environment} · ` : ""}
                    HTTP {diagnostic.status}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 rounded-full border border-amber-300/30 bg-amber-400/15 px-2.5 py-1 text-[10.5px] font-medium text-amber-100 hover:bg-amber-400/25 transition-colors shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      )}

      {/* Full-Height Calm Book / Mushaf Scroll Container */}
      <div
        ref={containerRef}
        onScroll={(e) => {
          const top = e.currentTarget.scrollTop;
          const scrolledNow = top > 18;
          setIsContainerScrolled(scrolledNow);
          onScrollChange?.(scrolledNow);
          if (
            selectedActionAyah !== null &&
            isAudioCapsuleVisible &&
            Math.abs(top - lastScrollTopRef.current) > 48
          ) {
            setSelectedActionAyah(null);
          }
          lastScrollTopRef.current = top;
        }}
        className={`flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 sm:px-6 pt-3 scroll-smooth ${
          isAudioCapsuleVisible ? "pb-36" : "pb-24"
        }`}
      >
        {/* Clean, Proportional Surah Opener (No diamond ornament, no side lines, no loud mood tags) */}
        <div className="pt-2 pb-5 text-center space-y-2">
          {/* Larger Clickable Gold Arabic Surah Title (Scroll Sentinel for Header Transition) */}
          <button
            ref={openerTitleRef}
            type="button"
            onClick={onOpenSurahs}
            aria-label="Switch Surah"
            className="mx-auto block focus:outline-none group"
          >
            <h1
              dir="rtl"
              lang="ar"
              style={{ fontSize: "clamp(2.1rem, 7vw, 2.75rem)", lineHeight: 1.5 }}
              className="font-arabic text-gold-200 group-hover:text-gold-100 transition-colors overflow-visible"
            >
              {seerah.arabicName}
            </h1>
          </button>

          {/* Single Calm Muted Metadata Line */}
          <div dir={isUrdu ? "rtl" : "ltr"}>
            {isUrdu ? (
              <p className="urdu-nastaliq text-[13px] text-[var(--ink-muted)] inline-flex items-center justify-center gap-2">
                <span>
                  {t.surahSingular}{" "}
                  <bdi dir="ltr" className="tabular-nums font-sans text-[12px]">
                    {seerah.id}
                  </bdi>
                </span>
                <span className="opacity-50">·</span>
                <span>{seerah.eraTheme === "madani" ? t.madani : t.makki}</span>
                <span className="opacity-50">·</span>
                <span>
                  <bdi dir="ltr" className="tabular-nums font-sans text-[12px]">
                    {seerah.ayahCount}
                  </bdi>{" "}
                  {t.ayahs}
                </span>
              </p>
            ) : (
              <p className="text-[12px] font-medium text-[var(--ink-muted)] tabular-nums">
                {eraMetaLabel}
              </p>
            )}
          </div>

          {/* Clean Standalone Listen / Pause Pill (No broken side lines) */}
          <div dir="ltr" className="pt-1 flex justify-center">
            <button
              type="button"
              onClick={onToggleListen}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-4 text-[12px] font-medium transition-colors overflow-visible ${
                isAudioPlaying
                  ? "border-[var(--tab-active-border)] bg-[var(--tab-active-bg)] text-gold-100"
                  : "border-[var(--hairline)] bg-[var(--tab-active-bg)]/50 text-[#F5EFE2]/88 hover:border-gold-300/45 hover:text-gold-200"
              }`}
            >
              {isAudioPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current text-[var(--accent)]" />
                  <span className={isUrdu ? "font-urdu text-[13px] leading-[1.4]" : ""}>
                    {t.pause}
                  </span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current text-[var(--accent)]" />
                  <span className={isUrdu ? "font-urdu text-[13px] leading-[1.4]" : ""}>
                    {t.listen}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Dev Fallback Preview Label */}
        {!isLoading && isFallbackPreview && fallbackNotice && (
          <p
            dir="ltr"
            className="mb-4 mx-auto max-w-[340px] text-center text-[10.5px] leading-relaxed text-gold-300/70"
          >
            {fallbackNotice}
          </p>
        )}

        {/* Single Quiet Roman Urdu Notice at Top of Surah */}
        {isRomanUnavailable && settings.showTranslation && (
          <div
            dir="ltr"
            className="mb-5 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-center space-y-2"
          >
            <p className="text-[11.5px] leading-relaxed text-white/62">
              Roman Urdu translation pending verified local text. Switch to English or Urdu for
              book translation:
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => updateSetting("lang", "en")}
                className="rounded-full border border-gold-300/35 bg-gold-400/15 px-3 py-1 text-[11px] font-medium text-gold-100"
              >
                English
              </button>
              <button
                type="button"
                onClick={() => updateSetting("lang", "ur")}
                className="rounded-full border border-gold-300/35 bg-gold-400/15 px-3 py-1 font-urdu text-[12.5px] text-gold-100"
              >
                اردو
              </button>
            </div>
          </div>
        )}

        {/* Open-Edge Calligraphic Bismillah Band (Surahs 2–114 except At-Tawbah 9) */}
        {showBismillahHeader && (
          <div
            className="relative my-6 px-2 text-center overflow-visible"
            style={{
              background:
                "radial-gradient(ellipse 68% 58% at 50% 50%, var(--bismillah-glow) 0%, transparent 68%)",
            }}
          >
            {renderBismillahDivider()}
            <p
              dir="rtl"
              lang="ar"
              className={`py-3.5 font-arabic text-[24px] leading-[2.1] overflow-visible ${
                isParchment ? "text-[#5C3D0E]" : "text-gold-200"
              }`}
            >
              {cleanArabicText(
                seerah.bismillahPlaceholder || "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ"
              )}
            </p>
            {renderBismillahDivider()}
          </div>
        )}

        {/* Loading State */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-white/45">
            <Loader2 className="w-5 h-5 animate-spin text-gold-300/70" />
            <span className="text-[12px] tracking-wide">Loading {seerah.title.en}…</span>
          </div>
        ) : !settings.showTranslation ? (
          /* PURE MUSHAF PARAGRAPH FLOW (with open-edge 1:1 Bismillah band for Al-Fatihah) */
          <div>
            {seerah.id === 1 && verses[0] && (() => {
              const ayah1 = verses[0];
              const isHighlighted =
                selectedActionAyah === ayah1.number || playingAyah === ayah1.number;
              const bookmarked = isBookmarked(ayah1.verseKey);
              return (
                <div
                  ref={(el) => {
                    if (el) ayahRefs.current.set(ayah1.number, el);
                    else ayahRefs.current.delete(ayah1.number);
                  }}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    onSelectAyah(ayah1.number);
                    setSelectedActionAyah((prev) =>
                      prev === ayah1.number ? null : ayah1.number
                    );
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectAyah(ayah1.number);
                      setSelectedActionAyah((prev) =>
                        prev === ayah1.number ? null : ayah1.number
                      );
                    }
                  }}
                  style={{
                    background: isHighlighted
                      ? "radial-gradient(ellipse 70% 60% at 50% 50%, var(--bismillah-glow-active) 0%, transparent 70%)"
                      : "radial-gradient(ellipse 68% 58% at 50% 50%, var(--bismillah-glow) 0%, transparent 68%)",
                  }}
                  className="relative my-5 cursor-pointer px-2 text-center transition-all focus:outline-none overflow-visible"
                >
                  {renderBismillahDivider()}
                  <p
                    dir="rtl"
                    lang="ar"
                    className={`py-4 font-arabic text-center overflow-visible ${
                      isParchment ? "text-[#5C3D0E]" : "text-gold-100"
                    }`}
                    style={{
                      fontSize: `${settings.arabicFontSize}px`,
                      lineHeight: Math.max(useIndoPak ? 2.3 : 2.05, arabicLineHeight),
                    }}
                  >
                    {renderArabicContent(ayah1, selectedActionAyah === ayah1.number)}{" "}
                    <span className="relative inline-flex items-center justify-center align-middle mx-1 h-[1.35em] min-w-[1.35em] px-1 rounded-full border border-gold-300/45 text-[0.55em] leading-none font-sans text-gold-300/95 select-none">
                      {toArabicIndicDigits(ayah1.number)}
                      {bookmarked && (
                        <span
                          aria-label="Bookmarked"
                          className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-[#E3C27A]"
                        />
                      )}
                    </span>
                  </p>
                  {renderBismillahDivider()}
                </div>
              );
            })()}
            <article
              dir="rtl"
              lang="ar"
              className="px-1.5 font-arabic text-justify text-[#F7EFE0] overflow-visible"
              style={{
                fontSize: `${settings.arabicFontSize}px`,
                lineHeight: Math.max(useIndoPak ? 2.5 : 2.25, arabicLineHeight),
              }}
            >
              {(seerah.id === 1 ? verses.slice(1) : verses).map((ayah) => {
                const isHighlighted =
                  selectedActionAyah === ayah.number || playingAyah === ayah.number;
                const bookmarked = isBookmarked(ayah.verseKey);
                return (
                  <span
                    key={ayah.number}
                    ref={(el) => {
                      if (el) ayahRefs.current.set(ayah.number, el);
                      else ayahRefs.current.delete(ayah.number);
                    }}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      onSelectAyah(ayah.number);
                      setSelectedActionAyah((prev) =>
                        prev === ayah.number ? null : ayah.number
                      );
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectAyah(ayah.number);
                        setSelectedActionAyah((prev) =>
                          prev === ayah.number ? null : ayah.number
                        );
                      }
                    }}
                    style={
                      isHighlighted
                        ? { backgroundColor: highlightBg }
                        : undefined
                    }
                    className={`inline cursor-pointer rounded-md px-0.5 transition-colors focus:outline-none [box-decoration-break:clone] [-webkit-box-decoration-break:clone] ${
                      isHighlighted
                        ? isParchment
                          ? "text-[#231C14]"
                          : "text-[#FBF6EA]"
                        : "bg-transparent"
                    }`}
                  >
                    {renderArabicContent(ayah, selectedActionAyah === ayah.number)}{" "}
                    <span className="relative inline-flex items-center justify-center align-middle mx-1 h-[1.35em] min-w-[1.35em] px-1 rounded-full border border-gold-300/40 text-[0.58em] leading-none font-sans text-gold-300/90 select-none">
                      {toArabicIndicDigits(ayah.number)}
                      {bookmarked && (
                        <span
                          aria-label="Bookmarked"
                          className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-[#E3C27A]"
                        />
                      )}
                    </span>{" "}
                  </span>
                );
              })}
            </article>
          </div>
        ) : (
          /* EDITORIAL PRINTED BOOK FLOW (with standalone highlighted 1:1 Bismillah plaque for Al-Fatihah) */
          <div className="divide-y divide-[var(--hairline)]">
            {verses.map((ayah) => {
              const isFatihahBismillah = seerah.id === 1 && ayah.number === 1;
              const isHighlighted =
                selectedActionAyah === ayah.number || playingAyah === ayah.number;
              const bookmarked = isBookmarked(ayah.verseKey);
              const tr = resolveTranslation(ayah);

              if (isFatihahBismillah) {
                return (
                  <article
                    key={ayah.number}
                    ref={(el) => {
                      if (el) ayahRefs.current.set(ayah.number, el);
                      else ayahRefs.current.delete(ayah.number);
                    }}
                    onClick={() => {
                      onSelectAyah(ayah.number);
                      setSelectedActionAyah((prev) =>
                        prev === ayah.number ? null : ayah.number
                      );
                    }}
                    style={{
                      background: isHighlighted
                        ? "radial-gradient(ellipse 70% 60% at 50% 50%, var(--bismillah-glow-active) 0%, transparent 70%)"
                        : "radial-gradient(ellipse 68% 58% at 50% 50%, var(--bismillah-glow) 0%, transparent 68%)",
                    }}
                    className="relative my-4 cursor-pointer px-2 text-center transition-all overflow-visible !border-t-0"
                  >
                    {renderBismillahDivider()}
                    <div className="py-4">
                      <p
                        dir="rtl"
                        lang="ar"
                        className={`w-full max-w-full min-w-0 font-arabic text-center break-words overflow-visible ${
                          isParchment ? "text-[#5C3D0E]" : "text-gold-100"
                        }`}
                        style={{
                          fontSize: `${settings.arabicFontSize}px`,
                          lineHeight: arabicLineHeight,
                        }}
                      >
                        {renderArabicContent(ayah, selectedActionAyah === ayah.number)}{" "}
                        <span className="relative inline-flex items-center justify-center align-middle mr-1 h-[1.35em] min-w-[1.35em] px-1 rounded-full border border-gold-300/45 text-[0.55em] leading-none font-sans text-gold-300/95 select-none">
                          {toArabicIndicDigits(ayah.number)}
                          {bookmarked && (
                            <span
                              aria-label="Bookmarked"
                              className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-[#E3C27A]"
                            />
                          )}
                        </span>
                      </p>
                      {settings.showPronunciation && ayah.pronunciation && (
                        <p
                          dir="ltr"
                          className="mt-2 text-center font-sans italic text-white/55 break-words"
                          style={{
                            fontSize: `${Math.max(12, settings.translationFontSize - 1)}px`,
                            lineHeight: 1.5,
                          }}
                        >
                          {formatPronunciation(ayah.pronunciation)}
                        </p>
                      )}
                      {tr && (
                        <p
                          dir={isUrdu ? "rtl" : "ltr"}
                          lang={isUrdu ? "ur" : "en"}
                          className={`mt-3 mx-auto max-w-[92%] text-center [text-wrap:balance] break-words overflow-visible ${
                            isUrdu
                              ? "font-urdu text-[#F4EFE4]/80 py-0.5"
                              : "font-sans tracking-normal text-[#F4EFE4]/78"
                          }`}
                          style={{
                            fontSize: `${settings.translationFontSize}px`,
                            lineHeight: translationLineHeight,
                          }}
                        >
                          {tr}
                        </p>
                      )}
                    </div>
                    {renderBismillahDivider()}
                  </article>
                );
              }

              return (
                <article
                  key={ayah.number}
                  ref={(el) => {
                    if (el) ayahRefs.current.set(ayah.number, el);
                    else ayahRefs.current.delete(ayah.number);
                  }}
                  onClick={() => {
                    onSelectAyah(ayah.number);
                    setSelectedActionAyah((prev) =>
                      prev === ayah.number ? null : ayah.number
                    );
                  }}
                  style={
                    isHighlighted
                      ? { backgroundColor: bookHighlightBg }
                      : undefined
                  }
                  className={`-mx-3 px-3 py-5 cursor-pointer transition-colors overflow-visible ${
                    isHighlighted ? "rounded-xl" : "bg-transparent"
                  } ${seerah.id === 1 && ayah.number === 2 ? "!border-t-0" : ""}`}
                >
                  {/* Right-Aligned Arabic with Inline Ornamental Verse Medallion */}
                  <p
                    dir="rtl"
                    lang="ar"
                    className="w-full max-w-full min-w-0 pr-1.5 font-arabic text-right text-[#F7EFE0] break-words overflow-visible"
                    style={{
                      fontSize: `${settings.arabicFontSize}px`,
                      lineHeight: arabicLineHeight,
                    }}
                  >
                    {renderArabicContent(ayah, selectedActionAyah === ayah.number)}{" "}
                    <span className="relative inline-flex items-center justify-center align-middle mr-1.5 h-[1.35em] min-w-[1.35em] px-1 rounded-full border border-gold-300/40 text-[0.55em] leading-none font-sans text-gold-300/90 select-none">
                      {toArabicIndicDigits(ayah.number)}
                      {bookmarked && (
                        <span
                          aria-label="Bookmarked"
                          className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-[#E3C27A]"
                        />
                      )}
                    </span>
                  </p>

                  {/* Optional Quiet Pronunciation (only when explicitly enabled in Settings) */}
                  {settings.showPronunciation && ayah.pronunciation && (
                    <p
                      dir="ltr"
                      className="mt-2 text-left font-sans italic text-white/50 tracking-normal [word-spacing:0.02em] break-words"
                      style={{
                        fontSize: `${Math.max(12, settings.translationFontSize - 1)}px`,
                        lineHeight: 1.55,
                      }}
                    >
                      {formatPronunciation(ayah.pronunciation)}
                    </p>
                  )}

                  {/* Book-Style Translation */}
                  {tr && (
                    <p
                      dir={isUrdu ? "rtl" : "ltr"}
                      lang={isUrdu ? "ur" : "en"}
                      className={`mt-2.5 break-words overflow-visible ${
                        isUrdu
                          ? "font-urdu text-right text-[#F4EFE4]/84 py-1"
                          : "font-sans text-left tracking-normal [word-spacing:0.02em] text-[#F4EFE4]/80"
                      }`}
                      style={{
                        fontSize: `${settings.translationFontSize}px`,
                        lineHeight: translationLineHeight,
                      }}
                    >
                      {tr}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {/* Quiet Book-Style Pagination Link for Surah Al-Baqarah (2) */}
        {hasMorePages && !isLoading && (() => {
          const remainingCount = Math.max(0, totalVerses - verses.length);
          const loadLabel =
            remainingCount > 0 && remainingCount < 50
              ? isUrdu
                ? `${t.loadRemainingPrefix} (${remainingCount})`
                : `${t.loadRemainingPrefix} ${remainingCount} ${t.ayahs.toLowerCase()}`
              : t.loadNext50;
          return (
            <div className="pt-6 pb-4 flex justify-center" dir="ltr">
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={() => {
                  if (containerRef.current) {
                    pendingLoadMoreScrollTopRef.current = containerRef.current.scrollTop;
                  }
                  onLoadMore();
                }}
                className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-[12px] font-medium text-gold-200 hover:bg-white/[0.08] disabled:opacity-50 transition-colors"
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t.loadingNextAyahs}</span>
                  </>
                ) : (
                  <>
                    <span className={isUrdu ? "font-urdu text-[13px] leading-[1.4]" : ""}>
                      {loadLabel} ({verses.length} / {totalVerses})
                    </span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          );
        })()}
      </div>

      {/* Slim, Soft Bottom Scroll-Fade Scrim (keeps lower verse translations crisp & readable) */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-10"
        style={{ background: bottomFadeGradient }}
      />

      {/* Brief Bookmark Toast */}
      <AnimatePresence>
        {bookmarkToast && (
          <motion.div
            dir="ltr"
            initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            transition={{ duration: settings.reducedMotion ? 0 : 0.16 }}
            style={{
              bottom: selectedActionVerse
                ? isAudioCapsuleVisible
                  ? "calc(max(14px, env(safe-area-inset-bottom)) + 132px)"
                  : "calc(max(16px, env(safe-area-inset-bottom)) + 58px)"
                : isAudioCapsuleVisible
                ? "calc(max(14px, env(safe-area-inset-bottom)) + 76px)"
                : "max(18px, env(safe-area-inset-bottom))",
            }}
            className="pointer-events-none absolute inset-x-4 z-30 flex justify-center"
          >
            <div className="rounded-full border border-gold-300/30 bg-[#181A22]/94 px-3.5 py-1.5 text-[11.5px] font-medium text-gold-100 backdrop-blur-xl shadow-[0_10px_28px_rgba(0,0,0,0.65)]">
              {bookmarkToast}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact Single-Row Floating Tapped-Ayah Pill (360px-safe, stacks cleanly above AudioCapsule) */}
      <AnimatePresence>
        {selectedActionVerse && (
          <motion.div
            dir="ltr"
            initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: settings.reducedMotion ? 0 : 0.18 }}
            style={{
              bottom: isAudioCapsuleVisible
                ? "calc(max(14px, env(safe-area-inset-bottom)) + 68px)"
                : "max(16px, env(safe-area-inset-bottom))",
            }}
            className="absolute inset-x-2.5 z-30 flex flex-col items-center gap-1.5 pointer-events-none"
          >
            {/* Subtle Tap-a-Word discoverability micro-hint (matches floating bar theme cleanly) */}
            {selectedActionVerse.words && selectedActionVerse.words.length > 0 && (
              <span
                dir={isUrdu ? "rtl" : "ltr"}
                style={{ backgroundColor: "var(--surface-sheet)" }}
                className={`rounded-full border border-[var(--hairline)] px-3 py-0.5 text-[var(--ink-muted)] backdrop-blur-2xl shadow-[0_6px_18px_rgba(0,0,0,0.16)] ${
                  isUrdu ? "font-urdu text-[11px] leading-[1.6]" : "text-[10px]"
                }`}
              >
                {t.tapWordHint}
              </span>
            )}
            <div className="pointer-events-auto inline-flex max-w-full items-center gap-0.5 rounded-full border border-[var(--hairline)] bg-[var(--surface-sheet)] px-1.5 py-1 backdrop-blur-2xl shadow-[0_12px_36px_rgba(0,0,0,0.45)] text-[11.5px] font-medium">
              <span className="px-1.5 tabular-nums text-gold-300 font-semibold whitespace-nowrap">
                {selectedActionVerse.verseKey}
              </span>
              <span className="h-3.5 w-[1px] bg-white/15 shrink-0" />

              <button
                type="button"
                onClick={() => {
                  const target = selectedActionVerse.number;
                  setSelectedActionAyah(null);
                  onPlayFromAyah(target);
                }}
                aria-label="Play from ayah"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gold-200 hover:bg-white/[0.08] transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const arabicSnippet = resolveArabic(selectedActionVerse);
                  const trSnippet = resolveTranslation(selectedActionVerse);
                  const res = toggleBookmark({
                    ayahKey: selectedActionVerse.verseKey,
                    surahId: seerah.id,
                    ayahNumber: selectedActionVerse.number,
                    surahName: seerah.title.en,
                    arabicSnippet,
                    translationSnippet: trSnippet || undefined,
                  });
                  showToast(
                    res.saved
                      ? `Bookmarked ${selectedActionVerse.verseKey}`
                      : `Removed ${selectedActionVerse.verseKey}`
                  );
                }}
                aria-label={
                  isBookmarked(selectedActionVerse.verseKey)
                    ? `Remove bookmark ${selectedActionVerse.verseKey}`
                    : `Bookmark ${selectedActionVerse.verseKey}`
                }
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-white/[0.08] transition-colors ${
                  isBookmarked(selectedActionVerse.verseKey)
                    ? "text-[#E3C27A]"
                    : "text-white/75 hover:text-gold-200"
                }`}
              >
                <Bookmark
                  className={`w-4 h-4 ${
                    isBookmarked(selectedActionVerse.verseKey) ? "fill-current" : ""
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedActionAyah(null);
                  onOpenStory();
                }}
                className="min-h-[36px] inline-flex items-center gap-1 rounded-full px-2 text-[#F5EFE2] hover:bg-white/[0.08] transition-colors whitespace-nowrap"
              >
                <ScrollText className="w-3.5 h-3.5 text-gold-300 shrink-0" />
                <span className={isUrdu ? "font-urdu text-[12.5px] leading-[1.4]" : ""}>
                  {t.contextLabel}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedActionAyah(null);
                  onOpenShare();
                }}
                aria-label="Share ayah"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#F5EFE2] hover:bg-white/[0.08] hover:text-gold-200 transition-colors"
              >
                <Share2 className="w-4 h-4 text-gold-300" />
              </button>

              <button
                type="button"
                onClick={() => setSelectedActionAyah(null)}
                aria-label="Dismiss actions"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/45 hover:bg-white/10 hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
