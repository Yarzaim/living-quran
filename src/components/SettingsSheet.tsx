"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Download, HardDrive, Loader2, RotateCcw, Trash2, Upload, X } from "lucide-react";
import { SheetShell } from "./SheetShell";
import { ListRow, SectionHeading, SegmentedControl } from "./ui/Primitives";
import {
  useSettings,
  type ArabicScriptMode,
  type PaletteTheme,
  type PlaybackSpeed,
} from "@/context/SettingsContext";
import { useBookmarks, type BookmarkRecord } from "@/context/BookmarksContext";
import { useJournal, type JournalEntry } from "@/context/JournalContext";
import { useProgress, type ReadingProgressState } from "@/context/ProgressContext";
import {
  clearAllOfflineData,
  downloadAllSurahsText,
  formatBytes,
  getOfflineStorageSummary,
  type OfflineStorageSummary,
} from "@/lib/offline-db";
import { getUiStrings } from "@/lib/i18n";
import type { ApiVerseItem, DataProvider, LanguageCode } from "@/types/surah";

export interface ResourceOption {
  id: number;
  name: string;
  author_name?: string;
  language_name?: string;
  style?: string;
}

export interface ResourcesCatalog {
  englishTranslations: ResourceOption[];
  urduTranslations: ResourceOption[];
  englishTafsirs: ResourceOption[];
  urduTafsirs: ResourceOption[];
  reciters: ResourceOption[];
}

interface SettingsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenCredits: () => void;
  onClearProgressAndCache: () => void;
  onOfflineSummaryChange?: () => void;
  catalog: ResourcesCatalog;
  sampleVerse?: ApiVerseItem;
  provider: DataProvider;
  environment?: "production" | "prelive";
  isFallbackPreview: boolean;
}

type ThemeChoice = "dark" | "parchment" | "madani";
type PickerKind = "enTr" | "urTr" | "enTafsir" | "urTafsir" | "reciter" | null;

const SPEEDS: PlaybackSpeed[] = [0.75, 1, 1.25, 1.5];

/**
 * Phase 4 Settings Sheet:
 * Strictly 3 groups:
 * 1. Reading (Language with "Roman", Theme Dark/Parchment/Madani, Translation, Script, Bismillah, Advanced -> Editions)
 * 2. Audio (Reciter, Speed, Auto-scroll, Auto-advance)
 * 3. Your data (Export JSON, Import JSON restoring bookmarks/notes/lastRead, Clear saved data, Reset settings, Credits)
 * NO Offline section. Token-only, 44px touch targets, zero hardcoded hex.
 */
