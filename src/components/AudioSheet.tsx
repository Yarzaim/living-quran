"use client";

import { useState } from "react";
import { Check, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { SheetShell } from "./SheetShell";
import { ListRow, SegmentedControl } from "./ui/Primitives";
import { useSettings, type PlaybackSpeed, type RepeatMode } from "@/context/SettingsContext";
import {
  findActiveVoiceById,
  getVoicesForLang,
  type AudioPlaybackMode,
  type PublicTranslationAudioSource,
} from "@/lib/translation-audio";
import { getUiStrings } from "@/lib/i18n";
import type { AyahLoopCount, AyahLoopMode, SleepTimerMode } from "@/hooks/useAudioRecitation";
import type { ResourceOption } from "./SettingsSheet";
import type { LanguageCode, SeerahMetadata } from "@/types/surah";

interface AudioSheetProps {
  isOpen: boolean;
  onClose: () => void;
  seerah: SeerahMetadata;
  lang: LanguageCode;
  activeAyah: number;
  totalAyahs: number;
  isPlaying: boolean;
  progress: number;
  ayahElapsedMs: number;
  ayahDurationMs: number;
  arabicAudioUrl: string;
  reciterName: string;
  reciters: ResourceOption[];
  translationAudioSources: PublicTranslationAudioSource[];
  sleepTimerMode: SleepTimerMode;
  sleepRemainingSec: number | null;
  onSetSleepTimer: (mode: SleepTimerMode) => void;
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
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeekWithinAyah: (ratio: number) => void;
}

type ExpandedRow =
  | "mode"
  | "reciter"
  | "enVoice"
  | "urVoice"
  | "speed"
  | "sleep"
  | "repeat"
  | null;

const SPEEDS: PlaybackSpeed[] = [0.75, 1, 1.25, 1.5];
const SLEEP_OPTIONS: SleepTimerMode[] = ["off", "15m", "30m", "45m", "end_of_surah"];

function formatClock(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0:00";
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function formatCountdown(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function AudioSheet({
  isOpen,
  onClose,
  seerah,
  lang,
  activeAyah,
  totalAyahs,
  isPlaying,
  progress,
  ayahElapsedMs,
  ayahDurationMs,
  arabicAudioUrl,
  reciterName,
  reciters,
  translationAudioSources,
  sleepTimerMode,
  sleepRemainingSec,
  onSetSleepTimer,
  loopMode,
  loopFrom,
  loopTo,
  loopTargetCount,
  onConfigureLoop,
  onTogglePlay,
  onPrev,
  onNext,
  onSeekWithinAyah,
}: AudioSheetProps) {
  const { settings, updateSetting } = useSettings();
  const [expanded, setExpanded] = useState<ExpandedRow>(null);

  const isUrdu = lang === "ur";
  const t = getUiStrings(lang);

  const surahLabel = isUrdu
    ? seerah.arabicName
    : seerah.title[lang].replace(/^Surah\s+/i, "");

  const toggleRow = (row: ExpandedRow) =>
    setExpanded((prev) => (prev === row ? null : row));

  const enVoices = getVoicesForLang(translationAudioSources, "en");
  const urVoices = getVoicesForLang(translationAudioSources, "ur");
  const activeEnVoice = findActiveVoiceById(translationAudioSources, "en", settings.enAudioVoiceId) ?? enVoices[0] ?? null;
  const activeUrVoice = findActiveVoiceById(translationAudioSources, "ur", settings.urAudioVoiceId) ?? urVoices[0] ?? null;

  const availableModes: AudioPlaybackMode[] = [
    "arabic",
    ...(enVoices.length > 0 ? (["arabic-en", "en"] as AudioPlaybackMode[]) : []),
    ...(urVoices.length > 0 ? (["arabic-ur", "ur"] as AudioPlaybackMode[]) : []),
  ];

  const modeLabels: Record<AudioPlaybackMode, string> = {
    arabic: t.audioModeArabic,
    "arabic-en": t.audioModeArabicEn,
    "arabic-ur": t.audioModeArabicUr,
    en: t.audioModeEn,
    ur: t.audioModeUr,
  };

  const sleepValueLabel =
    sleepTimerMode === "off"
      ? t.offLabel
      : sleepTimerMode === "end_of_surah"
      ? t.endOfSurahLabel
      : sleepRemainingSec !== null
      ? formatCountdown(sleepRemainingSec)
      : sleepTimerMode;

  const activeRepeatChoice: "off" | "ayah" | "surah" | "range" =
    loopMode === "range"
      ? "range"
      : loopMode === "ayah" || settings.repeatMode === "ayah"
      ? "ayah"
      : settings.repeatMode === "surah"
      ? "surah"
      : "off";

  const repeatValueLabel =
    activeRepeatChoice === "off"
      ? t.offLabel
      : activeRepeatChoice === "ayah"
      ? t.currentAyahLabel
      : activeRepeatChoice === "surah"
      ? t.wholeSurahLabel
      : `${loopFrom}–${loopTo}`;

  const handleSelectRepeat = (choice: "off" | "ayah" | "surah" | "range") => {
    if (choice === "off") {
      updateSetting("repeatMode", "off" as RepeatMode);
      onConfigureLoop({ mode: "off" });
    } else if (choice === "surah") {
      updateSetting("repeatMode", "surah" as RepeatMode);
      onConfigureLoop({ mode: "off" });
    } else if (choice === "ayah") {
      updateSetting("repeatMode", "ayah" as RepeatMode);
      onConfigureLoop({ mode: "ayah", from: activeAyah, to: activeAyah, targetCount: loopTargetCount });
    } else {
      updateSetting("repeatMode", "off" as RepeatMode);
      const endAyah = Math.min(totalAyahs, activeAyah + 2);
      onConfigureLoop({ mode: "range", from: activeAyah, to: endAyah, targetCount: loopTargetCount });
    }
  };

  return (
    <SheetShell
      isOpen={isOpen}
      onClose={() => {
        setExpanded(null);
        onClose();
      }}
      title={surahLabel}
      subtitle={`${t.ayahWord} ${activeAyah} ${t.ofWord} ${totalAyahs}`}
      dir={isUrdu ? "rtl" : "ltr"}
      doneLabel={t.close}
      fullHeight
    >
      <div className="space-y-6">
        {/* Scrubber + Playback Controls (always LTR for media timeline) */}
        <div dir="ltr" className="space-y-4">
          <div className="space-y-1.5">
            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(Math.min(1, Math.max(0, progress)) * 1000)}
              onChange={(e) => onSeekWithinAyah(Number(e.target.value) / 1000)}
              aria-label={t.audioAndTimeline}
              className="w-full h-1.5 cursor-pointer accent-[var(--accent)]"
            />
            <div className="flex items-center justify-between text-[12px] tabular-nums text-[var(--muted)]">
              <span>{formatClock(ayahElapsedMs)}</span>
              <span>{formatClock(ayahDurationMs)}</span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-6">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous ayah"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--text)] hover:border hover:border-[var(--accent-border)] transition-colors"
            >
              <SkipBack className="w-5 h-5 fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? t.pause : t.listen}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 transition-opacity"
            >
              {isPlaying ? (
                <Pause className="w-6 h-6 fill-current" />
              ) : (
                <Play className="w-6 h-6 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next ayah"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--text)] hover:border hover:border-[var(--accent-border)] transition-colors"
            >
              <SkipForward className="w-5 h-5 fill-current" />
            </button>
          </div>
        </div>

        {/* Collapsed Settings Rows: Audio Mode, Arabic Reciter (all 21), EN/UR Narrators, Speed, Sleep, Repeat */}
        <div className="divide-y divide-[var(--hairline)] border-t border-b border-[var(--hairline)]">
          {/* 1. Audio Mode */}
          <div>
            <ListRow
              dir={isUrdu ? "rtl" : "ltr"}
              title={
                <span className={isUrdu ? "urdu-nastaliq text-[14.5px]" : ""}>
                  {t.audioModeLabel}
                </span>
              }
              trailing={
                <span
                  className={`text-[var(--accent)] font-medium truncate max-w-[160px] ${
                    isUrdu ? "font-urdu text-[13px] leading-[1.7]" : "text-[13px]"
                  }`}
                >
                  {modeLabels[settings.audioMode]}
                </span>
              }
              onClick={() => toggleRow("mode")}
            />
            {expanded === "mode" && (
              <div className="pb-3 space-y-1">
                {availableModes.map((modeId) => {
                  const active = settings.audioMode === modeId;
                  return (
                    <button
                      key={modeId}
                      type="button"
                      onClick={() => {
                        updateSetting("audioMode", modeId);
                        setExpanded(null);
                      }}
                      className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl px-3 text-left text-[13.5px] transition-colors ${
                        active
                          ? "bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                          : "text-[var(--text)] hover:bg-[var(--surface)]"
                      }`}
                    >
                      <span className={isUrdu ? "urdu-nastaliq text-[14px]" : ""}>
                        {modeLabels[modeId]}
                      </span>
                      {active && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Arabic Reciter (All 21 QF Production Reciters) */}
          <div>
            <ListRow
              dir={isUrdu ? "rtl" : "ltr"}
              title={
                <span className={isUrdu ? "urdu-nastaliq text-[14.5px]" : ""}>
                  {t.reciterLabel}
                </span>
              }
              trailing={
                <span className="text-[13px] text-[var(--muted)] truncate max-w-[160px]">
                  {reciterName || t.selectReciterTitle}
                </span>
              }
              onClick={() => toggleRow("reciter")}
            />
            {expanded === "reciter" && (
              <div className="pb-3 max-h-[240px] overflow-y-auto no-scrollbar space-y-1">
                {reciters.length === 0 ? (
                  <p className="text-[13px] text-[var(--muted)] px-1">{t.comingSoon}</p>
                ) : (
                  reciters.map((rec) => {
                    const active = settings.reciterId === rec.id;
                    return (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => {
                          updateSetting("reciterId", rec.id);
                          setExpanded(null);
                        }}
                        className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl px-3 text-left text-[13.5px] transition-colors ${
                          active
                            ? "bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                            : "text-[var(--text)] hover:bg-[var(--surface)]"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate">{rec.name}</p>
                          {rec.style && (
                            <p className="text-[11px] text-[var(--muted)] truncate">{rec.style}</p>
                          )}
                        </div>
                        {active && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* 3. English Narrator (only shown when at least one EN source is active) */}
          {enVoices.length > 0 && activeEnVoice && (
            <div>
              <ListRow
                dir={isUrdu ? "rtl" : "ltr"}
                title={
                  <span className={isUrdu ? "urdu-nastaliq text-[14.5px]" : ""}>
                    {t.englishNarratorLabel}
                  </span>
                }
                trailing={
                  <span className="text-[13px] text-[var(--muted)] truncate max-w-[160px]">
                    {activeEnVoice.reader}
                  </span>
                }
                onClick={() => toggleRow("enVoice")}
              />
              {expanded === "enVoice" && (
                <div className="pb-3 space-y-2">
                  {enVoices.map((v) => {
                    const active = activeEnVoice.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          updateSetting("enAudioVoiceId", v.id);
                          setExpanded(null);
                        }}
                        className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl px-3 text-left text-[13.5px] ${
                          active
                            ? "bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                            : "text-[var(--text)] hover:bg-[var(--surface)]"
                        }`}
                      >
                        <span className="truncate">{v.label}</span>
                        {active && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                  <p className="px-1 text-[11.5px] leading-relaxed text-[var(--muted)]">
                    {activeEnVoice.creditText}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* 4. Urdu Narrator (only shown when at least one UR source is active) */}
          {urVoices.length > 0 && activeUrVoice && (
            <div>
              <ListRow
                dir={isUrdu ? "rtl" : "ltr"}
                title={
                  <span className={isUrdu ? "urdu-nastaliq text-[14.5px]" : ""}>
                    {t.urduNarratorLabel}
                  </span>
                }
                trailing={
                  <span className="text-[13px] text-[var(--muted)] truncate max-w-[160px]">
                    {activeUrVoice.reader}
                  </span>
                }
                onClick={() => toggleRow("urVoice")}
              />
              {expanded === "urVoice" && (
                <div className="pb-3 space-y-2">
                  {urVoices.map((v) => {
                    const active = activeUrVoice.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          updateSetting("urAudioVoiceId", v.id);
                          setExpanded(null);
                        }}
                        className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl px-3 text-left text-[13.5px] ${
                          active
                            ? "bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                            : "text-[var(--text)] hover:bg-[var(--surface)]"
                        }`}
                      >
                        <span className="truncate">{v.label}</span>
                        {active && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                  <p className="px-1 text-[11.5px] leading-relaxed text-[var(--muted)]">
                    {activeUrVoice.creditText}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* 5. Speed */}
          <div>
            <ListRow
              dir={isUrdu ? "rtl" : "ltr"}
              title={
                <span className={isUrdu ? "urdu-nastaliq text-[14.5px]" : ""}>
                  {t.speedLabel}
                </span>
              }
              trailing={
                <bdi dir="ltr" className="font-sans text-[13px] tabular-nums text-[var(--muted)]">
                  {settings.playbackSpeed}×
                </bdi>
              }
              onClick={() => toggleRow("speed")}
            />
            {expanded === "speed" && (
              <div className="pb-3">
                <SegmentedControl<string>
                  ariaLabel={t.speedLabel}
                  value={String(settings.playbackSpeed)}
                  onChange={(v) => {
                    updateSetting("playbackSpeed", Number(v) as PlaybackSpeed);
                    setExpanded(null);
                  }}
                  options={SPEEDS.map((s) => ({ value: String(s), label: `${s}×` }))}
                />
              </div>
            )}
          </div>

          {/* 6. Sleep Timer */}
          <div>
            <ListRow
              dir={isUrdu ? "rtl" : "ltr"}
              title={
                <span className={isUrdu ? "urdu-nastaliq text-[14.5px]" : ""}>
                  {t.sleepTimerLabel}
                </span>
              }
              trailing={
                <span
                  className={`tabular-nums text-[var(--muted)] ${
                    isUrdu ? "font-urdu text-[13px] leading-[1.7]" : "text-[13px]"
                  }`}
                >
                  {sleepValueLabel}
                </span>
              }
              onClick={() => toggleRow("sleep")}
            />
            {expanded === "sleep" && (
              <div dir="ltr" className="pb-3 flex flex-wrap gap-2">
                {SLEEP_OPTIONS.map((opt) => {
                  const active = sleepTimerMode === opt;
                  const label =
                    opt === "off"
                      ? t.offLabel
                      : opt === "end_of_surah"
                      ? t.endOfSurahLabel
                      : opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        onSetSleepTimer(opt);
                        setExpanded(null);
                      }}
                      className={`min-h-[36px] rounded-xl border px-3 text-[13px] font-medium transition-colors ${
                        active
                          ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-ink)]"
                          : "bg-[var(--surface)] border-[var(--hairline)] text-[var(--text)]"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 7. Repeat */}
          <div>
            <ListRow
              dir={isUrdu ? "rtl" : "ltr"}
              title={
                <span className={isUrdu ? "urdu-nastaliq text-[14.5px]" : ""}>
                  {t.repeatLabel}
                </span>
              }
              trailing={
                <span
                  className={`text-[var(--muted)] ${
                    isUrdu ? "font-urdu text-[13px] leading-[1.7]" : "text-[13px]"
                  }`}
                >
                  {repeatValueLabel}
                </span>
              }
              onClick={() => toggleRow("repeat")}
            />
            {expanded === "repeat" && (
              <div className="pb-3 space-y-3">
                <SegmentedControl<"off" | "ayah" | "surah" | "range">
                  ariaLabel={t.repeatLabel}
                  value={activeRepeatChoice}
                  onChange={handleSelectRepeat}
                  options={[
                    { value: "off", label: t.offLabel, isUrdu },
                    { value: "ayah", label: t.ayahWord, isUrdu },
                    { value: "surah", label: t.surahSingular, isUrdu },
                    { value: "range", label: t.ayahRangeLabel, isUrdu },
                  ]}
                />

                {activeRepeatChoice === "range" && (
                  <div dir="ltr" className="flex items-center gap-3 pt-1">
                    <label className="flex-1 space-y-1 text-[12px] text-[var(--muted)]">
                      <span>{t.fromLabel}</span>
                      <input
                        type="number"
                        min={1}
                        max={totalAyahs}
                        value={loopFrom}
                        onChange={(e) => {
                          const from = Math.min(
                            totalAyahs,
                            Math.max(1, Number(e.target.value) || 1)
                          );
                          onConfigureLoop({
                            mode: "range",
                            from,
                            to: Math.max(from, loopTo),
                            targetCount: loopTargetCount,
                          });
                        }}
                        className="w-full min-h-[40px] rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text)]"
                      />
                    </label>
                    <label className="flex-1 space-y-1 text-[12px] text-[var(--muted)]">
                      <span>{t.toLabel}</span>
                      <input
                        type="number"
                        min={loopFrom}
                        max={totalAyahs}
                        value={loopTo}
                        onChange={(e) => {
                          const to = Math.min(
                            totalAyahs,
                            Math.max(loopFrom, Number(e.target.value) || loopFrom)
                          );
                          onConfigureLoop({
                            mode: "range",
                            from: loopFrom,
                            to,
                            targetCount: loopTargetCount,
                          });
                        }}
                        className="w-full min-h-[40px] rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text)]"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </SheetShell>
  );
}
