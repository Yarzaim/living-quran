"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark,
  BookOpen,
  ChevronUp,
  CornerDownRight,
  Pause,
  Play,
  Share2,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";
import { getUiStrings } from "@/lib/i18n";
import type { AudioPlaybackMode } from "@/lib/translation-audio";
import type { ActiveAudioStep } from "@/hooks/useAudioRecitation";
import type { ApiVerseItem, LanguageCode } from "@/types/surah";

interface ReaderBottomBarProps {
  /** Audio session state */
  isAudioActive: boolean;
  isPlaying: boolean;
  playingSurahId: number;
  playingAyah: number;
  reciterName: string;
  audioMode: AudioPlaybackMode;
  activeStep: ActiveAudioStep;
  progress: number;
  /** Selected ayah state (null when no ayah is tapped) */
  selectedVerse: ApiVerseItem | null;
  isSelectedBookmarked: boolean;
  lang: LanguageCode;
  reducedMotion: boolean;
  /** Audio handlers */
  onTogglePlay: () => void;
  onPrevAyah: () => void;
  onNextAyah: () => void;
  onExpandAudioSheet: () => void;
  onDismissAudio: () => void;
  /** Selected ayah handlers */
  onPlayFromSelected: (ayahNumber: number) => void;
  onToggleBookmarkSelected: (verse: ApiVerseItem) => void;
  onOpenUnderstand: () => void;
  onOpenShare: () => void;
  onDismissSelected: () => void;
}

/**
 * Single Unified Reader Bottom Bar (Phase 3):
 * NEVER stacks two floating bars.
 * - Audio OFF + Ayah tapped: ayah actions only (Play, Save, Understand, Share, Close)
 * - Audio ON + No ayah tapped: mini player (Previous, Play/Pause, Next, Open Audio Sheet, Close)
 * - Audio ON + Ayah tapped: SAME container expands cleanly with mini player + ayah actions
 *   using "Play from here" (NO second play/pause toggle button).
 * Token-only, 44px touch targets, zero hardcoded hex.
 */