export function SettingsSheet({
  isOpen,
  onClose,
  onOpenCredits,
  onClearProgressAndCache,
  onOfflineSummaryChange,
  catalog,
}: SettingsSheetProps) {
  const { settings, updateSetting, resetSettings } = useSettings();
  const { bookmarks, lastRead, replaceAllBookmarks, replaceLastRead } = useBookmarks();
  const { entries: journalEntries, replaceAllEntries } = useJournal();
  const { progress, replaceProgress } = useProgress();

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [activePicker, setActivePicker] = useState<PickerKind>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [clearedToast, setClearedToast] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Offline 114-Surah text pack state
  const [offlineSummary, setOfflineSummary] = useState<OfflineStorageSummary | null>(null);
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 114,
  });
  const downloadAbortRef = useRef<AbortController | null>(null);

  const refreshOfflineSummary = useCallback(async () => {
    const summary = await getOfflineStorageSummary();
    setOfflineSummary(summary);
    setDownloadProgress({ done: summary.savedSurahIds.length, total: 114 });
  }, []);

  useEffect(() => {
    if (isOpen) {
      void refreshOfflineSummary();
    }
  }, [isOpen, refreshOfflineSummary]);

  const handleDownloadAllText = async () => {
    if (isDownloadingAll) return;
    const controller = new AbortController();
    downloadAbortRef.current = controller;
    setIsDownloadingAll(true);
    try {
      await downloadAllSurahsText({
        enTrId: settings.enTranslationId,
        urTrId: settings.urTranslationId,
        enTafsirId: settings.enTafsirId,
        urTafsirId: settings.urTafsirId,
        reciterId: settings.reciterId,
        signal: controller.signal,
        onProgress: (done, total) => setDownloadProgress({ done, total }),
      });
    } finally {
      setIsDownloadingAll(false);
      await refreshOfflineSummary();
      onOfflineSummaryChange?.();
    }
  };

  const handleCancelDownloadAll = () => {
    downloadAbortRef.current?.abort();
    setIsDownloadingAll(false);
  };

  const handleClearOfflineOnly = async () => {
    await clearAllOfflineData();
    await refreshOfflineSummary();
    onOfflineSummaryChange?.();
  };

  const lang = settings.lang;
  const isUrdu = lang === "ur";
  const t = getUiStrings(lang);

  const activeThemeChoice: ThemeChoice =
    settings.theme === "parchment"
      ? "parchment"
      : settings.theme === "madani"
      ? "madani"
      : "dark";

  const handleSelectTheme = (choice: ThemeChoice) => {
    const mapped: PaletteTheme =
      choice === "parchment" ? "parchment" : choice === "madani" ? "madani" : "obsidian";
    updateSetting("theme", mapped);
  };

  const activeScriptChoice: "uthmani" | "indopak" =
    settings.arabicScript === "indopak" || (settings.arabicScript === "auto" && isUrdu)
      ? "indopak"
      : "uthmani";

  const findLabel = (list: ResourceOption[], id: number | null, fallback: string) => {
    if (!id) return fallback;
    return list.find((item) => item.id === id)?.name ?? fallback;
  };

  const handleExportBackup = () => {
    try {
      const payload = {
        app: "living-quran",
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
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBackupNotice(t.savedPrivately);
    } catch {
      setBackupNotice(t.retry);
    }
    window.setTimeout(() => setBackupNotice(null), 3000);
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
      let restoredCount = 0;
      if (Array.isArray(parsed.bookmarks)) {
        replaceAllBookmarks(parsed.bookmarks);
        restoredCount += 1;
      }
      if (parsed.lastRead && replaceLastRead(parsed.lastRead)) {
        restoredCount += 1;
      }
      if (Array.isArray(parsed.journal)) {
        replaceAllEntries(parsed.journal);
        restoredCount += 1;
      }
      if (parsed.progress && typeof parsed.progress === "object") {
        replaceProgress(parsed.progress);
        restoredCount += 1;
      }
      setBackupNotice(restoredCount > 0 ? t.done : t.retry);
    } catch {
      setBackupNotice(t.retry);
    }
    window.setTimeout(() => setBackupNotice(null), 3500);
  };

  const pickerConfig: {
    title: string;
    options: ResourceOption[];
    selectedId: number | null;
    onPick: (id: number) => void;
  } | null =
    activePicker === "enTr"
      ? {
          title: t.enTranslation,
          options: catalog.englishTranslations,
          selectedId: settings.enTranslationId,
          onPick: (id) => updateSetting("enTranslationId", id),
        }
      : activePicker === "urTr"
      ? {
          title: t.urTranslation,
          options: catalog.urduTranslations,
          selectedId: settings.urTranslationId,
          onPick: (id) => updateSetting("urTranslationId", id),
        }
      : activePicker === "enTafsir"
      ? {
          title: t.enTafsir,
          options: catalog.englishTafsirs,
          selectedId: settings.enTafsirId,
          onPick: (id) => updateSetting("enTafsirId", id),
        }
      : activePicker === "urTafsir"
      ? {
          title: t.urTafsir,
          options: catalog.urduTafsirs,
          selectedId: settings.urTafsirId,
          onPick: (id) => updateSetting("urTafsirId", id),
        }
      : activePicker === "reciter"
      ? {
          title: t.reciterLabel,
          options: catalog.reciters,
          selectedId: settings.reciterId,
          onPick: (id) => updateSetting("reciterId", id),
        }
      : null;

  return (
    <>
      <SheetShell
        isOpen={isOpen}
        onClose={() => {
          setConfirmReset(false);
          onClose();
        }}
        title={t.settingsTitle}
        dir={isUrdu ? "rtl" : "ltr"}
        doneLabel={t.close}
        fullHeight
      >
        <div dir={isUrdu ? "rtl" : "ltr"} className="space-y-8">
          {/* GROUP 1: READING */}
          <section className="space-y-4">
            <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>
              {t.settingsGroupReading}
            </SectionHeading>

            {/* Language (English | Roman | اردو) */}
            <div className="space-y-2">
              <p className="text-[14px] font-medium text-[var(--text)]">{t.languageLabel}</p>
              <SegmentedControl<LanguageCode>
                ariaLabel={t.languageLabel}
                value={lang}
                onChange={(val) => updateSetting("lang", val)}
                options={[
                  { value: "en", label: "English" },
                  { value: "roman", label: t.languageRomanLabel },
                  { value: "ur", label: "اردو", isUrdu: true },
                ]}
              />
            </div>

            {/* Theme (Dark | Parchment | Madani) */}
            <div className="space-y-2">
              <p className="text-[14px] font-medium text-[var(--text)]">{t.themeLabel}</p>
              <SegmentedControl<ThemeChoice>
                ariaLabel={t.themeLabel}
                value={activeThemeChoice}
                onChange={handleSelectTheme}
                options={[
                  { value: "dark", label: t.themeDarkLabel, isUrdu },
                  { value: "parchment", label: t.themeParchmentLabel, isUrdu },
                  { value: "madani", label: t.themeMadaniLabel, isUrdu },
                ]}
              />
            </div>

            {/* Arabic Script */}
            <div className="space-y-2">
              <p className="text-[14px] font-medium text-[var(--text)]">{t.arabicScript}</p>
              <SegmentedControl<"uthmani" | "indopak">
                ariaLabel={t.arabicScript}
                value={activeScriptChoice}
                onChange={(val) => updateSetting("arabicScript", val as ArabicScriptMode)}
                options={[
                  { value: "uthmani", label: t.scriptUthmani, isUrdu },
                  { value: "indopak", label: t.scriptIndopak, isUrdu },
                ]}
              />
            </div>

            {/* Toggle rows: Translation, Bismillah, Reduced Motion */}
            <div className="divide-y divide-[var(--hairline)] border-t border-b border-[var(--hairline)]">
              <ToggleSettingRow
                label={t.showTranslation}
                checked={settings.showTranslation}
                isUrdu={isUrdu}
                onChange={(v) => updateSetting("showTranslation", v)}
              />
              <ToggleSettingRow
                label={t.showBismillah}
                checked={settings.showBismillah}
                isUrdu={isUrdu}
                onChange={(v) => updateSetting("showBismillah", v)}
              />
              <ToggleSettingRow
                label={t.reducedMotion}
                checked={settings.reducedMotion}
                isUrdu={isUrdu}
                onChange={(v) => updateSetting("reducedMotion", v)}
              />

              {/* Advanced (Translation & Tafsir Editions) */}
              <div>
                <ListRow
                  dir={isUrdu ? "rtl" : "ltr"}
                  title={t.advancedLabel}
                  onClick={() => setShowAdvanced((v) => !v)}
                />
                {showAdvanced && (
                  <div className="pb-2 divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
                    <ListRow
                      dir={isUrdu ? "rtl" : "ltr"}
                      title={t.enTranslation}
                      trailing={
                        <span className="text-[12.5px] text-[var(--muted)] truncate max-w-[140px]">
                          {findLabel(
                            catalog.englishTranslations,
                            settings.enTranslationId,
                            "Abdel Haleem"
                          )}
                        </span>
                      }
                      onClick={() => setActivePicker("enTr")}
                    />
                    <ListRow
                      dir={isUrdu ? "rtl" : "ltr"}
                      title={t.urTranslation}
                      trailing={
                        <span className="text-[12.5px] text-[var(--muted)] truncate max-w-[140px]">
                          {findLabel(
                            catalog.urduTranslations,
                            settings.urTranslationId,
                            "Jalandhari"
                          )}
                        </span>
                      }
                      onClick={() => setActivePicker("urTr")}
                    />
                    <ListRow
                      dir={isUrdu ? "rtl" : "ltr"}
                      title={t.enTafsir}
                      trailing={
                        <span className="text-[12.5px] text-[var(--muted)] truncate max-w-[140px]">
                          {findLabel(catalog.englishTafsirs, settings.enTafsirId, "Ibn Kathir")}
                        </span>
                      }
                      onClick={() => setActivePicker("enTafsir")}
                    />
                    <ListRow
                      dir={isUrdu ? "rtl" : "ltr"}
                      title={t.urTafsir}
                      trailing={
                        <span className="text-[12.5px] text-[var(--muted)] truncate max-w-[140px]">
                          {findLabel(catalog.urduTafsirs, settings.urTafsirId, "Bayan ul Quran")}
                        </span>
                      }
                      onClick={() => setActivePicker("urTafsir")}
                    />
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* GROUP 2: AUDIO */}
          <section className="space-y-4">
            <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>
              {t.settingsGroupAudio}
            </SectionHeading>

            <div className="space-y-2">
              <p className="text-[14px] font-medium text-[var(--text)]">{t.playbackSpeed}</p>
              <SegmentedControl<string>
                ariaLabel={t.playbackSpeed}
                value={String(settings.playbackSpeed)}
                onChange={(v) => updateSetting("playbackSpeed", Number(v) as PlaybackSpeed)}
                options={SPEEDS.map((s) => ({ value: String(s), label: `${s}×` }))}
              />
            </div>

            <div className="divide-y divide-[var(--hairline)] border-t border-b border-[var(--hairline)]">
              <ListRow
                dir={isUrdu ? "rtl" : "ltr"}
                title={t.reciterLabel}
                trailing={
                  <span className="text-[12.5px] text-[var(--muted)] truncate max-w-[150px]">
                    {findLabel(catalog.reciters, settings.reciterId, "Al-Husary")}
                  </span>
                }
                onClick={() => setActivePicker("reciter")}
              />
              <ToggleSettingRow
                label={t.autoScroll}
                checked={settings.autoScroll}
                isUrdu={isUrdu}
                onChange={(v) => updateSetting("autoScroll", v)}
              />
              <ToggleSettingRow
                label={t.autoAdvance}
                checked={settings.autoAdvance}
                isUrdu={isUrdu}
                onChange={(v) => updateSetting("autoAdvance", v)}
              />
            </div>
          </section>

          {/* GROUP 3: YOUR DATA (Backup + 114-Surah Offline Text Pack + Storage) */}
          <section className="space-y-4">
            <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>
              {t.settingsGroupData}
            </SectionHeading>

            {/* Offline 114-Surah Text Pack */}
            <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={
                    isUrdu
                      ? "urdu-nastaliq text-[14px] font-medium text-[var(--text)]"
                      : "text-[14px] font-medium text-[var(--text)]"
                  }
                >
                  {t.offlineTextPackLabel}
                </span>
                <bdi dir="ltr" className="font-sans text-[12.5px] tabular-nums text-[var(--accent)]">
                  {downloadProgress.done} / {downloadProgress.total}
                </bdi>
              </div>

              {(isDownloadingAll || downloadProgress.done > 0) && (
                <div dir="ltr" className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--track)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-200"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((downloadProgress.done / Math.max(1, downloadProgress.total)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              )}

              {offlineSummary && offlineSummary.estimatedUsageBytes !== null && (
                <div className="flex items-center justify-between text-[12px] text-[var(--muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>{t.storageUsedLabel}</span>
                  </span>
                  <bdi dir="ltr" className="font-sans tabular-nums">
                    {formatBytes(offlineSummary.estimatedUsageBytes)}
                  </bdi>
                </div>
              )}

              <div dir="ltr" className="flex items-center gap-2">
                {isDownloadingAll ? (
                  <button
                    type="button"
                    onClick={handleCancelDownloadAll}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-[13px] font-medium text-[var(--accent)]"
                  >
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>
                      {t.downloadingSurahs} ({downloadProgress.done}/114)
                    </span>
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={downloadProgress.done >= 114}
                    onClick={() => void handleDownloadAllText()}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-3 text-[13px] font-semibold text-[var(--accent-ink)] disabled:opacity-50"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {downloadProgress.done >= 114 ? t.savedOfflineLabel : t.downloadAll114}
                    </span>
                  </button>
                )}

                {((offlineSummary?.savedSurahIds.length ?? 0) > 0 ||
                  (offlineSummary?.audioSurahIds.length ?? 0) > 0) &&
                  !isDownloadingAll && (
                    <button
                      type="button"
                      onClick={() => void handleClearOfflineOnly()}
                      aria-label={t.clearOfflineData}
                      title={t.clearOfflineData}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--hairline)] bg-[var(--surface-elevated)] text-[var(--muted)] hover:text-[var(--text)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
              </div>
            </div>

            <div dir="ltr" className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportBackup}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 text-[13px] font-medium text-[var(--text)] hover:border-[var(--accent-border)] transition-colors"
              >
                <Download className="w-4 h-4 text-[var(--accent)]" />
                <span>{t.exportJson}</span>
              </button>

              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 text-[13px] font-medium text-[var(--text)] hover:border-[var(--accent-border)] transition-colors"
              >
                <Upload className="w-4 h-4 text-[var(--accent)]" />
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
              <p className="text-[12.5px] text-[var(--accent)]">{backupNotice}</p>
            )}

            <div className="divide-y divide-[var(--hairline)] border-t border-b border-[var(--hairline)]">
              <ListRow
                dir={isUrdu ? "rtl" : "ltr"}
                title={clearedToast ? t.cleared : t.clearProgressCache}
                showChevron={false}
                trailing={<Trash2 className="w-4 h-4 text-[var(--muted)]" />}
                onClick={() => {
                  onClearProgressAndCache();
                  setClearedToast(true);
                  window.setTimeout(() => setClearedToast(false), 2500);
                }}
              />

              {confirmReset ? (
                <div className="py-3 flex items-center justify-between gap-2">
                  <span className="text-[13px] text-[var(--text)]">{t.resetConfirmPrompt}</span>
                  <div dir="ltr" className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="min-h-[36px] rounded-xl border border-[var(--hairline)] px-3 text-[12.5px] text-[var(--muted)]"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        resetSettings();
                        setConfirmReset(false);
                      }}
                      className="min-h-[36px] rounded-xl bg-[var(--accent)] px-3 text-[12.5px] font-semibold text-[var(--accent-ink)]"
                    >
                      {t.confirm}
                    </button>
                  </div>
                </div>
              ) : (
                <ListRow
                  dir={isUrdu ? "rtl" : "ltr"}
                  title={t.resetAllSettings}
                  showChevron={false}
                  trailing={<RotateCcw className="w-4 h-4 text-[var(--muted)]" />}
                  onClick={() => setConfirmReset(true)}
                />
              )}

              <ListRow
                dir={isUrdu ? "rtl" : "ltr"}
                title={t.creditsAttribution}
                onClick={onOpenCredits}
              />
            </div>
          </section>
        </div>
      </SheetShell>

      {/* Nested Edition / Reciter Picker */}
      <SheetShell
        isOpen={Boolean(pickerConfig)}
        onClose={() => setActivePicker(null)}
        title={pickerConfig?.title ?? ""}
        dir={isUrdu ? "rtl" : "ltr"}
        doneLabel={t.close}
        zIndexClass="z-50"
      >
        {pickerConfig && (
          <div className="divide-y divide-[var(--hairline)]">
            {pickerConfig.options.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-[var(--muted)]">{t.comingSoon}</p>
            ) : (
              pickerConfig.options.map((opt) => {
                const active = pickerConfig.selectedId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      pickerConfig.onPick(opt.id);
                      setActivePicker(null);
                    }}
                    className="w-full min-h-[48px] flex items-center justify-between gap-3 py-3 text-left"
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-[14px] truncate ${
                          active ? "font-semibold text-[var(--accent)]" : "text-[var(--text)]"
                        }`}
                      >
                        {opt.name}
                      </p>
                      {opt.author_name && (
                        <p className="text-[12px] text-[var(--muted)] truncate">
                          {opt.author_name}
                        </p>
                      )}
                    </div>
                    {active && <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        )}
      </SheetShell>
    </>
  );
}

function ToggleSettingRow({
  label,
  checked,
  isUrdu,
  onChange,
}: {
  label: string;
  checked: boolean;
  isUrdu: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full min-h-[52px] flex items-center justify-between gap-3 py-3 text-left"
    >
      <span
        className={
          isUrdu
            ? "urdu-nastaliq text-[15px] font-medium text-[var(--text)]"
            : "text-[14.5px] font-medium text-[var(--text)]"
        }
      >
        {label}
      </span>
      <span
        dir="ltr"
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-[var(--accent)]" : "bg-[var(--track)]"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-[var(--bg)] transition-transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </span>
    </button>
  );
}
