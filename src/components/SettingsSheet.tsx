"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, Download, RotateCcw, Trash2, Upload } from "lucide-react";
import { SheetShell } from "./SheetShell";
import {
  useSettings,
  type ArabicScriptMode,
  type LineSpacingPreset,
  type PaletteTheme,
  type PlaybackSpeed,
  type RepeatMode,
} from "@/context/SettingsContext";
import { useBookmarks, type BookmarkRecord } from "@/context/BookmarksContext";
import { useJournal, type JournalEntry } from "@/context/JournalContext";
import { useProgress, type ReadingProgressState } from "@/context/ProgressContext";
import { getUiStrings } from "@/lib/i18n";
import type { ApiVerseItem, DataProvider, LanguageCode } from "@/types/surah";

export interface ResourceOption {
  id: number;
  name: string;
  author_name?: string;
  language_name?: string;
}

export interface ResourcesCatalog {
  englishTranslations: ResourceOption[];
  urduTranslations: ResourceOption[];
  englishTafsirs: ResourceOption[];
  urduTafsirs: ResourceOption[];
  reciters: ResourceOption[];
}

type ActivePickerKind =
  | "enTranslation"
  | "urTranslation"
  | "enTafsir"
  | "urTafsir"
  | "reciter"
  | null;

interface SettingsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenCredits: () => void;
  onClearProgressAndCache: () => void;
  catalog: ResourcesCatalog;
  sampleVerse?: ApiVerseItem;
  provider: DataProvider;
  environment?: "production" | "prelive";
  isFallbackPreview: boolean;
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="min-h-[52px] flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="text-[13.5px] font-medium text-[#F5EFE2]">{label}</p>
        {hint && <p className="mt-0.5 text-[11px] leading-snug text-white/45">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
          checked
            ? "bg-gold-400/85"
            : "bg-white/[0.12] border border-white/[0.1]"
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full shadow transition-transform ${
            checked ? "translate-x-6 bg-[#15120E]" : "translate-x-1 bg-white/80"
          }`}
        />
      </button>
    </div>
  );
}

function SegmentedRow<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="py-3 space-y-2.5">
      <p className="text-[13.5px] font-medium text-[#F5EFE2]">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`min-h-[38px] rounded-full px-3.5 text-[12px] font-medium transition-colors ${
                active
                  ? "bg-gold-400/22 text-gold-100 border border-gold-300/40"
                  : "bg-white/[0.05] text-white/60 border border-white/[0.07] hover:text-white/90"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PickerTriggerRow({
  label,
  valueLabel,
  onClick,
}: {
  label: string;
  valueLabel: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full min-h-[52px] flex items-center justify-between gap-3 py-2.5 text-left hover:opacity-90 transition-opacity"
    >
      <div className="min-w-0">
        <p className="text-[13.5px] font-medium text-[#F5EFE2]">{label}</p>
        <p className="mt-0.5 text-[11.5px] text-gold-200/80 truncate">{valueLabel}</p>
      </div>
      <ChevronRight className="w-4 h-4 text-white/40 shrink-0" />
    </button>
  );
}

export function SettingsSheet({
  isOpen,
  onClose,
  onOpenCredits,
  onClearProgressAndCache,
  catalog,
  sampleVerse,
  provider,
  environment,
  isFallbackPreview,
}: SettingsSheetProps) {
  const { settings, updateSetting, resetSettings } = useSettings();
  const { bookmarks, lastRead, replaceAllBookmarks, replaceLastRead } = useBookmarks();
  const { entries: journalEntries, replaceAllEntries } = useJournal();
  const { progress, replaceProgress } = useProgress();
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [activePicker, setActivePicker] = useState<ActivePickerKind>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [clearedToast, setClearedToast] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [offlineCacheCount, setOfflineCacheCount] = useState<number>(0);

  // Inspect offline Surah API cache count whenever Settings opens
  useEffect(() => {
    if (!isOpen || typeof window === "undefined" || !("caches" in window)) return;
    let cancelled = false;
    window.caches
      .open("living-quran-api-v1")
      .then((cache) => cache.keys())
      .then((keys) => {
        if (!cancelled) setOfflineCacheCount(keys.length);
      })
      .catch(() => {
        if (!cancelled) setOfflineCacheCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const handleClearOfflineCache = async () => {
    if (typeof window === "undefined" || !("caches" in window)) return;
    try {
      await window.caches.delete("living-quran-api-v1");
      setOfflineCacheCount(0);
      setBackupNotice(t.cleared);
      window.setTimeout(() => setBackupNotice(null), 2200);
    } catch {
      // Ignore
    }
  };

  const handleExportBackup = () => {
    const payload = {
      app: "living-quran-seerah",
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      bookmarks,
      lastRead,
      journal: journalEntries,
      progress,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `living-quran-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice("Backup downloaded");
    window.setTimeout(() => setBackupNotice(null), 2800);
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        bookmarks?: BookmarkRecord[];
        lastRead?: unknown;
        journal?: JournalEntry[];
        progress?: ReadingProgressState;
      };
      const parts: string[] = [];
      if (Array.isArray(parsed.bookmarks)) {
        replaceAllBookmarks(parsed.bookmarks);
        parts.push(`${parsed.bookmarks.length} bookmarks`);
      }
      if (parsed.lastRead && replaceLastRead(parsed.lastRead)) {
        parts.push("Last Read");
      }
      if (Array.isArray(parsed.journal)) {
        replaceAllEntries(parsed.journal);
        parts.push(`${parsed.journal.length} journal`);
      }
      if (parsed.progress && typeof parsed.progress === "object") {
        replaceProgress(parsed.progress);
        parts.push("progress");
      }
      setBackupNotice(
        parts.length > 0 ? `Restored ${parts.join(", ")}` : "No restorable items found"
      );
    } catch {
      setBackupNotice("Invalid backup JSON file");
    }
    window.setTimeout(() => setBackupNotice(null), 3500);
  };

  const isUrdu = settings.lang === "ur";
  const t = getUiStrings(settings.lang);
  const useIndoPakPreview =
    settings.arabicScript === "indopak" ||
    (settings.arabicScript === "auto" && isUrdu);

  // Pick a rich multi-word sample verse for Live Preview (never a short Muqatta'at like الم)
  const rawSampleArabic =
    useIndoPakPreview && sampleVerse?.textIndopakNastaleeq
      ? sampleVerse.textIndopakNastaleeq
      : sampleVerse?.textUthmani ?? "";
  const isRichSample =
    rawSampleArabic.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\s]/g, "").length >= 14;

  const previewArabic = isRichSample
    ? rawSampleArabic
    : "ذَٰلِكَ ٱلْكِتَـٰبُ لَا رَيْبَ فِيهِ هُدًى لِّلْمُتَّقِينَ";

  const previewTranslation = isRichSample
    ? isUrdu
      ? sampleVerse?.translations.ur ||
        "یہ وہ عظیم کتاب ہے جس میں کوئی شک نہیں، پرہیزگاروں کے لیے ہدایت ہے"
      : sampleVerse?.translations.en ||
        "This is the Scripture in which there is no doubt, containing guidance for those who are mindful of God."
    : isUrdu
    ? "یہ وہ عظیم کتاب ہے جس میں کوئی شک نہیں، پرہیزگاروں کے لیے ہدایت ہے"
    : "This is the Scripture in which there is no doubt, containing guidance for those who are mindful of God.";

  const arabicLineHeight =
    settings.lineSpacing === "compact"
      ? 1.95
      : settings.lineSpacing === "airy"
      ? 2.55
      : 2.25;

  const translationLineHeight = isUrdu
    ? settings.lineSpacing === "compact"
      ? 2.2
      : settings.lineSpacing === "airy"
      ? 2.65
      : 2.38
    : settings.lineSpacing === "compact"
    ? 1.45
    : settings.lineSpacing === "airy"
    ? 1.9
    : 1.65;

  const statusText = isFallbackPreview
    ? "AlQuran Cloud · preview fallback"
    : provider === "quran-foundation"
    ? `Quran Foundation · ${environment ?? "prelive"}`
    : "Not connected";

  const findName = (list: ResourceOption[], id: number | null, fallback: string) => {
    if (!id) return fallback;
    return list.find((i) => i.id === id)?.name ?? fallback;
  };

  // Resolve current sub-picker configuration
  const pickerMeta = (() => {
    if (activePicker === "enTranslation") {
      return {
        title: t.enTranslation,
        defaultLabel: "Default (Abdel Haleem)",
        options: catalog.englishTranslations,
        value: settings.enTranslationId,
        onSelect: (id: number | null) => updateSetting("enTranslationId", id),
      };
    }
    if (activePicker === "urTranslation") {
      return {
        title: t.urTranslation,
        defaultLabel: "Default (Fatah Muhammad Jalandhari)",
        options: catalog.urduTranslations,
        value: settings.urTranslationId,
        onSelect: (id: number | null) => updateSetting("urTranslationId", id),
      };
    }
    if (activePicker === "enTafsir") {
      return {
        title: t.enTafsir,
        defaultLabel: "Default (Ibn Kathir Abridged)",
        options: catalog.englishTafsirs,
        value: settings.enTafsirId,
        onSelect: (id: number | null) => updateSetting("enTafsirId", id),
      };
    }
    if (activePicker === "urTafsir") {
      return {
        title: t.urTafsir,
        defaultLabel: "Default (Bayan ul Quran)",
        options: catalog.urduTafsirs,
        value: settings.urTafsirId,
        onSelect: (id: number | null) => updateSetting("urTafsirId", id),
      };
    }
    if (activePicker === "reciter") {
      return {
        title: t.reciterLabel,
        defaultLabel: "Default (Mahmoud Khaleel Al-Husary)",
        options: catalog.reciters,
        value: settings.reciterId,
        onSelect: (id: number | null) => updateSetting("reciterId", id),
      };
    }
    return null;
  })();

  return (
    <>
      <SheetShell
        isOpen={isOpen}
        onClose={onClose}
        title={t.settingsTitle}
        subtitle={t.settingsSubtitle}
        dir={isUrdu ? "rtl" : "ltr"}
        fullHeight
        doneLabel={t.done}
      >
        <div dir={isUrdu ? "rtl" : "ltr"} className="divide-y divide-white/10">
          {/* 1. LANGUAGE & EDITIONS */}
          <section className="pb-5">
            <h3
              className={
                isUrdu
                  ? "mb-1 urdu-nastaliq text-[13px] font-semibold text-gold-300/90"
                  : "mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300/85"
              }
            >
              {t.settingsSecLanguage}
            </h3>
            <SegmentedRow<LanguageCode>
              label={t.interfaceLanguage}
              value={settings.lang}
              onChange={(v) => updateSetting("lang", v)}
              options={[
                { value: "en", label: "EN" },
                { value: "roman", label: "Roman" },
                { value: "ur", label: "اردو" },
              ]}
            />
            <ToggleRow
              label={t.showTranslation}
              hint={t.showTranslationHint}
              checked={settings.showTranslation}
              onChange={(v) => updateSetting("showTranslation", v)}
            />
            <ToggleRow
              label={t.showPronunciation}
              hint={t.showPronunciationHint}
              checked={settings.showPronunciation}
              onChange={(v) => updateSetting("showPronunciation", v)}
            />

            {catalog.englishTranslations.length > 0 && (
              <PickerTriggerRow
                label={t.enTranslation}
                valueLabel={findName(
                  catalog.englishTranslations,
                  settings.enTranslationId,
                  "Default (Abdel Haleem)"
                )}
                onClick={() => setActivePicker("enTranslation")}
              />
            )}
            {catalog.urduTranslations.length > 0 && (
              <PickerTriggerRow
                label={t.urTranslation}
                valueLabel={findName(
                  catalog.urduTranslations,
                  settings.urTranslationId,
                  "Default (Fatah Muhammad Jalandhari)"
                )}
                onClick={() => setActivePicker("urTranslation")}
              />
            )}
            {catalog.englishTafsirs.length > 0 && (
              <PickerTriggerRow
                label={t.enTafsir}
                valueLabel={findName(
                  catalog.englishTafsirs,
                  settings.enTafsirId,
                  "Default (Ibn Kathir Abridged)"
                )}
                onClick={() => setActivePicker("enTafsir")}
              />
            )}
            {catalog.urduTafsirs.length > 0 && (
              <PickerTriggerRow
                label={t.urTafsir}
                valueLabel={findName(
                  catalog.urduTafsirs,
                  settings.urTafsirId,
                  "Default (Bayan ul Quran)"
                )}
                onClick={() => setActivePicker("urTafsir")}
              />
            )}
          </section>

          {/* 2. SCRIPT & TYPOGRAPHY */}
          <section className="py-5">
            <h3
              className={
                isUrdu
                  ? "mb-2 urdu-nastaliq text-[13px] font-semibold text-gold-300/90"
                  : "mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300/85"
              }
            >
              {t.settingsSecTypography}
            </h3>

            {/* Clean Inline Live Preview (non-sticky so it never overlaps Arabic Script controls) */}
            <div className="my-3 py-3.5 px-4 rounded-2xl border border-[var(--hairline)] bg-white/[0.03] text-center overflow-visible">
              <span
                className={
                  isUrdu
                    ? "block mb-1.5 urdu-nastaliq text-[11.5px] text-white/55"
                    : "block mb-1.5 text-[9.5px] uppercase tracking-[0.16em] text-white/45"
                }
              >
                {t.livePreviewLabel}
              </span>
              <p
                dir="rtl"
                lang="ar"
                className="font-arabic ayah-active-glow break-words overflow-visible"
                style={{
                  fontSize: `${settings.arabicFontSize}px`,
                  lineHeight: arabicLineHeight,
                }}
              >
                {previewArabic}
              </p>
              {settings.showTranslation && (
                <p
                  dir={isUrdu ? "rtl" : "ltr"}
                  className={`mt-1.5 text-white/80 break-words overflow-visible ${
                    isUrdu ? "font-urdu py-0.5" : "font-sans"
                  }`}
                  style={{
                    fontSize: `${settings.translationFontSize}px`,
                    lineHeight: translationLineHeight,
                  }}
                >
                  {previewTranslation}
                </p>
              )}
            </div>

            <SegmentedRow<ArabicScriptMode>
              label={t.arabicScript}
              value={settings.arabicScript}
              onChange={(v) => updateSetting("arabicScript", v)}
              options={[
                { value: "auto", label: t.scriptAuto },
                { value: "uthmani", label: t.scriptUthmani },
                { value: "indopak", label: t.scriptIndopak },
              ]}
            />

            <div className="py-3 space-y-2">
              <div className="flex items-center justify-between text-[13.5px]">
                <span className="font-medium text-[#F5EFE2]">{t.arabicFontSize}</span>
                <span dir="ltr" className="tabular-nums text-gold-300 text-[12px]">
                  {settings.arabicFontSize}px
                </span>
              </div>
              <input
                dir="ltr"
                type="range"
                min={22}
                max={46}
                step={1}
                value={settings.arabicFontSize}
                onChange={(e) =>
                  updateSetting("arabicFontSize", Number.parseInt(e.target.value, 10))
                }
                className="w-full accent-[#DFB565]"
              />
            </div>

            <div className="py-3 space-y-2">
              <div className="flex items-center justify-between text-[13.5px]">
                <span className="font-medium text-[#F5EFE2]">{t.translationFontSize}</span>
                <span dir="ltr" className="tabular-nums text-gold-300 text-[12px]">
                  {settings.translationFontSize}px
                </span>
              </div>
              <input
                dir="ltr"
                type="range"
                min={13}
                max={24}
                step={1}
                value={settings.translationFontSize}
                onChange={(e) =>
                  updateSetting("translationFontSize", Number.parseInt(e.target.value, 10))
                }
                className="w-full accent-[#DFB565]"
              />
            </div>

            <SegmentedRow<LineSpacingPreset>
              label={t.lineSpacing}
              value={settings.lineSpacing}
              onChange={(v) => updateSetting("lineSpacing", v)}
              options={[
                { value: "compact", label: t.spacingCompact },
                { value: "comfortable", label: t.spacingComfortable },
                { value: "airy", label: t.spacingAiry },
              ]}
            />

            <ToggleRow
              label={t.showBismillah}
              checked={settings.showBismillah}
              onChange={(v) => updateSetting("showBismillah", v)}
            />
          </section>

          {/* 3. THEME & ATMOSPHERE */}
          <section className="py-5">
            <h3
              className={
                isUrdu
                  ? "mb-1 urdu-nastaliq text-[13px] font-semibold text-gold-300/90"
                  : "mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300/85"
              }
            >
              {t.settingsSecTheme}
            </h3>
            <SegmentedRow<PaletteTheme>
              label={t.paletteTheme}
              value={settings.theme}
              onChange={(v) => updateSetting("theme", v)}
              options={[
                { value: "auto", label: t.themeAuto },
                { value: "makki", label: t.themeMakki },
                { value: "madani", label: t.themeMadani },
                { value: "obsidian", label: t.themeObsidian },
                { value: "parchment", label: t.themeParchment },
              ]}
            />
            <ToggleRow
              label={t.ambientGlow}
              checked={settings.ambientGlow}
              onChange={(v) => updateSetting("ambientGlow", v)}
            />
            <ToggleRow
              label={t.reducedMotion}
              hint={t.reducedMotionHint}
              checked={settings.reducedMotion}
              onChange={(v) => updateSetting("reducedMotion", v)}
            />
          </section>

          {/* 4. AUDIO & PLAYBACK */}
          <section className="py-5">
            <h3
              className={
                isUrdu
                  ? "mb-1 urdu-nastaliq text-[13px] font-semibold text-gold-300/90"
                  : "mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300/85"
              }
            >
              {t.settingsSecAudio}
            </h3>
            {catalog.reciters.length > 0 && (
              <PickerTriggerRow
                label={t.reciterLabel}
                valueLabel={findName(
                  catalog.reciters,
                  settings.reciterId,
                  "Default (Mahmoud Khaleel Al-Husary)"
                )}
                onClick={() => setActivePicker("reciter")}
              />
            )}
            <SegmentedRow<PlaybackSpeed>
              label={t.playbackSpeed}
              value={settings.playbackSpeed}
              onChange={(v) => updateSetting("playbackSpeed", v)}
              options={[
                { value: 0.75, label: "0.75×" },
                { value: 1, label: "1×" },
                { value: 1.25, label: "1.25×" },
                { value: 1.5, label: "1.5×" },
              ]}
            />
            <SegmentedRow<RepeatMode>
              label={t.repeatLabel}
              value={settings.repeatMode}
              onChange={(v) => updateSetting("repeatMode", v)}
              options={[
                { value: "off", label: t.offLabel },
                { value: "ayah", label: t.currentAyahLabel },
                { value: "surah", label: t.surahSingular },
              ]}
            />
            <ToggleRow
              label={t.autoScroll}
              hint={t.autoScrollHint}
              checked={settings.autoScroll}
              onChange={(v) => updateSetting("autoScroll", v)}
            />
            <ToggleRow
              label={t.autoAdvance}
              hint={t.autoAdvanceHint}
              checked={settings.autoAdvance}
              onChange={(v) => updateSetting("autoAdvance", v)}
            />
          </section>

          {/* 5. DISPLAY & SEERAH */}
          <section className="py-5">
            <h3
              className={
                isUrdu
                  ? "mb-1 urdu-nastaliq text-[13px] font-semibold text-gold-300/90"
                  : "mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300/85"
              }
            >
              {t.settingsSecDisplay}
            </h3>
            <ToggleRow
              label={t.showMoodTags}
              checked={settings.showMoodTags}
              onChange={(v) => updateSetting("showMoodTags", v)}
            />
          </section>

          {/* 6. DATA, STORAGE & CREDITS */}
          <section className="py-5 space-y-2">
            <h3
              className={
                isUrdu
                  ? "mb-1 urdu-nastaliq text-[13px] font-semibold text-gold-300/90"
                  : "mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300/85"
              }
            >
              {t.settingsSecData}
            </h3>

            <div className="min-h-[44px] flex items-center justify-between text-[13px]">
              <span className="text-white/55">{t.dataProvider}</span>
              <span dir="ltr" className="font-medium text-gold-200">{statusText}</span>
            </div>

            {/* Offline Cache Row */}
            <div className="min-h-[44px] flex items-center justify-between gap-2 text-[13px]">
              <div className="min-w-0">
                <span className="text-white/55">{t.offlineCacheLabel}</span>
                <p className="text-[11px] text-white/45">
                  {offlineCacheCount > 0 ? (
                    <>
                      <bdi dir="ltr" className="tabular-nums">
                        {offlineCacheCount}
                      </bdi>{" "}
                      {t.offlineCacheCount}
                    </>
                  ) : (
                    t.offlineCacheEmpty
                  )}
                </p>
              </div>
              {offlineCacheCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearOfflineCache()}
                  className="min-h-[32px] rounded-full border border-white/[0.12] bg-white/[0.04] px-3 text-[11.5px] font-medium text-gold-200 hover:bg-white/[0.08] shrink-0"
                >
                  {t.clearLabel}
                </button>
              )}
            </div>

            {/* Export / Import Private Data (Bookmarks, Notes, Journal, Progress) */}
            <div dir="ltr" className="flex items-center gap-2 py-1">
              <button
                type="button"
                onClick={handleExportBackup}
                className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.11] bg-white/[0.04] px-3 text-[12px] font-medium text-[#F5EFE2] hover:border-gold-300/35 hover:text-gold-200 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-gold-300" />
                <span>{t.exportJson}</span>
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.11] bg-white/[0.04] px-3 text-[12px] font-medium text-[#F5EFE2] hover:border-gold-300/35 hover:text-gold-200 transition-colors"
              >
                <Upload className="w-3.5 h-3.5 text-gold-300" />
                <span>{t.importJson}</span>
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportBackup(file);
                  e.target.value = "";
                }}
              />
            </div>
            {backupNotice && (
              <p className="text-[11.5px] text-gold-300 text-center">{backupNotice}</p>
            )}

            <button
              type="button"
              onClick={() => {
                onClearProgressAndCache();
                setClearedToast(true);
                window.setTimeout(() => setClearedToast(false), 2500);
              }}
              className="w-full min-h-[48px] flex items-center justify-between text-[13.5px] text-white/82 hover:text-gold-200 transition-colors"
            >
              <span className="inline-flex items-center gap-2.5">
                <Trash2 className="w-4 h-4 text-white/48 shrink-0" />
                <span>{t.clearProgressCache}</span>
              </span>
              {clearedToast && <span className="text-[11.5px] text-gold-300">{t.cleared}</span>}
            </button>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="w-full min-h-[48px] flex items-center gap-2.5 text-[13.5px] text-amber-200/85 hover:text-amber-100 transition-colors"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>{t.resetAllSettings}</span>
              </button>
            ) : (
              <div className="min-h-[52px] flex items-center justify-between gap-2">
                <span className="text-[12.5px] text-amber-200">{t.resetConfirmPrompt}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[38px] rounded-full border border-white/15 px-3.5 text-[11.5px] text-white/70 hover:text-white"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetSettings();
                      setConfirmReset(false);
                    }}
                    className="min-h-[38px] rounded-full bg-amber-400/25 border border-amber-300/40 px-3.5 text-[11.5px] font-medium text-amber-100 hover:bg-amber-400/35"
                  >
                    {t.confirm}
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onOpenCredits}
              className="w-full min-h-[48px] flex items-center justify-between text-[13.5px] text-white/82 hover:text-gold-200 transition-colors"
            >
              <span>{t.creditsAttribution}</span>
              <ChevronRight className={`w-4 h-4 text-white/40 shrink-0 ${isUrdu ? "rotate-180" : ""}`} />
            </button>
          </section>
        </div>
      </SheetShell>

      {/* Custom Bottom-Sheet Option Picker (replaces native <select> popups) */}
      <SheetShell
        isOpen={Boolean(pickerMeta)}
        onClose={() => setActivePicker(null)}
        title={pickerMeta?.title ?? ""}
        subtitle={t.selectEditionSubtitle}
        doneLabel={t.cancel}
        zIndexClass="z-50"
      >
        {pickerMeta && (
          <div dir="ltr" className="divide-y divide-white/10">
            <button
              type="button"
              onClick={() => {
                pickerMeta.onSelect(null);
                setActivePicker(null);
              }}
              className="w-full min-h-[54px] flex items-center justify-between gap-3 py-3 text-left"
            >
              <span className="text-[13.5px] font-medium text-[#F5EFE2]">
                {pickerMeta.defaultLabel}
              </span>
              {pickerMeta.value === null && (
                <Check className="w-4 h-4 text-gold-300 shrink-0" />
              )}
            </button>
            {pickerMeta.options.map((opt) => {
              const active = pickerMeta.value === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    pickerMeta.onSelect(opt.id);
                    setActivePicker(null);
                  }}
                  className="w-full min-h-[54px] flex items-center justify-between gap-3 py-3 text-left"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-[#F5EFE2] truncate">
                      {opt.name}
                    </p>
                    {opt.author_name && (
                      <p className="text-[11px] text-white/45 truncate">{opt.author_name}</p>
                    )}
                  </div>
                  {active && <Check className="w-4 h-4 text-gold-300 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}
      </SheetShell>
    </>
  );
}
