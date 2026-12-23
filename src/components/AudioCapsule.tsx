"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Moon, Pause, Play, Repeat, SkipBack, SkipForward, X } from "lucide-react";
import type {
  AyahLoopCount,
  AyahLoopMode,
  SleepTimerMode,
} from "@/hooks/useAudioRecitation";
import { getUiStrings } from "@/lib/i18n";
import type { LanguageCode } from "@/types/surah";

interface AudioCapsuleProps {
  isVisible: boolean;
  surahId: number;
  activeAyah: number;
  totalAyahs: number;
  reciterName: string;
  lang: LanguageCode;
  isPlaying: boolean;
  progress: number;
  sleepTimerMode: SleepTimerMode;
  sleepRemainingSec: number | null;
  loopMode: AyahLoopMode;
  loopCurrentPass: number;
  loopTargetCount: AyahLoopCount;
  reducedMotion: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onExpand: () => void;
  onDismiss: () => void;
}

function shortenReciterName(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "Al-Husary";
  const parts = cleaned.split(/\s+/);
  if (parts.length <= 2) return cleaned;
  return parts.slice(-1)[0] || cleaned;
}

function formatMmSs(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Slim on-demand Floating Audio Capsule (shown ONLY while playing or paused mid-session).
 * Strictly dir="ltr" so transport controls never flip in Urdu mode.
 */
export function AudioCapsule({
  isVisible,
  surahId,
  activeAyah,
  totalAyahs,
  reciterName,
  lang,
  isPlaying,
  progress,
  sleepTimerMode,
  sleepRemainingSec,
  loopMode,
  loopCurrentPass,
  loopTargetCount,
  reducedMotion,
  onTogglePlay,
  onPrev,
  onNext,
  onExpand,
  onDismiss,
}: AudioCapsuleProps) {
  const shortReciter = shortenReciterName(reciterName);
  const t = getUiStrings(lang);
  const isUrdu = lang === "ur";

  const sleepBadge =
    sleepTimerMode === "end_of_surah"
      ? "End"
      : sleepRemainingSec !== null
      ? formatMmSs(sleepRemainingSec)
      : null;

  const loopBadge =
    loopMode !== "off"
      ? loopTargetCount === 0
        ? "∞"
        : `${loopCurrentPass}/${loopTargetCount}`
      : null;

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          dir="ltr"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
          transition={
            reducedMotion
              ? { duration: 0.12 }
              : { type: "spring", damping: 28, stiffness: 320 }
          }
          style={{ bottom: "max(14px, env(safe-area-inset-bottom))" }}
          className="pointer-events-none absolute inset-x-3.5 z-30 flex justify-center"
        >
          <div className="pointer-events-auto relative w-full max-w-[400px] overflow-hidden rounded-[22px] border border-[var(--hairline)] bg-[var(--surface-sheet)] backdrop-blur-2xl shadow-[0_16px_44px_rgba(0,0,0,0.75)]">
            {/* Hairline Top Progress Bar */}
            <div className="h-[2px] w-full bg-white/[0.08]">
              <div
                className="h-full bg-[#E3C27A] transition-[width] duration-150 ease-linear"
                style={{ width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` }}
              />
            </div>

            {/* Compact Single-Row Controls */}
            <div className="flex items-center gap-1.5 px-2.5 py-2">
              <button
                type="button"
                onClick={onPrev}
                disabled={activeAyah <= 1}
                aria-label="Previous ayah"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/70 hover:bg-white/[0.08] hover:text-white disabled:opacity-30 transition-colors"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? "Pause recitation" : "Play recitation"}
                className="gold-cta flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current translate-x-[1px]" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                disabled={activeAyah >= totalAyahs}
                aria-label="Next ayah"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/70 hover:bg-white/[0.08] hover:text-white disabled:opacity-30 transition-colors"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>

              {/* Clickable Center Status → Expanded Player & 23-Year Timeline */}
              <button
                type="button"
                onClick={onExpand}
                className="flex-1 min-w-0 rounded-xl px-2 py-0.5 text-left hover:bg-white/[0.05] transition-colors focus:outline-none"
                aria-label="Open player and 23-year timeline"
              >
                <p className="truncate text-[12.5px] font-semibold text-[#F5EFE2] tabular-nums">
                  {surahId}:{activeAyah}
                  <span className="mx-1.5 text-white/35">·</span>
                  <span className="font-medium text-gold-200/90">{shortReciter}</span>
                </p>
                <div className="flex items-center gap-2 text-[10px] text-white/48">
                  <span className={isUrdu ? "font-urdu text-[11px] leading-[1.4]" : "truncate"}>
                    {t.audioAndTimeline}
                  </span>
                  {sleepBadge && (
                    <span className="inline-flex items-center gap-0.5 text-gold-300/90 tabular-nums shrink-0">
                      <Moon className="w-2.5 h-2.5" />
                      <span>{sleepBadge}</span>
                    </span>
                  )}
                  {loopBadge && (
                    <span className="inline-flex items-center gap-0.5 text-gold-300/90 tabular-nums shrink-0">
                      <Repeat className="w-2.5 h-2.5" />
                      <span>{loopBadge}</span>
                    </span>
                  )}
                </div>
              </button>

              {/* Dismiss Capsule */}
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Stop and close audio player"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/48 hover:bg-white/[0.08] hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
