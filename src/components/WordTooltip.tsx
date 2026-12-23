"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import wordRootsData from "@/data/word-roots.json";
import { formatPronunciation } from "@/lib/format-pronunciation";
import { getUiStrings } from "@/lib/i18n";
import type { ApiWordItem, LanguageCode, LocalizedText } from "@/types/surah";

interface RootOccurrence {
  surahId: number;
  ayah: number;
  label: string;
}

interface VerifiedRootEntry {
  id: string;
  root: string;
  translit: string;
  concept: LocalizedText;
  matchForms: string[];
  occurrences: RootOccurrence[];
}

interface WordTooltipProps {
  word: ApiWordItem | null;
  currentSurahId: number;
  currentAyahNumber: number;
  wordIndex: number;
  totalWords: number;
  useIndoPak: boolean;
  lang: LanguageCode;
  apiEnvironment?: "production" | "prelive";
  reducedMotion: boolean;
  onClose: () => void;
  onPrevWord: () => void;
  onNextWord: () => void;
  onJumpToAyah: (surahId: number, ayahNumber: number) => void;
}

const VERIFIED_ROOTS = wordRootsData.roots as VerifiedRootEntry[];

/**
 * Strips Arabic diacritics, small Quranic marks, tatweel, and normalizes alef/ya forms
 * for exact matching against verified entries in word-roots.json.
 * Never guesses or fabricates roots for unmatched words.
 */
function normalizeArabicToken(raw: string): string {
  return raw
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\uE000-\uF8FF]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ة")
    .trim();
}

function findVerifiedRoot(word: ApiWordItem): VerifiedRootEntry | null {
  const candidates = [
    normalizeArabicToken(word.textUthmani),
    normalizeArabicToken(word.textIndopak),
  ].filter(Boolean);

  for (const token of candidates) {
    const variants = [token];
    if (token.length > 3 && /^[وفبل]/.test(token)) {
      variants.push(token.slice(1));
    }

    for (const rootEntry of VERIFIED_ROOTS) {
      for (const form of rootEntry.matchForms) {
        const normForm = normalizeArabicToken(form);
        if (variants.includes(normForm)) {
          return rootEntry;
        }
      }
    }
  }
  return null;
}

function formatStandaloneTranslit(raw: string): string {
  const formatted = formatPronunciation(raw);
  // Normalize bare leading "l-" (elided definite article from continuous recitation) -> "al-"
  return formatted.replace(/^l-/, "al-");
}

