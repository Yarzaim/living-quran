"use client";

import { useState } from "react";
import {
  Check,
  ChevronRight,
  Compass,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  Repeat,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { SheetShell } from "./SheetShell";
import {
  useSettings,
  type PlaybackSpeed,
} from "@/context/SettingsContext";
import type {
  AyahLoopCount,
  AyahLoopMode,
  SleepTimerMode,
} from "@/hooks/useAudioRecitation";
import type { ResourceOption } from "./SettingsSheet";
import { getUiStrings } from "@/lib/i18n";
import type { LanguageCode, SeerahMetadata } from "@/types/surah";

interface ExpandedPlayerTimelineSheetProps {
  isOpen: boolean;
  onClose: () => void;
  seerah: SeerahMetadata;
  lang: LanguageCode;
  activeAyah: number;
  totalAyahs: number;
  isPlaying: boolean;
  isSimulated: boolean;
  progress: number;
  ayahElapsedMs: number;
  ayahDurationMs: number;
  reciterName: string;
  reciters: ResourceOption[];
  // Sleep Timer
  sleepTimerMode: SleepTimerMode;
  sleepRemainingSec: number | null;
  onSetSleepTimer: (mode: SleepTimerMode) => void;
  // Ayah Loop
  loopMode: AyahLoopMode;
  loopFrom: number;
  loopTo: number;
  loopTargetCount: AyahLoopCount;
  loopCurrentPass: number;
  onConfigureLoop: (cfg: {
    mode?: AyahLoopMode;
    from?: number;
    to?: number;
    targetCount?: AyahLoopCount;
  }) => void;
  // Transport
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeekWithinAyah: (ratio: number) => void;
}

type UnifiedRepeatChoice = "off" | "ayah" | "range" | "surah";

const SPEEDS: PlaybackSpeed[] = [0.75, 1, 1.25, 1.5];
const LOOP_COUNTS: { value: AyahLoopCount; label: string }[] = [
  { value: 3, label: "3×" },
  { value: 5, label: "5×" },
  { value: 0, label: "∞" },
];

function formatMmSs(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function ExpandedPlayerTimelineSheet({
  isOpen,
  onClose,
  seerah,
  lang,
  activeAyah,
  totalAyahs,
  isPlaying,
  isSimulated,
  progress,
  ayahElapsedMs,
  ayahDurationMs,
  reciterName,
  reciters,
  sleepTimerMode,
  sleepRemainingSec,
  onSetSleepTimer,
  loopMode,
  loopFrom,
  loopTo,
  loopTargetCount,
  loopCurrentPass,
  onConfigureLoop,
  onTogglePlay,
  onPrev,
  onNext,
  onSeekWithinAyah,
}: ExpandedPlayerTimelineSheetProps) {
  const { settings, updateSetting } = useSettings();
  const [isReciterPickerOpen, setIsReciterPickerOpen] = useState(false);

  const isUrdu = lang === "ur";
  const t = getUiStrings(lang);
  const resolvedReciter = reciterName || "Mahmoud Khaleel Al-Husary";
  const pct = Math.round(Math.min(1, Math.max(0, progress)) * 100);

  // Unified mutually exclusive Repeat & Hifz Loop mode
  const activeUnifiedRepeat: UnifiedRepeatChoice =
    loopMode === "range"
      ? "range"
      : loopMode === "ayah" || settings.repeatMode === "ayah"
      ? "ayah"
      : settings.repeatMode === "surah"
      ? "surah"
      : "off";

  const handleSelectUnifiedRepeat = (choice: UnifiedRepeatChoice) => {
    if (choice === "off") {
      updateSetting("repeatMode", "off");
      onConfigureLoop({ mode: "off" });
    } else if (choice === "surah") {
      onConfigureLoop({ mode: "off" });
      updateSetting("repeatMode", "surah");
    } else if (choice === "ayah") {
      updateSetting("repeatMode", "off");
      onConfigureLoop({ mode: "ayah" });
    } else if (choice === "range") {
      updateSetting("repeatMode", "off");
      onConfigureLoop({ mode: "range" });
    }
  };

  const sleepOptions: { value: SleepTimerMode; label: string }[] = [
    { value: "off", label: t.offLabel },
    { value: "15m", label: "15m" },
    { value: "30m", label: "30m" },
    { value: "45m", label: "45m" },
    { value: "end_of_surah", label: t.endOfSurahLabel },
  ];

  const hasAyahClock = ayahDurationMs > 0;
  const elapsedLabel = formatMmSs(ayahElapsedMs / 1000);
  const durationLabel = formatMmSs(ayahDurationMs / 1000);

  return (
    <>
      <SheetShell
        isOpen={isOpen}
        onClose={onClose}
        title={`${seerah.title[lang]} · ${seerah.id}:${activeAyah}`}
        subtitle={resolvedReciter}
        dir={isUrdu ? "rtl" : "ltr"}
        fullHeight
        doneLabel={t.close}
      >
        <div dir="ltr" className="divide-y divide-[var(--hairline)]">
          {/* 1. AUDIO PLAYER CONTROLS */}
          <section className="pb-5 space-y-4">
            {/* Soft Theme-Aware Custom Scrubber Track (matches Revelation Timeline on Warm Parchment) */}
            <div className="space-y-2">
              <div className="relative flex h-6 items-center">
                <div className="relative h-2 w-full rounded-full bg-[var(--track-bg)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#DFB565] transition-[width] duration-100 ease-linear"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div
                  className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--surface-sheet)] bg-[#DFB565] shadow"
                  style={{ left: `${pct}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={pct}
                  onChange={(e) => onSeekWithinAyah(Number(e.target.value) / 100)}
                  aria-label="Ayah audio progress"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-white/55 tabular-nums">
                <span className={isUrdu ? "font-urdu text-[12px]" : ""}>
                  {t.ayahWord} {activeAyah} {t.ofWord} {totalAyahs}
                </span>
                <span>
                  {hasAyahClock ? `${elapsedLabel} / ${durationLabel}` : `${pct}%`}
                </span>
              </div>
              {isSimulated && (
                <p className="text-[11px] text-gold-300/75">
                  {seerah.ui.simulatedAudioNote[lang]}
                </p>
              )}
            </div>

            {/* Transport Row */}
            <div className="flex items-center justify-center gap-5 pt-1">
              <button
                type="button"
                onClick={onPrev}
                disabled={activeAyah <= 1}
                aria-label="Previous ayah"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--hairline)] bg-white/[0.04] text-white/80 hover:bg-white/[0.09] disabled:opacity-30 transition-colors"
              >
                <SkipBack className="w-5 h-5 fill-current" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? "Pause recitation" : "Play recitation"}
                className="gold-cta flex h-14 w-14 items-center justify-center rounded-full transition-transform active:scale-95"
              >
                {isPlaying ? (
                  <Pause className="w-6 h-6 fill-current" />
                ) : (
                  <Play className="w-6 h-6 fill-current translate-x-[1.5px]" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                disabled={activeAyah >= totalAyahs}
                aria-label="Next ayah"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--hairline)] bg-white/[0.04] text-white/80 hover:bg-white/[0.09] disabled:opacity-30 transition-colors"
              >
                <SkipForward className="w-5 h-5 fill-current" />
              </button>
            </div>

            {/* Speed & Reciter */}
            <div className="grid grid-cols-1 gap-3 pt-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-white/60">{t.speedLabel}</span>
                <div className="flex items-center gap-1">
                  {SPEEDS.map((sp) => {
                    const active = settings.playbackSpeed === sp;
                    return (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => updateSetting("playbackSpeed", sp)}
                        className={`min-h-[32px] rounded-full px-2.5 text-[11.5px] font-medium tabular-nums border transition-colors ${
                          active
                            ? "bg-[var(--tab-active-bg)] text-gold-100 border-[var(--tab-active-border)]"
                            : "bg-white/[0.05] text-white/58 border-[var(--hairline)] hover:text-white"
                        }`}
                      >
                        {sp}×
                      </button>
                    );
                  })}
                </div>
              </div>

              {reciters.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsReciterPickerOpen(true)}
                  className="flex min-h-[44px] items-center justify-between gap-3 pt-1 text-left hover:opacity-90 transition-opacity"
                >
                  <div className="min-w-0">
                    <p className="text-[12px] font-medium text-white/60">{t.reciterLabel}</p>
                    <p className="text-[13px] font-medium text-gold-200 truncate">
                      {resolvedReciter}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-white/40 shrink-0" />
                </button>
              )}
            </div>
          </section>

          {/* 2. SLEEP TIMER */}
          <section className="py-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300/85">
                <Moon className="w-3.5 h-3.5" />
                <span>{t.sleepTimerLabel}</span>
              </h3>
              {sleepRemainingSec !== null && (
                <span className="text-[11.5px] font-medium tabular-nums text-gold-200">
                  {formatMmSs(sleepRemainingSec)}
                </span>
              )}
              {sleepTimerMode === "end_of_surah" && (
                <span className="text-[11px] font-medium text-gold-200">{t.stopsAfterSurah}</span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {sleepOptions.map((opt) => {
                const active = sleepTimerMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onSetSleepTimer(opt.value)}
                    className={`min-h-[34px] rounded-full px-3 text-[11.5px] font-medium border transition-colors ${
                      active
                        ? "bg-[var(--tab-active-bg)] text-gold-100 border-[var(--tab-active-border)]"
                        : "bg-white/[0.05] text-white/58 border-[var(--hairline)] hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. UNIFIED REPEAT & HIFZ LOOP (Mutually Exclusive — Zero Conflict) */}
          <section className="py-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300/85">
                <Repeat className="w-3.5 h-3.5" />
                <span>{t.ayahLoopLabel}</span>
              </h3>
              {loopMode !== "off" && (
                <span className="text-[11.5px] font-medium tabular-nums text-gold-200">
                  {t.passLabel} {loopCurrentPass} / {loopTargetCount === 0 ? "∞" : loopTargetCount}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { value: "off" as UnifiedRepeatChoice, label: t.offLabel },
                  { value: "ayah" as UnifiedRepeatChoice, label: t.currentAyahLabel },
                  { value: "range" as UnifiedRepeatChoice, label: t.ayahRangeLabel },
                  { value: "surah" as UnifiedRepeatChoice, label: t.wholeSurahLabel },
                ] as const
              ).map((opt) => {
                const active = activeUnifiedRepeat === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelectUnifiedRepeat(opt.value)}
                    className={`min-h-[34px] rounded-full px-3 text-[11.5px] font-medium border transition-colors ${
                      active
                        ? "bg-[var(--tab-active-bg)] text-gold-100 border-[var(--tab-active-border)]"
                        : "bg-white/[0.05] text-white/58 border-[var(--hairline)] hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {loopMode !== "off" && (
              <div className="space-y-3 pt-1">
                {loopMode === "range" && (
                  <div className="flex items-center justify-between gap-3 text-[12px]">
                    <div className="flex items-center gap-1.5">
                      <span className="text-white/55">{t.fromLabel}</span>
                      <button
                        type="button"
                        onClick={() => onConfigureLoop({ from: Math.max(1, loopFrom - 1) })}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.07] text-white/80"
                        aria-label="Decrease start ayah"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="min-w-[34px] text-center font-semibold tabular-nums text-gold-200">
                        {seerah.id}:{loopFrom}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onConfigureLoop({ from: Math.min(totalAyahs, loopFrom + 1) })
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.07] text-white/80"
                        aria-label="Increase start ayah"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-white/55">{t.toLabel}</span>
                      <button
                        type="button"
                        onClick={() => onConfigureLoop({ to: Math.max(loopFrom, loopTo - 1) })}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.07] text-white/80"
                        aria-label="Decrease end ayah"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="min-w-[34px] text-center font-semibold tabular-nums text-gold-200">
                        {seerah.id}:{loopTo}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onConfigureLoop({ to: Math.min(totalAyahs, loopTo + 1) })
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.07] text-white/80"
                        aria-label="Increase end ayah"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-white/55">{t.repeatCountLabel}</span>
                  <div className="flex items-center gap-1.5">
                    {LOOP_COUNTS.map((cnt) => {
                      const active = loopTargetCount === cnt.value;
                      return (
                        <button
                          key={cnt.value}
                          type="button"
                          onClick={() => onConfigureLoop({ targetCount: cnt.value })}
                          className={`min-h-[32px] min-w-[40px] rounded-full px-3 text-[12px] font-medium border transition-colors ${
                            active
                              ? "bg-[var(--tab-active-bg)] text-gold-100 border-[var(--tab-active-border)]"
                              : "bg-white/[0.05] text-white/58 border-[var(--hairline)] hover:text-white"
                          }`}
                        >
                          {cnt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* 4. REVELATION TIMELINE (Single-line heading + stacked phase subtitle) */}
          <section className="pt-5 space-y-4">
            <div className="space-y-0.5">
              <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300/85">
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span>{t.revelationTimelineHeading}</span>
              </h3>
              <p
                dir={isUrdu ? "rtl" : "ltr"}
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[13px] text-white/60"
                    : "text-[11.5px] text-white/55"
                }
              >
                {seerah.revelationEra.periodLabel[lang]}
              </p>
            </div>

            <div className="space-y-2">
              <div className="relative h-2 rounded-full bg-[var(--track-bg)]">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-gold-400/40 to-gold-300/85"
                  style={{ width: `${seerah.revelationEra.timelinePositionPercent}%` }}
                />
                <div
                  className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--surface-sheet)] bg-[#DFB565] shadow-[0_0_10px_rgba(227,194,122,0.6)]"
                  style={{ left: `${seerah.revelationEra.timelinePositionPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10.5px] tabular-nums text-white/48">
                <span>{seerah.revelationEra.startYearLabel}</span>
                <span>{seerah.revelationEra.midYearLabel}</span>
                <span>{seerah.revelationEra.endYearLabel}</span>
              </div>
            </div>

            <div className="divide-y divide-[var(--hairline)]">
              {seerah.timelinePhases.map((phase) => (
                <div key={phase.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      dir={isUrdu ? "rtl" : "ltr"}
                      className={`inline-flex items-center gap-1.5 min-w-0 ${
                        phase.isActive
                          ? "text-gold-200 font-semibold"
                          : "text-white/70 font-medium"
                      } ${isUrdu ? "urdu-nastaliq text-[14px]" : "text-[13px]"}`}
                    >
                      {phase.isActive && (
                        <Compass className="w-3.5 h-3.5 text-gold-300 shrink-0" />
                      )}
                      <span className="truncate">{phase.label[lang]}</span>
                    </span>
                    <span className="rounded-full border border-[var(--hairline)] bg-white/[0.04] px-2.5 py-0.5 text-[10.5px] font-medium text-white/55 whitespace-nowrap shrink-0">
                      {phase.spanLabel[lang]}
                    </span>
                  </div>
                  <p
                    dir={isUrdu ? "rtl" : "ltr"}
                    className={`text-white/55 overflow-visible ${
                      isUrdu ? "urdu-nastaliq text-[13.5px]" : "text-[12px] leading-relaxed"
                    }`}
                  >
                    {phase.description[lang]}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </SheetShell>

      {/* Nested Reciter Picker Sheet */}
      <SheetShell
        isOpen={isReciterPickerOpen}
        onClose={() => setIsReciterPickerOpen(false)}
        title={t.selectReciterTitle}
        subtitle={t.selectReciterSubtitle}
        doneLabel={t.cancel}
        zIndexClass="z-50"
      >
        <div dir="ltr" className="divide-y divide-[var(--hairline)]">
          <button
            type="button"
            onClick={() => {
              updateSetting("reciterId", null);
              setIsReciterPickerOpen(false);
            }}
            className="w-full min-h-[52px] flex items-center justify-between gap-3 py-3 text-left"
          >
            <span className="text-[13.5px] font-medium text-[#F5EFE2]">
              Default (Mahmoud Khaleel Al-Husary)
            </span>
            {settings.reciterId === null && (
              <Check className="w-4 h-4 text-gold-300 shrink-0" />
            )}
          </button>
          {reciters.map((opt) => {
            const active = settings.reciterId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  updateSetting("reciterId", opt.id);
                  setIsReciterPickerOpen(false);
                }}
                className="w-full min-h-[52px] flex items-center justify-between gap-3 py-3 text-left"
              >
                <span className="text-[13.5px] font-medium text-[#F5EFE2] truncate">
                  {opt.name}
                </span>
                {active && <Check className="w-4 h-4 text-gold-300 shrink-0" />}
              </button>
            );
          })}
        </div>
      </SheetShell>
    </>
  );
}
