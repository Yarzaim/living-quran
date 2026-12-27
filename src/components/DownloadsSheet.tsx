"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Trash2, X } from "lucide-react";
import { SheetShell } from "./SheetShell";
import { ListRow, SectionHeading, SegmentedControl } from "./ui/Primitives";
import type { ResourceOption } from "./SettingsSheet";
import { useSettings } from "@/context/SettingsContext";
import { QURAN_SURAH_INDEX } from "@/data/quran-index";
import { getUiStrings } from "@/lib/i18n";
import {
  deleteAllOfflineAudio,
  deleteOfflineSurahAudio,
  deleteOfflineTranslationSurahAudio,
  downloadOfflineSurahAudio,
  downloadOfflineTranslationSurahAudio,
  formatBytes,
  makeAudioKey,
  readDownloadedAudioList,
  readDownloadedTranslationList,
  type AudioDownloadProgress,
  type DownloadedSurahAudio,
  type DownloadedTranslationSurah,
} from "@/lib/offline-audio-store";
import type { PublicTranslationAudioSource } from "@/lib/translation-audio";

interface DownloadsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  reciters: ResourceOption[];
  translationAudioSources?: PublicTranslationAudioSource[];
}

const FALLBACK_RECITERS: ResourceOption[] = [
  { id: 6, name: "Mahmoud Khalil Al-Husary" },
  { id: 7, name: "Mishari Rashid al-`Afasy" },
  { id: 2, name: "AbdulBaset AbdulSamad" },
  { id: 3, name: "Abdur-Rahman as-Sudais" },
];