export function ReaderBottomBar({
  isAudioActive,
  isPlaying,
  playingSurahId,
  playingAyah,
  reciterName,
  audioMode,
  activeStep,
  progress,
  selectedVerse,
  isSelectedBookmarked,
  lang,
  reducedMotion,
  onTogglePlay,
  onPrevAyah,
  onNextAyah,
  onExpandAudioSheet,
  onDismissAudio,
  onPlayFromSelected,
  onToggleBookmarkSelected,
  onOpenUnderstand,
  onOpenShare,
  onDismissSelected,
}: ReaderBottomBarProps) {
  const isVisible = isAudioActive || Boolean(selectedVerse);
  const t = getUiStrings(lang);
  const isUrdu = lang === "ur";
  const shortReciter = reciterName ? reciterName.split(" ").slice(-1)[0] : "";

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          dir="ltr"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
          transition={{ duration: reducedMotion ? 0 : 0.18 }}
          style={{ bottom: "max(12px, env(safe-area-inset-bottom))" }}
          className="pointer-events-none absolute inset-x-3 z-30 flex justify-center"
        >
          <div className="pointer-events-auto w-full max-w-[404px] overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface-elevated)] text-[var(--text)]">
            {/* Hairline playback progress when Audio is ON */}
            {isAudioActive && (
              <div className="h-[2px] w-full bg-[var(--track)]">
                <div
                  className="h-full bg-[var(--accent)] transition-[width] duration-150"
                  style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }}
                />
              </div>
            )}

            {/* MINI PLAYER ROW (shown when Audio is ON) */}
            {isAudioActive && (
              <div className="flex items-center gap-1 px-2 py-1.5">
                <button
                  type="button"
                  onClick={onPrevAyah}
                  aria-label="Previous ayah"
                  className="flex h-11 w-10 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors"
                >
                  <SkipBack className="w-4 h-4 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? t.pause : t.listen}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 transition-opacity"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onNextAyah}
                  aria-label="Next ayah"
                  className="flex h-11 w-10 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors"
                >
                  <SkipForward className="w-4 h-4 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={onExpandAudioSheet}
                  aria-label={t.audioAndTimeline}
                  className="flex min-h-[44px] flex-1 min-w-0 items-center justify-between gap-1.5 rounded-xl px-2 text-left hover:bg-[var(--surface)] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold tabular-nums text-[var(--text)] truncate flex items-center gap-1.5">
                      <span>
                        {playingSurahId}:{playingAyah}
                      </span>
                      {audioMode !== "arabic" ? (
                        <span className="rounded px-1 py-0.5 text-[10px] font-medium bg-[var(--accent-soft)] text-[var(--accent)]">
                          {activeStep === "en" ? "EN" : activeStep === "ur" ? "UR" : "AR"}
                        </span>
                      ) : shortReciter ? (
                        <span className="font-normal text-[var(--muted)] truncate">
                          · {shortReciter}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <ChevronUp className="w-4 h-4 shrink-0 text-[var(--muted)]" />
                </button>

                <button
                  type="button"
                  onClick={onDismissAudio}
                  aria-label={t.close}
                  className="flex h-11 w-10 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* AYAH ACTIONS ROW (same container — expands cleanly below mini player when Audio is ON) */}
            {selectedVerse && (
              <div
                className={`flex items-center justify-between gap-1 px-2 py-1.5 ${
                  isAudioActive ? "border-t border-[var(--hairline)]" : ""
                }`}
              >
                <span className="px-1.5 text-[12px] font-semibold tabular-nums text-[var(--accent)] shrink-0">
                  {selectedVerse.verseKey}
                </span>

                <div className="flex flex-1 items-center justify-around gap-0.5 min-w-0">
                  {/* Play (when Audio OFF) OR "Play from here" (when Audio ON — no second play/pause toggle) */}
                  <button
                    type="button"
                    onClick={() => onPlayFromSelected(selectedVerse.number)}
                    aria-label={isAudioActive ? t.playFromHere : t.listen}
                    title={isAudioActive ? t.playFromHere : t.listen}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl px-2 text-[12px] font-medium text-[var(--text)] hover:bg-[var(--surface)] transition-colors"
                  >
                    {isAudioActive ? (
                      <CornerDownRight className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    ) : (
                      <Play className="w-4 h-4 fill-current text-[var(--accent)] shrink-0" />
                    )}
                    <span className={isUrdu ? "font-urdu text-[12px] leading-[1.5] hidden min-[390px]:inline" : "hidden min-[390px]:inline"}>
                      {isAudioActive ? t.playFromHere : t.listen}
                    </span>
                  </button>

                  {/* Save / Bookmark */}
                  <button
                    type="button"
                    onClick={() => onToggleBookmarkSelected(selectedVerse)}
                    aria-label={t.saveLabel}
                    title={t.saveLabel}
                    className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl px-2 text-[12px] font-medium transition-colors hover:bg-[var(--surface)] ${
                      isSelectedBookmarked ? "text-[var(--accent)]" : "text-[var(--text)]"
                    }`}
                  >
                    <Bookmark
                      className={`w-4 h-4 shrink-0 ${isSelectedBookmarked ? "fill-current" : ""}`}
                    />
                    <span className={isUrdu ? "font-urdu text-[12px] leading-[1.5] hidden min-[410px]:inline" : "hidden min-[410px]:inline"}>
                      {t.saveLabel}
                    </span>
                  </button>

                  {/* Understand */}
                  <button
                    type="button"
                    onClick={onOpenUnderstand}
                    aria-label={t.understandLabel}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-[12.5px] font-medium text-[var(--text)] hover:bg-[var(--surface)] transition-colors"
                  >
                    <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span className={isUrdu ? "font-urdu text-[12.5px] leading-[1.5]" : ""}>
                      {t.understandLabel}
                    </span>
                  </button>

                  {/* Share */}
                  <button
                    type="button"
                    onClick={onOpenShare}
                    aria-label={t.shareLabel}
                    title={t.shareLabel}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text)] hover:bg-[var(--surface)] transition-colors"
                  >
                    <Share2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onDismissSelected}
                  aria-label={t.close}
                  className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
