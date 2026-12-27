"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  Loader2,
  Pause,
  Play,
  RefreshCw,
} from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import { useBookmarks } from "@/context/BookmarksContext";
import { SecondaryButton, PrimaryButton } from "./ui/Primitives";
import { formatPronunciation } from "@/lib/format-pronunciation";
import { getUiStrings } from "@/lib/i18n";
import type { WordAnchorRect } from "./WordTooltip";
import type {
  ApiErrorDiagnostic,
  ApiVerseItem,
  RomanSourceType,
  SeerahMetadata,
} from "@/types/surah";

const WORD_HINT_STORAGE_KEY = "living-quran-word-hint-seen-v1";

interface MoodReaderProps {
  seerah: SeerahMetadata;
  verses: ApiVerseItem[];
  totalVerses: number;
  hasMorePages: boolean;
  isLoadingMore: boolean;
  isLoading: boolean;
  isApiConfigured: boolean;
  romanSource: RomanSourceType;
  apiError?: string;
  diagnostic?: ApiErrorDiagnostic;
  isBlurred: boolean;
  selectedActionAyah: number | null;
  playingAyah: number | null;
  activeWordSelection: { ayahNumber: number; wordIndex: number } | null;
  isAudioPlaying: boolean;
  isBottomBarVisible: boolean;
  scrollToAyahRequest: { ayah: number; nonce: number } | null;
  onSelectAyah: (ayahNumber: number | null) => void;
  onVisibleAyahChange: (ayahNumber: number) => void;
  onSelectWord: (ayahNumber: number, wordIndex: number, rect: WordAnchorRect) => void;
  onOpenSurahs: () => void;
  onOpenSurah93Tafsir?: () => void;
  onToggleListen: () => void;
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

function cleanArabicText(raw: string): string {
  return raw.replace(/[\uE000-\uF8FF\u06DD]/g, "").replace(/\s+/g, " ").trim();
}

/**
 * Phase 3 Pure Reader:
 * - Listen button under the Surah title
 * - Bismillah strictly from existing seerah.bismillahPlaceholder (never repeated in Al-Fatihah, never in Surah 9)
 * - Same alignment for EVERY ayah (Arabic right, EN/Roman left, Urdu right; natural word spacing in Arabic-only)
 * - Scroll-based reading position tracking (syncs Home, Saved, and Picker)
 * - One-time-ever inline "Tap any word" hint (never floating)
 * - Generous bottom padding so the last ayah is never hidden behind the bottom bar
 * - Token-only, zero hardcoded hex, zero hardcoded English
 */
export function MoodReader({
  seerah,
  verses,
  totalVerses,
  hasMorePages,
  isLoadingMore,
  isLoading,
  isApiConfigured,
  romanSource,
  apiError,
  diagnostic,
  isBlurred,
  selectedActionAyah,
  playingAyah,
  activeWordSelection,
  isAudioPlaying,
  isBottomBarVisible,
  scrollToAyahRequest,
  onSelectAyah,
  onVisibleAyahChange,
  onSelectWord,
  onOpenSurahs,
  onOpenSurah93Tafsir,
  onToggleListen,
  onRetry,
  onLoadMore,
  onScrollChange,
}: MoodReaderProps) {
  const { settings, updateSetting } = useSettings();
  const { isBookmarked } = useBookmarks();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const ayahRefs = useRef<Map<number, HTMLElement>>(new Map());
  const handledScrollNonceRef = useRef<number | null>(null);
  const pendingLoadMoreScrollTopRef = useRef<number | null>(null);
  const scrollTrackTimerRef = useRef<number | null>(null);
  const suppressScrollTrackUntilRef = useRef<number>(0);
  const lastReportedVisibleRef = useRef<number>(1);

  const [hasSeenWordHint, setHasSeenWordHint] = useState(true);

  const lang = settings.lang;
  const t = getUiStrings(lang);
  const isUrdu = lang === "ur";

  // Load one-time word hint flag once
  useEffect(() => {
    try {
      const seen = window.localStorage.getItem(WORD_HINT_STORAGE_KEY);
      setHasSeenWordHint(seen === "1");
    } catch {
      setHasSeenWordHint(true);
    }
  }, []);

  const markWordHintSeen = useCallback(() => {
    setHasSeenWordHint(true);
    try {
      window.localStorage.setItem(WORD_HINT_STORAGE_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Reset scroll cleanly ONLY when Surah changes (unless jumping to a specific ayah)
  useEffect(() => {
    pendingLoadMoreScrollTopRef.current = null;
    lastReportedVisibleRef.current = 1;
    if (containerRef.current && !scrollToAyahRequest) {
      suppressScrollTrackUntilRef.current = Date.now() + 400;
      containerRef.current.scrollTo({ top: 0, behavior: "auto" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seerah.id]);

  // Auto-scroll currently reciting ayah into view when Auto-scroll is enabled
  useEffect(() => {
    if (!playingAyah || !settings.autoScroll) return;
    const el = ayahRefs.current.get(playingAyah);
    if (el) {
      suppressScrollTrackUntilRef.current = Date.now() + 500;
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

    const container = containerRef.current;
    if (!container) return;

    if (scrollToAyahRequest.ayah === 1) {
      handledScrollNonceRef.current = scrollToAyahRequest.nonce;
      suppressScrollTrackUntilRef.current = Date.now() + 600;
      lastReportedVisibleRef.current = 1;
      container.scrollTo({
        top: 0,
        behavior: settings.reducedMotion ? "auto" : "smooth",
      });
      return;
    }

    const el = ayahRefs.current.get(scrollToAyahRequest.ayah);
    if (el) {
      handledScrollNonceRef.current = scrollToAyahRequest.nonce;
      suppressScrollTrackUntilRef.current = Date.now() + 700;
      lastReportedVisibleRef.current = scrollToAyahRequest.ayah;
      window.requestAnimationFrame(() => {
        if (!containerRef.current || !el.isConnected) return;
        const containerRect = containerRef.current.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        const upperOffset = Math.min(100, containerRef.current.clientHeight * 0.14);
        const desiredTop =
          containerRef.current.scrollTop + (elRect.top - containerRect.top) - upperOffset;
        containerRef.current.scrollTo({
          top: Math.max(0, desiredTop),
          behavior: settings.reducedMotion ? "auto" : "smooth",
        });
      });
    }
  }, [scrollToAyahRequest, verses.length, settings.reducedMotion]);

  // Keep user anchored smoothly when "Load next ayahs" appends verses
  useEffect(() => {
    if (pendingLoadMoreScrollTopRef.current === null || !containerRef.current) return;
    const savedTop = pendingLoadMoreScrollTopRef.current;
    pendingLoadMoreScrollTopRef.current = null;
    suppressScrollTrackUntilRef.current = Date.now() + 400;
    window.requestAnimationFrame(() => {
      if (containerRef.current) {
        containerRef.current.scrollTo({ top: savedTop, behavior: "auto" });
      }
    });
  }, [verses.length]);

  useEffect(() => {
    return () => {
      if (scrollTrackTimerRef.current) window.clearTimeout(scrollTrackTimerRef.current);
    };
  }, []);

  // Scroll-based reading position tracking (updates lastRead on scroll, not only on tap)
  const handleContainerScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const container = e.currentTarget;
    onScrollChange?.(container.scrollTop > 16);

    if (isLoading || verses.length === 0) return;
    if (Date.now() < suppressScrollTrackUntilRef.current) return;

    if (scrollTrackTimerRef.current) {
      window.clearTimeout(scrollTrackTimerRef.current);
    }

    scrollTrackTimerRef.current = window.setTimeout(() => {
      if (!containerRef.current || Date.now() < suppressScrollTrackUntilRef.current) return;
      const containerRect = containerRef.current.getBoundingClientRect();
      const readingLineY = containerRect.top + 88;

      let detectedAyah: number | null = null;
      for (const verse of verses) {
        const el = ayahRefs.current.get(verse.number);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.bottom >= readingLineY) {
          detectedAyah = verse.number;
          break;
        }
      }

      if (detectedAyah !== null && detectedAyah !== lastReportedVisibleRef.current) {
        lastReportedVisibleRef.current = detectedAyah;
        onVisibleAyahChange(detectedAyah);
      }
    }, 180);
  };

  // Canonical Bismillah strictly from existing data (never typed inline, never in Al-Fatihah 1 or At-Tawbah 9)
  const bismillahFromData = seerah.bismillahPlaceholder
    ? cleanArabicText(seerah.bismillahPlaceholder)
    : "";
  const showBismillahHeader =
    settings.showBismillah !== false &&
    seerah.id !== 1 &&
    seerah.id !== 9 &&
    bismillahFromData.length > 0;

  const hasLocalRoman = Object.keys(seerah.romanUrduLocal ?? {}).length > 0;
  const isRomanUnavailable =
    !isLoading &&
    lang === "roman" &&
    !hasLocalRoman &&
    isApiConfigured &&
    !apiError &&
    romanSource === "unavailable";

  const useIndoPak =
    settings.arabicScript === "indopak" || (settings.arabicScript === "auto" && isUrdu);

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
      useIndoPak && ayah.textIndopakNastaleeq ? ayah.textIndopakNastaleeq : ayah.textUthmani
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

  const renderArabicContent = (ayah: ApiVerseItem, isSelectedForWords: boolean) => {
    const isWordActiveInAyah = activeWordSelection?.ayahNumber === ayah.number;
    if ((isSelectedForWords || isWordActiveInAyah) && ayah.words && ayah.words.length > 0) {
      return ayah.words.map((w, idx) => {
        const isTappedWord = isWordActiveInAyah && activeWordSelection?.wordIndex === idx;
        return (
          <Fragment key={w.id || `${ayah.number}-${idx}`}>
            <span
              data-word-index={idx}
              data-ayah-word={`${ayah.number}:${idx}`}
              onClick={(e) => {
                e.stopPropagation();
                markWordHintSeen();
                const rect = e.currentTarget.getBoundingClientRect();
                onSelectWord(ayah.number, idx, {
                  top: rect.top,
                  bottom: rect.bottom,
                  left: rect.left,
                  right: rect.right,
                });
              }}
              className={`inline cursor-pointer rounded px-0.5 transition-colors underline-offset-4 [box-decoration-break:clone] [-webkit-box-decoration-break:clone] ${
                isTappedWord
                  ? "bg-[var(--accent-soft)] text-[var(--accent)] underline decoration-[var(--accent)]"
                  : "hover:underline decoration-[var(--accent-border)]"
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

  const handleToggleAyahSelection = (ayahNumber: number) => {
    if (selectedActionAyah === ayahNumber) {
      if (!hasSeenWordHint) markWordHintSeen();
      onSelectAyah(null);
    } else {
      lastReportedVisibleRef.current = ayahNumber;
      onSelectAyah(ayahNumber);
    }
  };

  const hasVerses = verses.length > 0;
  const showLoadError = !isLoading && (!hasVerses || Boolean(apiError));

  return (
    <div
      className={`relative flex-1 min-h-0 flex flex-col pt-14 bg-[var(--bg)] text-[var(--text)] ${
        isBlurred ? "pointer-events-none" : ""
      }`}
    >
      {/* Main Scrollable Reader Canvas */}
      <div
        ref={containerRef}
        onScroll={handleContainerScroll}
        className={`flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 pt-4 ${
          isBottomBarVisible ? "pb-48" : "pb-28"
        }`}
      >
        {/* Surah Opener + Listen Button (Listen hidden when verses failed to load) */}
        <div className="pb-6 text-center space-y-2">
          <button
            type="button"
            onClick={onOpenSurahs}
            aria-label={t.allSurahsAndJuz}
            className="mx-auto block focus:outline-none hover:opacity-85 transition-opacity"
          >
            <h1
              dir="rtl"
              lang="ar"
              style={{ fontSize: "clamp(2rem, 7vw, 2.6rem)", lineHeight: 1.5 }}
              className="font-arabic text-[var(--text)] overflow-visible"
            >
              {seerah.arabicName}
            </h1>
          </button>

          <div dir={isUrdu ? "rtl" : "ltr"}>
            {isUrdu ? (
              <p className="urdu-nastaliq text-[13px] text-[var(--muted)] inline-flex items-center justify-center gap-2">
                <span>
                  {t.surahSingular}{" "}
                  <bdi dir="ltr" className="tabular-nums font-sans text-[12.5px]">
                    {seerah.id}
                  </bdi>
                </span>
                <span className="opacity-50">·</span>
                <span>{seerah.eraTheme === "madani" ? t.madani : t.makki}</span>
                <span className="opacity-50">·</span>
                <span>
                  <bdi dir="ltr" className="tabular-nums font-sans text-[12.5px]">
                    {seerah.ayahCount}
                  </bdi>{" "}
                  {t.ayahs}
                </span>
              </p>
            ) : (
              <p className="text-[13px] text-[var(--muted)] tabular-nums">
                {t.surahSingular} {seerah.id} ·{" "}
                {seerah.eraTheme === "madani" ? t.madani : t.makki} · {seerah.ayahCount}{" "}
                {t.ayahs.toLowerCase()}
              </p>
            )}
          </div>

          {hasVerses && !isLoading && (
            <div className="pt-2 flex flex-col items-center gap-2">
              <div dir="ltr" className="flex justify-center">
                <SecondaryButton onClick={onToggleListen} className="rounded-full px-5">
                  {isAudioPlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-current text-[var(--accent)]" />
                      <span className={isUrdu ? "font-urdu text-[13.5px] leading-[1.6]" : ""}>
                        {t.pause}
                      </span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current text-[var(--accent)]" />
                      <span className={isUrdu ? "font-urdu text-[13.5px] leading-[1.6]" : ""}>
                        {t.listen}
                      </span>
                    </>
                  )}
                </SecondaryButton>
              </div>

              {seerah.id === 93 && onOpenSurah93Tafsir && (
                <button
                  type="button"
                  onClick={onOpenSurah93Tafsir}
                  className={
                    isUrdu
                      ? "urdu-nastaliq min-h-[36px] px-3 text-[13.5px] text-[var(--muted)] hover:text-[var(--text)] transition-colors"
                      : "min-h-[36px] px-3 text-[13px] text-[var(--muted)] hover:text-[var(--text)] transition-colors"
                  }
                >
                  {isUrdu ? "تفسیر و پس منظر ‹" : "Tafsir & Context ›"}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Quiet Roman Urdu Notice (when no local Roman translation exists) */}
        {hasVerses && isRomanUnavailable && settings.showTranslation && (
          <div
            dir="ltr"
            className="mb-5 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-4 py-3 text-center space-y-2"
          >
            <p className="text-[13px] text-[var(--muted)]">{t.showPronunciationHint}</p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => updateSetting("lang", "en")}
                className="min-h-[36px] rounded-lg border border-[var(--hairline)] bg-[var(--surface-elevated)] px-3 text-[13px] font-medium text-[var(--text)]"
              >
                English
              </button>
              <button
                type="button"
                onClick={() => updateSetting("lang", "ur")}
                className="min-h-[36px] rounded-lg border border-[var(--hairline)] bg-[var(--surface-elevated)] px-3 font-urdu text-[14px] leading-[1.5] text-[var(--text)]"
              >
                اردو
              </button>
            </div>
          </div>
        )}

        {/* Standalone Bismillah (hidden on load failure; never in Al-Fatihah 1 or At-Tawbah 9) */}
        {hasVerses && !isLoading && showBismillahHeader && (
          <div className="my-5 py-3 border-y border-[var(--hairline)] text-center">
            <p
              dir="rtl"
              lang="ar"
              className="font-arabic text-[23px] leading-[2.1] text-[var(--text)] overflow-visible"
            >
              {bismillahFromData}
            </p>
          </div>
        )}

        {/* Loading State OR Localized Load-Failure State (ZERO placeholder ayahs or numbers!) */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-[var(--muted)]">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--accent)]" />
            <span className={isUrdu ? "urdu-nastaliq text-[14px]" : "text-[13px]"}>
              {t.loadingVerse}
            </span>
          </div>
        ) : showLoadError ? (
          <div
            dir={isUrdu ? "rtl" : "ltr"}
            className="mx-auto my-10 max-w-[320px] rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-6 text-center space-y-4"
          >
            <AlertCircle className="mx-auto w-6 h-6 text-[var(--accent)]" />
            <p
              className={
                isUrdu
                  ? "urdu-nastaliq text-[14.5px] text-[var(--text)]"
                  : "text-[14px] leading-relaxed text-[var(--text)]"
              }
            >
              {t.loadErrorMessage}
            </p>
            <PrimaryButton onClick={onRetry} className="w-full">
              <RefreshCw className="w-4 h-4" />
              <span className={isUrdu ? "font-urdu text-[14px] leading-[1.6]" : ""}>
                {t.retry}
              </span>
            </PrimaryButton>
          </div>
        ) : !settings.showTranslation ? (
          /* ARABIC-ONLY VIEW: natural word spacing (text-right, NO text-justify stretched gaps) */
          <article
            dir="rtl"
            lang="ar"
            className="font-arabic text-right text-[var(--text)] overflow-visible"
            style={{
              fontSize: `${settings.arabicFontSize}px`,
              lineHeight: Math.max(useIndoPak ? 2.5 : 2.25, arabicLineHeight),
            }}
          >
            {verses.map((ayah) => {
              const isSelected = selectedActionAyah === ayah.number;
              const isHighlighted = isSelected || playingAyah === ayah.number;
              const bookmarked = isBookmarked(ayah.verseKey);
              return (
                <span
                  key={ayah.number}
                  data-ayah-number={ayah.number}
                  data-ayah-key={ayah.verseKey}
                  ref={(el) => {
                    if (el) ayahRefs.current.set(ayah.number, el);
                    else ayahRefs.current.delete(ayah.number);
                  }}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleToggleAyahSelection(ayah.number)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleToggleAyahSelection(ayah.number);
                    }
                  }}
                  className={`inline cursor-pointer touch-manipulation rounded-md px-0.5 transition-colors focus:outline-none [box-decoration-break:clone] [-webkit-box-decoration-break:clone] ${
                    isHighlighted ? "bg-[var(--accent-soft)]" : "bg-transparent"
                  }`}
                >
                  {renderArabicContent(ayah, isSelected)}{" "}
                  <span className="relative inline-flex items-center justify-center align-middle mx-1 h-[1.35em] min-w-[1.35em] px-1 rounded-full border border-[var(--accent-border)] text-[0.55em] leading-none font-sans text-[var(--accent)] select-none">
                    {toArabicIndicDigits(ayah.number)}
                    {bookmarked && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
                      />
                    )}
                  </span>{" "}
                </span>
              );
            })}

            {/* One-time-ever inline word hint when an ayah is selected in Arabic-only view */}
            {!hasSeenWordHint && selectedActionAyah !== null && (
              <p
                dir={isUrdu ? "rtl" : "ltr"}
                className={`mt-4 text-[13px] font-sans text-[var(--muted)] ${
                  isUrdu ? "urdu-nastaliq text-right" : "text-left"
                }`}
              >
                {t.tapWordHintOnce}
              </p>
            )}
          </article>
        ) : (
          /* VERSE VIEW: exact same alignment for EVERY ayah (including Al-Fatihah 1:1) */
          <div className="divide-y divide-[var(--hairline)]">
            {verses.map((ayah) => {
              const isSelected = selectedActionAyah === ayah.number;
              const isHighlighted = isSelected || playingAyah === ayah.number;
              const bookmarked = isBookmarked(ayah.verseKey);
              const tr = resolveTranslation(ayah);
              const showOneTimeHintHere =
                !hasSeenWordHint && isSelected && Boolean(ayah.words && ayah.words.length > 0);

              return (
                <article
                  key={ayah.number}
                  data-ayah-number={ayah.number}
                  data-ayah-key={ayah.verseKey}
                  ref={(el) => {
                    if (el) ayahRefs.current.set(ayah.number, el);
                    else ayahRefs.current.delete(ayah.number);
                  }}
                  onClick={() => handleToggleAyahSelection(ayah.number)}
                  className={`-mx-3 px-3 py-5 cursor-pointer transition-colors overflow-visible ${
                    isHighlighted ? "rounded-xl bg-[var(--accent-soft)]" : "bg-transparent"
                  }`}
                >
                  {/* Arabic: always right-aligned */}
                  <p
                    dir="rtl"
                    lang="ar"
                    className="w-full max-w-full min-w-0 font-arabic text-right text-[var(--text)] break-words overflow-visible"
                    style={{
                      fontSize: `${settings.arabicFontSize}px`,
                      lineHeight: arabicLineHeight,
                    }}
                  >
                    {renderArabicContent(ayah, isSelected)}{" "}
                    <span className="relative inline-flex items-center justify-center align-middle mr-1.5 h-[1.35em] min-w-[1.35em] px-1 rounded-full border border-[var(--accent-border)] text-[0.55em] leading-none font-sans text-[var(--accent)] select-none">
                      {toArabicIndicDigits(ayah.number)}
                      {bookmarked && (
                        <span
                          aria-hidden="true"
                          className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
                        />
                      )}
                    </span>
                  </p>

                  {/* Optional Pronunciation (only when explicitly enabled in Settings) */}
                  {settings.showPronunciation && ayah.pronunciation && (
                    <p
                      dir="ltr"
                      className="mt-2 text-left font-sans italic text-[var(--muted)] break-words"
                      style={{
                        fontSize: `${Math.max(12, settings.translationFontSize - 1)}px`,
                        lineHeight: 1.55,
                      }}
                    >
                      {formatPronunciation(ayah.pronunciation)}
                    </p>
                  )}

                  {/* Translation: left-aligned for EN/Roman, right-aligned for Urdu */}
                  {tr && (
                    <p
                      dir={isUrdu ? "rtl" : "ltr"}
                      lang={isUrdu ? "ur" : "en"}
                      className={`mt-2.5 break-words overflow-visible ${
                        isUrdu
                          ? "font-urdu text-right text-[var(--muted)] py-1"
                          : "font-sans text-left text-[var(--muted)]"
                      }`}
                      style={{
                        fontSize: `${settings.translationFontSize}px`,
                        lineHeight: translationLineHeight,
                      }}
                    >
                      {tr}
                    </p>
                  )}

                  {/* One-time-ever inline hint (never floating over controls) */}
                  {showOneTimeHintHere && (
                    <p
                      dir={isUrdu ? "rtl" : "ltr"}
                      className={`mt-2 text-[12px] text-[var(--accent)] ${
                        isUrdu ? "urdu-nastaliq text-right" : "text-left"
                      }`}
                    >
                      {t.tapWordHintOnce}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination button for longer Surahs (e.g., Al-Baqarah) */}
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
              <SecondaryButton
                disabled={isLoadingMore}
                onClick={() => {
                  if (containerRef.current) {
                    pendingLoadMoreScrollTopRef.current = containerRef.current.scrollTop;
                  }
                  onLoadMore();
                }}
                className="rounded-full"
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.loadingNextAyahs}</span>
                  </>
                ) : (
                  <>
                    <span className={isUrdu ? "font-urdu text-[13px] leading-[1.5]" : ""}>
                      {loadLabel} ({verses.length} / {totalVerses})
                    </span>
                    <ChevronDown className="w-4 h-4" />
                  </>
                )}
              </SecondaryButton>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