export function DownloadsSheet({
  isOpen,
  onClose,
  reciters,
  translationAudioSources = [],
}: DownloadsSheetProps) {
  const { settings } = useSettings();
  const lang = settings.lang;
  const isUrdu = lang === "ur";
  const t = getUiStrings(lang);

  const downloadableTrSources = useMemo(
    () => translationAudioSources.filter((s) => s.allowDownload),
    [translationAudioSources]
  );

  const [tab, setTab] = useState<"arabic" | "translation">("arabic");
  const reciterOptions = reciters.length > 0 ? reciters : FALLBACK_RECITERS;
  const [selectedReciterId, setSelectedReciterId] = useState<number>(settings.reciterId || 6);
  const [selectedTrSourceId, setSelectedTrSourceId] = useState<string>(
    downloadableTrSources[0]?.id ?? "en-ibrahim-walk"
  );
  const [showReciterPicker, setShowReciterPicker] = useState(false);
  const [query, setQuery] = useState("");
  const [downloads, setDownloads] = useState<DownloadedSurahAudio[]>([]);
  const [trDownloads, setTrDownloads] = useState<DownloadedTranslationSurah[]>([]);
  const [activeProgress, setActiveProgress] = useState<Record<string, AudioDownloadProgress>>({});
  const [trProgress, setTrProgress] = useState<Record<string, number>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  const abortMapRef = useRef<Map<string, AbortController>>(new Map());

  useEffect(() => {
    if (!isOpen) return;
    setDownloads(readDownloadedAudioList());
    setTrDownloads(readDownloadedTranslationList());
    setSelectedReciterId(settings.reciterId || 6);
    if (
      downloadableTrSources.length > 0 &&
      !downloadableTrSources.some((s) => s.id === selectedTrSourceId)
    ) {
      setSelectedTrSourceId(downloadableTrSources[0].id);
    }
    setErrorMsg(null);
  }, [isOpen, settings.reciterId, downloadableTrSources, selectedTrSourceId]);

  const activeTrSource = useMemo(
    () => downloadableTrSources.find((s) => s.id === selectedTrSourceId) ?? downloadableTrSources[0] ?? null,
    [downloadableTrSources, selectedTrSourceId]
  );

  const trDownloadMap = useMemo(() => {
    const map = new Map<string, DownloadedTranslationSurah>();
    for (const item of trDownloads) map.set(item.key, item);
    return map;
  }, [trDownloads]);

  const handleDownloadTranslation = async (surahId: number, ayahCount: number) => {
    if (!activeTrSource) return;
    const key = `${activeTrSource.id}:${surahId}`;
    if (abortMapRef.current.has(key)) return;
    const controller = new AbortController();
    abortMapRef.current.set(key, controller);
    setErrorMsg(null);
    setTrProgress((prev) => ({ ...prev, [key]: 2 }));
    try {
      await downloadOfflineTranslationSurahAudio({
        source: activeTrSource,
        surahId,
        ayahCount,
        signal: controller.signal,
        onProgress: (pct) => setTrProgress((prev) => ({ ...prev, [key]: pct })),
      });
      setTrDownloads(readDownloadedTranslationList());
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        setErrorMsg(err instanceof Error ? err.message : "Could not download translation audio.");
      }
    } finally {
      abortMapRef.current.delete(key);
      setTrProgress((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleCancelTranslation = (surahId: number) => {
    if (!activeTrSource) return;
    const key = `${activeTrSource.id}:${surahId}`;
    abortMapRef.current.get(key)?.abort();
    abortMapRef.current.delete(key);
  };

  const handleDeleteTranslation = async (sourceId: string, surahId: number) => {
    await deleteOfflineTranslationSurahAudio(sourceId, surahId);
    setTrDownloads(readDownloadedTranslationList());
  };

  const activeReciter = useMemo(() => {
    return (
      reciterOptions.find((r) => r.id === selectedReciterId) ?? {
        id: selectedReciterId,
        name: `Reciter #${selectedReciterId}`,
      }
    );
  }, [reciterOptions, selectedReciterId]);

  const downloadMap = useMemo(() => {
    const map = new Map<string, DownloadedSurahAudio>();
    for (const item of downloads) {
      map.set(item.key, item);
    }
    return map;
  }, [downloads]);

  const totalDownloadedBytes = useMemo(
    () => downloads.reduce((sum, item) => sum + item.byteSize, 0),
    [downloads]
  );

  const filteredSurahs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return QURAN_SURAH_INDEX;
    return QURAN_SURAH_INDEX.filter(
      (s) =>
        String(s.id) === q ||
        s.name.toLowerCase().includes(q) ||
        s.arabicName.includes(q) ||
        s.urduName.includes(q)
    );
  }, [query]);

  const handleDownload = async (surahId: number) => {
    const key = makeAudioKey(selectedReciterId, surahId);
    if (abortMapRef.current.has(key)) return;

    const controller = new AbortController();
    abortMapRef.current.set(key, controller);
    setErrorMsg(null);
    setActiveProgress((prev) => ({
      ...prev,
      [key]: {
        key,
        reciterId: selectedReciterId,
        surahId,
        receivedBytes: 0,
        totalBytes: 0,
        percent: 5,
      },
    }));

    try {
      await downloadOfflineSurahAudio({
        reciterId: selectedReciterId,
        reciterName: activeReciter.name,
        surahId,
        signal: controller.signal,
        onProgress: (p) => {
          setActiveProgress((prev) => ({ ...prev, [key]: p }));
        },
      });
      setDownloads(readDownloadedAudioList());
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        setErrorMsg(
          err instanceof Error ? err.message : "Could not download recitation audio."
        );
      }
    } finally {
      abortMapRef.current.delete(key);
      setActiveProgress((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleCancel = (surahId: number) => {
    const key = makeAudioKey(selectedReciterId, surahId);
    const controller = abortMapRef.current.get(key);
    if (controller) {
      controller.abort();
      abortMapRef.current.delete(key);
    }
  };

  const handleDeleteOne = async (reciterId: number, surahId: number) => {
    await deleteOfflineSurahAudio(reciterId, surahId);
    setDownloads(readDownloadedAudioList());
  };

  const handleDeleteAll = async () => {
    for (const ctrl of abortMapRef.current.values()) {
      ctrl.abort();
    }
    abortMapRef.current.clear();
    setActiveProgress({});
    await deleteAllOfflineAudio();
    setDownloads([]);
    setConfirmDeleteAll(false);
  };

  return (
    <>
      <SheetShell
        isOpen={isOpen}
        onClose={onClose}
        title={isUrdu ? "آف لائن تلاوت" : lang === "roman" ? "Offline Tilawat" : "Audio Downloads"}
        dir={isUrdu ? "rtl" : "ltr"}
        doneLabel={t.done}
        zIndexClass="z-50"
      >
        <div className="space-y-5">
          {/* Credits & policy notice */}
          <p className="text-[12.5px] leading-relaxed text-[var(--muted)]">
            Arabic recitations via Quran Foundation; English &amp; Urdu translation audio via
            EveryAyah.com. Downloaded audio stays private inside the app and cannot be exported.
          </p>

          {downloadableTrSources.length > 0 && (
            <SegmentedControl<"arabic" | "translation">
              ariaLabel="Audio download type"
              value={tab}
              onChange={(v) => setTab(v)}
              options={[
                { value: "arabic", label: "Arabic Recitation" },
                { value: "translation", label: "EN / UR Translation" },
              ]}
            />
          )}

          {tab === "translation" && activeTrSource ? (
            <>
              <section className="space-y-2">
                <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>Translation Voice</SectionHeading>
                <div className="divide-y divide-[var(--hairline)] border-t border-b border-[var(--hairline)]">
                  {downloadableTrSources.map((src) => {
                    const active = src.id === activeTrSource.id;
                    return (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => setSelectedTrSourceId(src.id)}
                        className="w-full min-h-[48px] flex items-center justify-between gap-3 py-2.5 text-left"
                      >
                        <div className="min-w-0">
                          <p
                            className={`text-[13.5px] truncate ${
                              active ? "font-semibold text-[var(--accent)]" : "text-[var(--text)]"
                            }`}
                          >
                            {src.label}
                          </p>
                          <p className="text-[11.5px] text-[var(--muted)] truncate">
                            {src.creditText}
                          </p>
                        </div>
                        {active && <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </section>

              {errorMsg && <p className="text-[12.5px] text-[var(--accent)]">{errorMsg}</p>}

              <div>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter surahs by name or number..."
                  className="w-full min-h-[44px] rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3.5 text-[14px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent-border)] focus:outline-none"
                />
              </div>

              <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
                {filteredSurahs.map((surah) => {
                  const key = `${activeTrSource.id}:${surah.id}`;
                  const existing = trDownloadMap.get(key);
                  const pct = trProgress[key];
                  return (
                    <div
                      key={surah.id}
                      className="py-3 flex items-center justify-between gap-3 min-h-[56px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2">
                          <span className="text-[12px] text-[var(--muted)] tabular-nums">
                            {surah.id}
                          </span>
                          <p className="text-[14.5px] font-medium text-[var(--text)] truncate">
                            {surah.name}
                          </p>
                        </div>
                        {typeof pct === "number" ? (
                          <div className="mt-1.5 space-y-1">
                            <div className="flex items-center justify-between text-[11.5px] text-[var(--muted)]">
                              <span>Downloading ayahs...</span>
                              <span>{pct}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--track)]">
                              <div
                                className="h-full rounded-full bg-[var(--accent)] transition-all duration-150"
                                style={{ width: `${Math.max(4, pct)}%` }}
                              />
                            </div>
                          </div>
                        ) : existing ? (
                          <p className="text-[12px] text-[var(--accent)] truncate">
                            {formatBytes(existing.byteSize)} · {activeTrSource.reader}
                          </p>
                        ) : (
                          <p className="text-[12px] text-[var(--muted)]">
                            {surah.ayahCount} ayahs
                          </p>
                        )}
                      </div>

                      <div dir="ltr" className="shrink-0">
                        {typeof pct === "number" ? (
                          <button
                            type="button"
                            onClick={() => handleCancelTranslation(surah.id)}
                            className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--hairline)] px-2.5 text-[12px] text-[var(--muted)]"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Cancel</span>
                          </button>
                        ) : existing ? (
                          <button
                            type="button"
                            onClick={() =>
                              void handleDeleteTranslation(existing.sourceId, existing.surahId)
                            }
                            className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--hairline)] px-2.5 text-[12px] text-[var(--muted)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              void handleDownloadTranslation(surah.id, surah.ayahCount)
                            }
                            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 text-[12.5px] font-medium text-[var(--text)]"
                          >
                            <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
                            <span>Download</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              {/* Reciter selector */}
          <section className="space-y-2">
            <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>
              {isUrdu ? "قاری" : lang === "roman" ? "Qari" : "Reciter"}
            </SectionHeading>
            <div className="border-t border-b border-[var(--hairline)]">
              <ListRow
                dir={isUrdu ? "rtl" : "ltr"}
                title={activeReciter.name}
                subtitle={
                  downloads.length > 0
                    ? `${downloads.length} downloaded · ${formatBytes(totalDownloadedBytes)}`
                    : "Choose a surah below to download"
                }
                onClick={() => setShowReciterPicker(true)}
              />
            </div>
          </section>

          {errorMsg && <p className="text-[12.5px] text-[var(--accent)]">{errorMsg}</p>}

          {/* Delete all audio bar */}
          {downloads.length > 0 && (
            <div>
              {confirmDeleteAll ? (
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--surface)] p-3 space-y-2">
                  <p className="text-[12.5px] text-[var(--text)]">
                    Delete all {downloads.length} downloaded recitations (
                    {formatBytes(totalDownloadedBytes)})? Bookmarks and notes are not affected.
                  </p>
                  <div dir="ltr" className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAll(false)}
                      className="min-h-[36px] rounded-xl border border-[var(--hairline)] px-3 text-[12.5px] text-[var(--muted)]"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAll()}
                      className="min-h-[36px] rounded-xl bg-[var(--accent)] px-3 text-[12.5px] font-semibold text-[var(--accent-ink)]"
                    >
                      Delete all
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAll(true)}
                  className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--hairline)] px-3 text-[12.5px] text-[var(--muted)] hover:text-[var(--text)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    Delete all downloaded audio ({formatBytes(totalDownloadedBytes)})
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Filter surahs */}
          <div>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter surahs by name or number..."
              className="w-full min-h-[44px] rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3.5 text-[14px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent-border)] focus:outline-none"
            />
          </div>

          {/* 114-Surah download list */}
          <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
            {filteredSurahs.map((surah) => {
              const key = makeAudioKey(selectedReciterId, surah.id);
              const existing = downloadMap.get(key);
              const prog = activeProgress[key];

              return (
                <div
                  key={surah.id}
                  className="py-3 flex items-center justify-between gap-3 min-h-[56px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[12px] text-[var(--muted)] tabular-nums">
                        {surah.id}
                      </span>
                      <p className="text-[14.5px] font-medium text-[var(--text)] truncate">
                        {surah.name}
                      </p>
                    </div>
                    {prog ? (
                      <div className="mt-1.5 space-y-1">
                        <div className="flex items-center justify-between text-[11.5px] text-[var(--muted)]">
                          <span>
                            {prog.totalBytes > 0
                              ? `${formatBytes(prog.receivedBytes)} / ${formatBytes(
                                  prog.totalBytes
                                )}`
                              : formatBytes(prog.receivedBytes)}
                          </span>
                          <span>{prog.percent}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--track)]">
                          <div
                            className="h-full rounded-full bg-[var(--accent)] transition-all duration-150"
                            style={{ width: `${Math.max(4, prog.percent)}%` }}
                          />
                        </div>
                      </div>
                    ) : existing ? (
                      <p className="text-[12px] text-[var(--accent)] truncate">
                        {formatBytes(existing.byteSize)} · {existing.reciterName}
                      </p>
                    ) : (
                      <p className="text-[12px] text-[var(--muted)]">
                        {surah.ayahCount} ayahs
                      </p>
                    )}
                  </div>

                  <div dir="ltr" className="shrink-0">
                    {prog ? (
                      <button
                        type="button"
                        onClick={() => handleCancel(surah.id)}
                        aria-label={`Cancel download for ${surah.name}`}
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--hairline)] px-2.5 text-[12px] text-[var(--muted)] hover:text-[var(--text)]"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    ) : existing ? (
                      <button
                        type="button"
                        onClick={() => void handleDeleteOne(existing.reciterId, existing.surahId)}
                        aria-label={`Delete ${surah.name} audio`}
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--hairline)] px-2.5 text-[12px] text-[var(--muted)] hover:text-[var(--text)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleDownload(surah.id)}
                        aria-label={`Download ${surah.name} audio`}
                        className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 text-[12.5px] font-medium text-[var(--text)] hover:border-[var(--accent-border)]"
                      >
                        <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
                        <span>Download</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
            </>
          )}
        </div>
      </SheetShell>

      {/* Reciter Picker */}
      <SheetShell
        isOpen={showReciterPicker}
        onClose={() => setShowReciterPicker(false)}
        title={isUrdu ? "قاری" : lang === "roman" ? "Qari" : "Reciter"}
        dir={isUrdu ? "rtl" : "ltr"}
        doneLabel={t.close}
        zIndexClass="z-50"
      >
        <div className="divide-y divide-[var(--hairline)]">
          {reciterOptions.map((opt) => {
            const active = opt.id === selectedReciterId;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setSelectedReciterId(opt.id);
                  setShowReciterPicker(false);
                }}
                className="w-full min-h-[48px] flex items-center justify-between gap-3 py-3 text-left"
              >
                <span
                  className={`text-[14px] truncate ${
                    active ? "font-semibold text-[var(--accent)]" : "text-[var(--text)]"
                  }`}
                >
                  {opt.name}
                </span>
                {active && <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />}
              </button>
            );
          })}
        </div>
      </SheetShell>
    </>
  );
}
