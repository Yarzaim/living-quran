"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download, RefreshCw, RotateCcw, Trash2, Upload } from "lucide-react";
import { SheetShell } from "./SheetShell";
import { DownloadsSheet } from "./DownloadsSheet";
import { ListRow, SectionHeading, SegmentedControl } from "./ui/Primitives";
import {
  useSettings,
  type ArabicScriptMode,
  type PaletteTheme,
  type PlaybackSpeed,
} from "@/context/SettingsContext";
import { useBookmarks, type BookmarkRecord } from "@/context/BookmarksContext";
import { useJournal, type JournalEntry } from "@/context/JournalContext";
import { useOfflineSync } from "@/context/OfflineSyncContext";
import { useProgress, type ReadingProgressState } from "@/context/ProgressContext";
import {
  PACK_ESTIMATED_DOWNLOAD_MB,
  type OfflineLanguagePack,
} from "@/lib/offline-sync-db";
import { formatBytes, readDownloadedAudioList } from "@/lib/offline-audio-store";
import { checkForAppUpdate, type AppUpdateCheckResult } from "@/lib/app-updater";
import { getNativePlugin } from "@/lib/native-bridge";
import type { PublicTranslationAudioSource } from "@/lib/translation-audio";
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
  catalog: ResourcesCatalog;
  translationAudioSources?: PublicTranslationAudioSource[];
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
  catalog,
  translationAudioSources = [],
}: SettingsSheetProps) {
  const { settings, updateSetting, resetSettings } = useSettings();
  const { bookmarks, lastRead, replaceAllBookmarks, replaceLastRead } = useBookmarks();
  const { entries: journalEntries, replaceAllEntries } = useJournal();
  const { progress, replaceProgress } = useProgress();
  const {
    syncState,
    isReadyOffline,
    isSyncOverdue,
    isDownloading,
    isUpdating,
    isDeleting,
    progress: syncProgress,
    lastUpdateSummary,
    startDownload,
    cancelDownload,
    checkForUpdates,
    deleteOfflineData,
  } = useOfflineSync();

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showDownloads, setShowDownloads] = useState(false);
  const [audioDownloadSummary, setAudioDownloadSummary] = useState({ count: 0, bytes: 0 });
  const [activePicker, setActivePicker] = useState<PickerKind>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteOffline, setConfirmDeleteOffline] = useState(false);
  const [selectedPack, setSelectedPack] = useState<OfflineLanguagePack>("both");
  const [clearedToast, setClearedToast] = useState(false);

  // Sync pack selector with persisted downloaded pack once hydrated
  useEffect(() => {
    if (syncState.status === "ready" || syncState.completedResources.length > 0) {
      setSelectedPack(syncState.languagePack);
    }
  }, [syncState.status, syncState.languagePack, syncState.completedResources.length]);

  useEffect(() => {
    if (!isOpen && !showDownloads) return;
    const list = readDownloadedAudioList();
    setAudioDownloadSummary({
      count: list.length,
      bytes: list.reduce((sum, item) => sum + item.byteSize, 0),
    });
  }, [isOpen, showDownloads]);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [appUpdateInfo, setAppUpdateInfo] = useState<AppUpdateCheckResult | null>(null);
  const [isCheckingAppUpdate, setIsCheckingAppUpdate] = useState(false);
  const [isInstallingAppUpdate, setIsInstallingAppUpdate] = useState(false);
  const [appUpdateProgress, setAppUpdateProgress] = useState<number | null>(null);
  const [appUpdateMsg, setAppUpdateMsg] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleExportBackup = async () => {
    try {
      const payload = {
        app: "living-quran",
        exportedAt: new Date().toISOString(),
        bookmarks,
        lastRead,
        journal: journalEntries,
        progress,
      };
      const jsonText = JSON.stringify(payload, null, 2);
      const fileName = `living-quran-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const native = getNativePlugin();
      if (native) {
        await native.saveBackupFile({ jsonText, fileName });
        setBackupNotice("Backup saved to Downloads/Living Quran");
      } else {
        const blob = new Blob([jsonText], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        setBackupNotice(t.savedPrivately);
      }
    } catch {
      setBackupNotice(t.retry);
    }
    window.setTimeout(() => setBackupNotice(null), 4000);
  };

  const handleCheckAppUpdate = async () => {
    setIsCheckingAppUpdate(true);
    setAppUpdateMsg(null);
    try {
      const res = await checkForAppUpdate();
      setAppUpdateInfo(res);
      if (!res.hasUpdate) {
        setAppUpdateMsg(`Up to date (v${res.installedVersionName})`);
      } else if (res.latest) {
        setAppUpdateMsg(`Version ${res.latest.versionName} is available`);
      }
    } catch {
      setAppUpdateMsg("Could not check for updates right now.");
    } finally {
      setIsCheckingAppUpdate(false);
    }
  };

  const handleInstallAppUpdate = async () => {
    const native = getNativePlugin();
    const latest = appUpdateInfo?.latest;
    if (!native || !latest || !appUpdateInfo?.canInstall) return;
    setIsInstallingAppUpdate(true);
    setAppUpdateProgress(1);
    setAppUpdateMsg(null);
    let handle: { remove: () => Promise<void> } | null = null;
    try {
      handle = await native.addListener("apkDownloadProgress", ({ percent }) => {
        setAppUpdateProgress(percent);
      });
      await native.downloadVerifyAndInstallApk({
        apkUrl: latest.apkUrl,
        expectedSha256: latest.sha256,
        versionName: latest.versionName,
      });
      setAppUpdateMsg("Checksum verified · Opening Android installer...");
    } catch (err) {
      setAppUpdateMsg(err instanceof Error ? err.message : "Update failed.");
    } finally {
      await handle?.remove().catch(() => {});
      setIsInstallingAppUpdate(false);
      setAppUpdateProgress(null);
    }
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

          {/* OFFLINE READING (Quran Foundation Content Sync) */}
          <section className="space-y-4">
            <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>
              {isUrdu ? "آف لائن مطالعہ" : lang === "roman" ? "Offline mutala" : "Offline reading"}
            </SectionHeading>

            <div className="space-y-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
              <div className="space-y-1.5">
                <p
                  dir={isUrdu ? "rtl" : "ltr"}
                  className={
                    isUrdu
                      ? "urdu-nastaliq text-[13.5px] text-[var(--muted)]"
                      : "text-[12.5px] text-[var(--muted)]"
                  }
                >
                  {isUrdu
                    ? "عربی قرآن، ترجمہ، تفسیر، لفظی معانی اور قاری کے اوقات شامل ہیں۔"
                    : lang === "roman"
                    ? "Arabi Quran, tarjuma, tafsir, lafzi ma'ani aur qari ke auqaat shamil hain."
                    : "Includes Arabic Quran, translation, tafsir, word meanings, and ayah timestamps."}
                </p>

                <SegmentedControl<OfflineLanguagePack>
                  ariaLabel="Offline language pack"
                  value={selectedPack}
                  onChange={(val) => setSelectedPack(val)}
                  options={[
                    { value: "en", label: `English (~${PACK_ESTIMATED_DOWNLOAD_MB.en} MB)` },
                    { value: "ur", label: `اردو (~${PACK_ESTIMATED_DOWNLOAD_MB.ur} MB)` },
                    { value: "both", label: `Both (~${PACK_ESTIMATED_DOWNLOAD_MB.both} MB)` },
                  ]}
                />
              </div>

              {isDownloading && syncProgress ? (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--muted)]">
                    <span className="truncate">
                      {syncProgress.totalSteps > 0
                        ? `${syncProgress.step}/${syncProgress.totalSteps} · ${syncProgress.label}`
                        : syncProgress.label}
                    </span>
                    <span dir="ltr" className="font-medium text-[var(--text)]">
                      {syncProgress.percent}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--track)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-all duration-200"
                      style={{ width: `${Math.max(2, syncProgress.percent)}%` }}
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={cancelDownload}
                      className="min-h-[36px] rounded-xl border border-[var(--hairline)] px-3 text-[12.5px] text-[var(--muted)] hover:text-[var(--text)]"
                    >
                      {t.cancel}
                    </button>
                  </div>
                </div>
              ) : isReadyOffline ? (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="font-medium text-[var(--accent)]">
                      Ready · {syncState.verifiedChapters} surahs ·{" "}
                      {syncState.verifiedVerses.toLocaleString()} ayahs
                    </span>
                    {syncState.lastSyncedAt && (
                      <span className="text-[11.5px] text-[var(--muted)]">
                        {new Date(syncState.lastSyncedAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>

                  {isSyncOverdue && (
                    <p className="text-[12px] text-[var(--muted)]">
                      Update pending — will sync automatically when online.
                    </p>
                  )}

                  {lastUpdateSummary && (
                    <p className="text-[12px] text-[var(--muted)]">{lastUpdateSummary}</p>
                  )}

                  <div dir="ltr" className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => checkForUpdates(true)}
                      className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--hairline)] bg-[var(--bg)] px-3 text-[12.5px] font-medium text-[var(--text)] hover:border-[var(--accent-border)] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 text-[var(--accent)] ${
                          isUpdating ? "animate-spin" : ""
                        }`}
                      />
                      <span>{isUpdating ? "Checking..." : "Check for updates"}</span>
                    </button>

                    {selectedPack !== syncState.languagePack && (
                      <button
                        type="button"
                        onClick={() => startDownload(selectedPack, { resume: false })}
                        className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-[12.5px] font-semibold text-[var(--accent-ink)]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download (~{PACK_ESTIMATED_DOWNLOAD_MB[selectedPack]} MB)</span>
                      </button>
                    )}
                  </div>

                  {confirmDeleteOffline ? (
                    <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg)] p-3 space-y-2">
                      <p className="text-[12.5px] text-[var(--text)]">
                        Delete downloaded offline Quran data? Your bookmarks and notes will not be
                        affected.
                      </p>
                      <div dir="ltr" className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOffline(false)}
                          className="min-h-[36px] rounded-xl border border-[var(--hairline)] px-3 text-[12.5px] text-[var(--muted)]"
                        >
                          {t.cancel}
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={async () => {
                            await deleteOfflineData();
                            setConfirmDeleteOffline(false);
                          }}
                          className="min-h-[36px] rounded-xl bg-[var(--accent)] px-3 text-[12.5px] font-semibold text-[var(--accent-ink)] disabled:opacity-50"
                        >
                          {isDeleting ? "Deleting..." : "Delete offline data"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOffline(true)}
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--hairline)] px-3 text-[12.5px] text-[var(--muted)] hover:text-[var(--text)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete offline data</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5 pt-1">
                  {syncState.lastError && (
                    <p className="text-[12px] text-[var(--accent)]">{syncState.lastError}</p>
                  )}

                  {syncState.completedResources.length > 0 &&
                  syncState.languagePack === selectedPack ? (
                    <div dir="ltr" className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startDownload(selectedPack, { resume: true })}
                        className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-3 text-[13px] font-semibold text-[var(--accent-ink)]"
                      >
                        <Download className="w-4 h-4" />
                        <span>
                          Resume download ({syncState.completedResources.length}/
                          {syncState.totalResources || "?"})
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startDownload(selectedPack, { resume: false })}
                        className="min-h-[44px] rounded-xl border border-[var(--hairline)] px-3 text-[12.5px] text-[var(--muted)]"
                      >
                        Restart
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startDownload(selectedPack, { resume: false })}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--accent-ink)]"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        Download for offline (~{PACK_ESTIMATED_DOWNLOAD_MB[selectedPack]} MB)
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="border-t border-b border-[var(--hairline)]">
              <ListRow
                dir={isUrdu ? "rtl" : "ltr"}
                title={
                  isUrdu
                    ? "آف لائن آڈیو ڈاؤن لوڈز"
                    : lang === "roman"
                    ? "Offline Audio Downloads"
                    : "Offline Audio Downloads"
                }
                subtitle={
                  audioDownloadSummary.count > 0
                    ? `${audioDownloadSummary.count} downloaded · ${formatBytes(
                        audioDownloadSummary.bytes
                      )}`
                    : "Download Arabic & translation audio privately inside the app"
                }
                onClick={() => setShowDownloads(true)}
              />
            </div>
          </section>

          {/* GROUP 3: YOUR DATA (Backup + Storage + Credits) */}
          <section className="space-y-4">
            <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>
              {t.settingsGroupData}
            </SectionHeading>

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
                title={isCheckingAppUpdate ? "Checking for app updates..." : "Check for updates"}
                subtitle={
                  appUpdateMsg ??
                  (appUpdateInfo
                    ? `Installed v${appUpdateInfo.installedVersionName}`
                    : "Check for a newer version of Living Quran")
                }
                showChevron={false}
                trailing={
                  <RefreshCw
                    className={`w-4 h-4 text-[var(--muted)] ${
                      isCheckingAppUpdate ? "animate-spin" : ""
                    }`}
                  />
                }
                onClick={() => void handleCheckAppUpdate()}
              />

              {appUpdateInfo?.hasUpdate && appUpdateInfo.canInstall && (
                <div className="py-3 space-y-2">
                  {appUpdateInfo.latest?.releaseNotes && (
                    <p className="text-[12px] text-[var(--muted)]">
                      {appUpdateInfo.latest.releaseNotes}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={isInstallingAppUpdate}
                    onClick={() => void handleInstallAppUpdate()}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--accent-ink)] disabled:opacity-50"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {isInstallingAppUpdate
                        ? `Downloading & verifying... ${appUpdateProgress ?? 0}%`
                        : `Download & install v${appUpdateInfo.latest?.versionName}`}
                    </span>
                  </button>
                </div>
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

      <DownloadsSheet
        isOpen={showDownloads}
        onClose={() => setShowDownloads(false)}
        reciters={catalog.reciters}
        translationAudioSources={translationAudioSources}
      />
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
