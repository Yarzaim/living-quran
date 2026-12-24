"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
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

export interface WordAnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

interface WordTooltipProps {
  word: ApiWordItem | null;
  anchorRect: WordAnchorRect | null;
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
  return formatPronunciation(raw).replace(/^l-/, "al-");
}

/**
 * Non-obscuring Word Popover (Phase 3):
 * - Dynamically positions ABOVE or BELOW the tapped word's rect so it NEVER covers the tapped word
 *   and NEVER overflows off screen (even on the first or last visible line).
 * - Shows roots & related ayahs ONLY from existing word-roots.json data.
 * - Labels stepping arrows clearly as "Next word" (left) / "Previous word" (right) in RTL order.
 * - Token-only styling, zero hardcoded hex, Escape + arrow-key support.
 */
export function WordTooltip({
  word,
  anchorRect,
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
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [topPx, setTopPx] = useState<number | null>(null);

  const isUrdu = lang === "ur";
  const t = getUiStrings(lang);
  const isPrelive = apiEnvironment !== "production";
  const matchedRoot = word ? findVerifiedRoot(word) : null;
  const isWordGlossUrdu =
    word?.translationLanguage === "urdu" ||
    Boolean(word?.translation && /[\u0600-\u06FF]/.test(word.translation));

  const hasPrev = wordIndex > 0;
  const hasNext = wordIndex < totalWords - 1;

  // Measure live active word element & frame bounds so the popover NEVER covers the tapped word
  // or goes off-screen (even on first/last visible lines or when stepping across wrapped lines)
  useLayoutEffect(() => {
    if (!word || !overlayRef.current || !dialogRef.current) {
      setTopPx(null);
      return;
    }

    const frameRect = overlayRef.current.getBoundingClientRect();
    const popHeight = dialogRef.current.getBoundingClientRect().height;
    const safeTop = 64; // below 56px Reader header
    const safeBottom = frameRect.height - 16;
    const gap = 12;

    // Prefer live DOM rect of the currently active word token over any stale click rect
    const liveWordEl = document.querySelector<HTMLElement>(
      `[data-ayah-word="${currentAyahNumber}:${wordIndex}"]`
    );
    const liveRect = liveWordEl ? liveWordEl.getBoundingClientRect() : anchorRect;

    if (!liveRect) {
      setTopPx(Math.max(safeTop, safeBottom - popHeight));
      return;
    }

    const wordTopInFrame = liveRect.top - frameRect.top;
    const wordBottomInFrame = liveRect.bottom - frameRect.top;
    const spaceBelow = safeBottom - (wordBottomInFrame + gap);
    const spaceAbove = wordTopInFrame - gap - safeTop;

    let computedTop: number;
    if (spaceBelow >= popHeight) {
      computedTop = wordBottomInFrame + gap;
    } else if (spaceAbove >= popHeight) {
      computedTop = wordTopInFrame - gap - popHeight;
    } else if (spaceBelow >= spaceAbove) {
      computedTop = Math.min(safeBottom - popHeight, wordBottomInFrame + gap);
    } else {
      computedTop = Math.max(safeTop, wordTopInFrame - gap - popHeight);
    }

    computedTop = Math.max(safeTop, Math.min(safeBottom - popHeight, computedTop));
    setTopPx(computedTop);
  }, [word, anchorRect, matchedRoot, currentAyahNumber, wordIndex]);

  // Escape & arrow key handling + focus management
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
        <div ref={overlayRef} className="pointer-events-none absolute inset-0 z-40">
          {/* Click-away layer (transparent so tapped word remains 100% legible) */}
          <div
            onClick={onClose}
            className="pointer-events-auto absolute inset-0 bg-transparent"
          />

          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={t.arabicRootHeading}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
            transition={{ duration: reducedMotion ? 0 : 0.14 }}
            style={
              topPx !== null
                ? { top: `${topPx}px` }
                : { bottom: "max(16px, env(safe-area-inset-bottom))" }
            }
            className="pointer-events-auto absolute inset-x-3 z-10 max-h-[60%] overflow-y-auto no-scrollbar rounded-2xl border border-[var(--accent-border)] bg-[var(--surface-elevated)] px-4 pt-3 pb-2 text-[var(--text)] shadow-lg space-y-2.5 focus:outline-none"
          >
            {/* Top Row: Arabic Word + Meaning + Close */}
            <div
              dir={isUrdu ? "rtl" : "ltr"}
              className="flex items-center justify-between gap-3 overflow-visible"
            >
              <p
                dir="rtl"
                lang="ar"
                className="font-arabic text-[26px] leading-[1.6] text-[var(--accent)] shrink-0"
              >
                {useIndoPak && word.textIndopak ? word.textIndopak : word.textUthmani}
              </p>

              <div className="flex-1 min-w-0 space-y-0.5 overflow-visible">
                {word.translation && (
                  <p
                    dir={isWordGlossUrdu ? "rtl" : "ltr"}
                    className={
                      isWordGlossUrdu
                        ? "font-urdu text-[15px] leading-[2.15] font-medium text-[var(--text)] overflow-visible"
                        : "text-[14px] leading-[1.45] font-medium text-[var(--text)]"
                    }
                  >
                    {word.translation}
                  </p>
                )}
                {word.transliteration && (
                  <p className="text-[12px] italic text-[var(--muted)] truncate">
                    <bdi dir="ltr">{formatStandaloneTranslit(word.transliteration)}</bdi>
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={t.close}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Verified Root & Related Ayahs (strictly from word-roots.json) */}
            {matchedRoot && (
              <div className="pt-2.5 border-t border-[var(--hairline)] space-y-2">
                <div dir={isUrdu ? "rtl" : "ltr"} className="flex items-center justify-between gap-2">
                  <span
                    className={
                      isUrdu
                        ? "urdu-nastaliq text-[13px] font-medium text-[var(--muted)]"
                        : "text-[12px] font-medium text-[var(--muted)]"
                    }
                  >
                    {t.arabicRootHeading}
                  </span>
                  <span
                    dir="rtl"
                    lang="ar"
                    className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-arabic text-[15px] text-[var(--accent)]"
                  >
                    {matchedRoot.root}
                  </span>
                </div>

                <p
                  dir={isUrdu ? "rtl" : "ltr"}
                  className={
                    isUrdu
                      ? "urdu-nastaliq text-[13.5px] text-[var(--text)]"
                      : "text-[13px] leading-relaxed text-[var(--text)]"
                  }
                >
                  {matchedRoot.concept[lang]}
                </p>

                {(() => {
                  const otherOccurrences = matchedRoot.occurrences.filter(
                    (occ) => !(occ.surahId === currentSurahId && occ.ayah === currentAyahNumber)
                  );
                  if (otherOccurrences.length === 0) return null;
                  return (
                    <div dir="ltr" className="flex flex-wrap items-center gap-1.5">
                      {otherOccurrences.map((occ) => {
                        const locked = isPrelive && occ.surahId > 2;
                        return (
                          <button
                            key={occ.label}
                            type="button"
                            disabled={locked}
                            onClick={() => {
                              onClose();
                              onJumpToAyah(occ.surahId, occ.ayah);
                            }}
                            className={`rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                              locked
                                ? "border-[var(--hairline)] bg-[var(--surface)] text-[var(--muted)] opacity-50 cursor-default"
                                : "border-[var(--hairline)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent-border)]"
                            }`}
                          >
                            {occ.label}
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Word-by-Word Stepping Row (RTL order: Left = Next word, Right = Previous word) */}
            {totalWords > 1 && (
              <div
                dir="ltr"
                className="flex items-center justify-between border-t border-[var(--hairline)] pt-1.5"
              >
                <button
                  type="button"
                  disabled={!hasNext}
                  onClick={onNextWord}
                  aria-label={t.nextWord}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-[12.5px] font-medium text-[var(--text)] hover:bg-[var(--surface)] disabled:opacity-30 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                  <span className={isUrdu ? "font-urdu text-[13px] leading-[1.6]" : ""}>
                    {t.nextWord}
                  </span>
                </button>

                <span className="text-[12px] tabular-nums text-[var(--muted)] select-none">
                  {wordIndex + 1} / {totalWords}
                </span>

                <button
                  type="button"
                  disabled={!hasPrev}
                  onClick={onPrevWord}
                  aria-label={t.previousWord}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-[12.5px] font-medium text-[var(--text)] hover:bg-[var(--surface)] disabled:opacity-30 transition-colors"
                >
                  <span className={isUrdu ? "font-urdu text-[13px] leading-[1.6]" : ""}>
                    {t.previousWord}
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