export function WordTooltip({
  word,
  currentSurahId,
  currentAyahNumber,
  wordIndex,
  totalWords,
  useIndoPak,
  lang,
  apiEnvironment = "prelive",
  reducedMotion,
  onClose,
  onPrevWord,
  onNextWord,
  onJumpToAyah,
}: WordTooltipProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const isUrdu = lang === "ur";
  const t = getUiStrings(lang);
  const isPrelive = apiEnvironment !== "production";
  const matchedRoot = word ? findVerifiedRoot(word) : null;
  const isWordGlossUrdu =
    word?.translationLanguage === "urdu" ||
    Boolean(word?.translation && /[\u0600-\u06FF]/.test(word.translation));

  const hasPrev = wordIndex > 0;
  const hasNext = wordIndex < totalWords - 1;

  // Escape key dismissal + focus management
  useEffect(() => {
    if (!word) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const raf = window.requestAnimationFrame(() => {
      if (dialogRef.current && !dialogRef.current.contains(document.activeElement)) {
        dialogRef.current.focus({ preventScroll: true });
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      } else if (e.key === "ArrowLeft" && hasNext) {
        e.preventDefault();
        onNextWord();
      } else if (e.key === "ArrowRight" && hasPrev) {
        e.preventDefault();
        onPrevWord();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", handleKeyDown);
      if (previousFocusRef.current && previousFocusRef.current.isConnected) {
        previousFocusRef.current.focus({ preventScroll: true });
      }
    };
  }, [word, hasNext, hasPrev, onClose, onNextWord, onPrevWord]);

  return (
    <AnimatePresence>
      {word && (
        <div className="pointer-events-none absolute inset-0 z-40 flex flex-col justify-end">
          {/* Ultra-light translucent scrim (NO blur) so the verse above stays crisp & readable */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.14 }}
            onClick={onClose}
            className="pointer-events-auto absolute inset-0 bg-black/20"
          />

          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Word meaning and root"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
            transition={{ duration: reducedMotion ? 0 : 0.16 }}
            className="pointer-events-auto relative z-10 mx-3 mb-[max(14px,env(safe-area-inset-bottom))] rounded-[22px] border border-[var(--hairline)] bg-[var(--surface-sheet)] px-4 pt-3.5 pb-2.5 backdrop-blur-2xl shadow-[0_14px_42px_rgba(0,0,0,0.68)] space-y-2.5 focus:outline-none"
          >
            {/* Compact, Balanced Top Row (Mirrored cleanly in Urdu, zero empty right gap) */}
            <div
              dir={isUrdu ? "rtl" : "ltr"}
              className="flex items-center justify-between gap-3 overflow-visible"
            >
              {/* Prominent Arabic Word */}
              <p
                dir="rtl"
                lang="ar"
                className="font-arabic text-[26px] leading-[1.65] text-gold-200 shrink-0"
              >
                {useIndoPak && word.textIndopak ? word.textIndopak : word.textUthmani}
              </p>

              {/* Meaning + Pronunciation grouped neatly beside the Arabic word */}
              <div className="flex-1 min-w-0 space-y-0.5 overflow-visible">
                {word.translation && (
                  <div className="flex flex-wrap items-center gap-1.5 overflow-visible">
                    <p
                      dir={isWordGlossUrdu ? "rtl" : "ltr"}
                      className={
                        isWordGlossUrdu
                          ? "font-urdu text-[15px] leading-[2.15] pb-0.5 font-medium text-[#F5EFE2] overflow-visible"
                          : "text-[13.5px] leading-[1.45] font-medium text-[#F5EFE2]"
                      }
                    >
                      {word.translation}
                    </p>
                    {isUrdu && !isWordGlossUrdu && (
                      <span className="rounded-full border border-[var(--hairline)] bg-white/[0.05] px-1.5 py-0.5 text-[9.5px] font-medium text-white/55 shrink-0">
                        EN
                      </span>
                    )}
                  </div>
                )}
                {word.transliteration && (
                  <p className="text-[11.5px] italic text-white/55 truncate">
                    <bdi dir="ltr">{formatStandaloneTranslit(word.transliteration)}</bdi>
                  </p>
                )}
              </div>

              {/* Quiet Close Button */}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close word tooltip"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white/55 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Verified Root & Connected Ayahs (ONLY rendered when matched in word-roots.json) */}
            {matchedRoot && (
              <div className="pt-2.5 border-t border-[var(--hairline)] space-y-2">
                <div dir="ltr" className="flex items-center justify-between gap-2">
                  <span
                    className={
                      isUrdu
                        ? "urdu-nastaliq text-[12.5px] font-semibold text-gold-300/85"
                        : "text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/85"
                    }
                  >
                    {t.arabicRootHeading}
                  </span>
                  <span
                    dir="rtl"
                    lang="ar"
                    className="rounded-full border border-gold-300/35 bg-gold-400/12 px-2.5 py-0.5 font-arabic text-[14.5px] text-gold-200"
                  >
                    {matchedRoot.root}
                  </span>
                </div>

                <p
                  dir={isUrdu ? "rtl" : "ltr"}
                  className={
                    isUrdu
                      ? "urdu-nastaliq text-[13.5px] text-white/80"
                      : "text-[12px] leading-relaxed text-white/75"
                  }
                >
                  {matchedRoot.concept[lang]}
                </p>

                <div dir="ltr" className="flex flex-wrap items-center gap-1.5">
                  {matchedRoot.occurrences.map((occ) => {
                    const locked = isPrelive && occ.surahId > 2;
                    const isCurrentAyah =
                      occ.surahId === currentSurahId && occ.ayah === currentAyahNumber;
                    return (
                      <button
                        key={occ.label}
                        type="button"
                        disabled={locked || isCurrentAyah}
                        onClick={() => {
                          onClose();
                          onJumpToAyah(occ.surahId, occ.ayah);
                        }}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          isCurrentAyah
                            ? "border-gold-300/50 bg-gold-400/15 text-gold-100 cursor-default"
                            : locked
                            ? "border-[var(--hairline)] bg-white/[0.02] text-white/35 cursor-default"
                            : "border-[var(--hairline)] bg-white/[0.05] text-gold-200 hover:border-gold-300/45"
                        }`}
                      >
                        {occ.label}
                        {isCurrentAyah ? " · here" : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Word-by-Word Stepping Row (RTL-matched: Left ‹ = Next Arabic word, Right › = Prev Arabic word) */}
            {totalWords > 1 && (
              <div
                dir="ltr"
                className="flex items-center justify-between border-t border-[var(--hairline)] pt-1.5 -mx-1"
              >
                <button
                  type="button"
                  disabled={!hasNext}
                  onClick={onNextWord}
                  aria-label="Next Arabic word"
                  className="inline-flex min-h-[40px] min-w-[44px] items-center justify-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium text-white/75 hover:bg-white/[0.06] hover:text-gold-200 disabled:opacity-25 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                  <span className={isUrdu ? "font-urdu text-[12px] leading-[1.4]" : ""}>
                    {isUrdu ? "اگلا لفظ" : "Next"}
                  </span>
                </button>

                <span className="text-[11px] tabular-nums text-white/45 select-none">
                  {wordIndex + 1} / {totalWords}
                </span>

                <button
                  type="button"
                  disabled={!hasPrev}
                  onClick={onPrevWord}
                  aria-label="Previous Arabic word"
                  className="inline-flex min-h-[40px] min-w-[44px] items-center justify-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium text-white/75 hover:bg-white/[0.06] hover:text-gold-200 disabled:opacity-25 transition-colors"
                >
                  <span className={isUrdu ? "font-urdu text-[12px] leading-[1.4]" : ""}>
                    {isUrdu ? "پچھلا لفظ" : "Prev"}
                  </span>
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
