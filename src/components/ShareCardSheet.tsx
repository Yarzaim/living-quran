"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, Download, Loader2, Minus, Pause, Play, Plus, Share2 } from "lucide-react";
import { SheetShell } from "./SheetShell";
import { PrimaryButton, SegmentedControl } from "./ui/Primitives";
import { useSettings } from "@/context/SettingsContext";
import {
  exportSyncedAudioClip,
  pickSupportedVideoMime,
  type ClipAyahSlide,
  type ShareContentLayout,
} from "@/lib/export-audio-clip";
import {
  ensureShareCardFontsLoaded,
  exportShareCardImage,
  measureShareCardFit,
} from "@/lib/share-card-renderer";
import {
  buildGeometricPatternDataUri,
  getDefaultPaletteForEra,
  getSharePalette,
  SHARE_PALETTES,
  type ShareBgStyle,
  type SharePaletteId,
} from "@/lib/share-card-themes";
import {
  buildTranslationAyahAudioUrl,
  getShareAllowedVoiceForLang,
  type PublicTranslationAudioSource,
} from "@/lib/translation-audio";
import { apiUrl } from "@/lib/api-url";
import { blobToBase64, getNativePlugin } from "@/lib/native-bridge";
import { getUiStrings } from "@/lib/i18n";
import type {
  ApiAudioData,
  ApiCredits,
  ApiVerseItem,
  DataProvider,
  LanguageCode,
  RomanSourceType,
  SeerahMetadata,
} from "@/types/surah";

type ShareMode = "text" | "audio";

interface ShareCardSheetProps {
  isOpen: boolean;
  onClose: () => void;
  seerah: SeerahMetadata;
  verses: ApiVerseItem[];
  activeAyah: number;
  audioData: ApiAudioData | null;
  lang: LanguageCode;
  romanSource: RomanSourceType;
  provider: DataProvider;
  hasLiveData: boolean;
  credits: ApiCredits | null;
  translationAudioSources: PublicTranslationAudioSource[];
}

function cleanArabic(raw: string): string {
  return raw.replace(/[\uE000-\uF8FF\u06DD]/g, "").replace(/\s+/g, " ").trim();
}

/**
 * Share Card Sheet:
 * - 2 formats: Image (1080×1350 PNG) | Audio clip (1080×1350 MP4/WebM)
 * - Both formats share the exact same Canvas 2D design, fonts, full surah title, and single-line footer
 * - 3 layouts: Arabic | Both | Translation
 * - 3 colours: Emerald | Indigo | Parchment
 * - 3 backgrounds: Solid | Gradient | Geometric
 * - Refuses to shrink overly long ayahs (e.g. 2:282) into unreadable tiny text; shows a clear message instead
 */
export function ShareCardSheet({
  isOpen,
  onClose,
  seerah,
  verses,
  activeAyah,
  audioData,
  lang,
  romanSource,
  provider,
  hasLiveData,
  credits,
  translationAudioSources,
}: ShareCardSheetProps) {
  const { settings } = useSettings();
  const t = getUiStrings(lang);
  const isUrdu = lang === "ur";

  const [mode, setMode] = useState<ShareMode>("text");
  const [contentLayout, setContentLayout] = useState<ShareContentLayout>("both");
  const [shareAudioTrack, setShareAudioTrack] = useState<"arabic" | "arabic-translation">("arabic");
  const [ayahCount, setAyahCount] = useState<number>(1);
  const [paletteId, setPaletteId] = useState<SharePaletteId>(() =>
    getDefaultPaletteForEra(seerah.eraTheme)
  );
  const [bgStyle, setBgStyle] = useState<ShareBgStyle>("gradient");
  const [exportLang, setExportLang] = useState<"en" | "ur">(lang === "ur" ? "ur" : "en");
  const [fontsReadyTick, setFontsReadyTick] = useState(0);

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState(false);
  const [savedMedia, setSavedMedia] = useState<{
    contentUri: string;
    mimeType: string;
    displayName: string;
  } | null>(null);

  // Audio preview playback state
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewAyahNum, setPreviewAyahNum] = useState<number>(activeAyah);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setExportLang(lang === "ur" ? "ur" : "en");
    setPaletteId(getDefaultPaletteForEra(seerah.eraTheme));
    setPreviewAyahNum(activeAyah);
    setExportError(null);
    setExportSuccess(false);
    let cancelled = false;
    void ensureShareCardFontsLoaded().then(() => {
      if (!cancelled) setFontsReadyTick((n) => n + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, lang, seerah.eraTheme, activeAyah]);

  // Stop preview & abort any running export on close
  useEffect(() => {
    if (!isOpen) {
      previewAudioRef.current?.pause();
      setIsPreviewPlaying(false);
      abortRef.current?.abort();
      setIsExporting(false);
    }
  }, [isOpen]);

  const palette = getSharePalette(paletteId);
  const useIndoPak =
    settings.arabicScript === "indopak" || (settings.arabicScript === "auto" && exportLang === "ur");

  const selectedVerses = useMemo(() => {
    const startIdx = Math.max(
      0,
      verses.findIndex((v) => v.number === activeAyah)
    );
    return verses.slice(startIdx, startIdx + ayahCount);
  }, [verses, activeAyah, ayahCount]);

  const firstAyahNum = selectedVerses[0]?.number ?? activeAyah;
  const lastAyahNum = selectedVerses[selectedVerses.length - 1]?.number ?? activeAyah;
  const rangeLabel =
    firstAyahNum === lastAyahNum
      ? `${seerah.id}:${firstAyahNum}`
      : `${seerah.id}:${firstAyahNum}–${lastAyahNum}`;

  const resolveTranslation = (v: ApiVerseItem): string => {
    if (exportLang === "ur") return v.translations.ur;
    if (lang === "roman" && romanSource === "local-seerah") {
      return seerah.romanUrduLocal?.[String(v.number)] ?? v.translations.en;
    }
    return v.translations.en;
  };

  const slides: ClipAyahSlide[] = useMemo(() => {
    const tsMap = new Map((audioData?.timestamps ?? []).map((item) => [item.verseKey, item]));
    return selectedVerses.map((v, idx) => {
      const ts = tsMap.get(v.verseKey);
      return {
        number: v.number,
        verseKey: v.verseKey,
        arabicText: cleanArabic(
          useIndoPak && v.textIndopakNastaleeq ? v.textIndopakNastaleeq : v.textUthmani
        ),
        translationText: resolveTranslation(v),
        timestampFromMs: ts?.timestampFrom ?? idx * 4500,
        timestampToMs: ts?.timestampTo ?? (idx + 1) * 4500,
        segments: ts?.segments,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVerses, audioData?.timestamps, useIndoPak, exportLang, lang, romanSource]);

  const resolvedTranslatorCredit = useMemo(() => {
    if (contentLayout === "arabic-only") return null;
    if (exportLang === "ur") {
      return credits?.translations?.ur || "Fatah Muhammad Jalandhari";
    }
    return credits?.translations?.en || "M.A.S. Abdel Haleem";
  }, [contentLayout, exportLang, credits?.translations?.en, credits?.translations?.ur]);

  const shareAllowedVoice = useMemo(
    () =>
      getShareAllowedVoiceForLang(
        translationAudioSources,
        exportLang,
        exportLang === "ur" ? settings.urAudioVoiceId : settings.enAudioVoiceId
      ),
    [translationAudioSources, exportLang, settings.urAudioVoiceId, settings.enAudioVoiceId]
  );

  const canUseTranslationAudioInShare =
    mode === "audio" && contentLayout !== "arabic-only" && Boolean(shareAllowedVoice);
  const useTranslationAudioInShare =
    canUseTranslationAudioInShare && shareAudioTrack === "arabic-translation";

  // Automatically reset to Arabic-only share audio if the voice loses allowInShare or layout becomes arabic-only
  useEffect(() => {
    if (!canUseTranslationAudioInShare && shareAudioTrack !== "arabic") {
      setShareAudioTrack("arabic");
    }
  }, [canUseTranslationAudioInShare, shareAudioTrack]);

  const fitResult = useMemo(() => {
    // Include fontsReadyTick so layout re-measures once Amiri / Nastaliq / Plus Jakarta are loaded
    void fontsReadyTick;
    return measureShareCardFit({
      slides,
      contentLayout,
      isUrduTranslation: exportLang === "ur",
      isVideoFrame: mode === "audio",
    });
  }, [slides, contentLayout, exportLang, mode, fontsReadyTick]);

  const isTooLong = !fitResult.fits;

  const clipDurationSec = useMemo(() => {
    if (slides.length === 0) return 0;
    const rawSec = Math.max(
      1,
      Math.round((slides[slides.length - 1].timestampToMs - slides[0].timestampFromMs) / 1000)
    );
    return Math.min(slides.length === 1 ? 65 : 35, rawSec);
  }, [slides]);

  const proxyAudioUrl = audioData?.audioUrl
    ? apiUrl(`/api/audio-proxy?url=${encodeURIComponent(audioData.audioUrl)}`)
    : "";
  const canExportAudio =
    Boolean(proxyAudioUrl) &&
    Boolean(audioData?.timestamps?.length) &&
    Boolean(pickSupportedVideoMime());

  const togglePreview = () => {
    const el = previewAudioRef.current;
    if (!el || !proxyAudioUrl || slides.length === 0) return;
    if (isPreviewPlaying) {
      el.pause();
      setIsPreviewPlaying(false);
      return;
    }
    el.currentTime = slides[0].timestampFromMs / 1000;
    void el.play().then(
      () => setIsPreviewPlaying(true),
      () => setIsPreviewPlaying(false)
    );
  };

  const handleTimeUpdatePreview = () => {
    const el = previewAudioRef.current;
    if (!el || slides.length === 0) return;
    const ms = el.currentTime * 1000;
    const endMs = slides[slides.length - 1].timestampToMs;
    if (ms >= endMs) {
      el.pause();
      setIsPreviewPlaying(false);
      setPreviewAyahNum(slides[0].number);
      return;
    }
    const active = slides.find((s) => ms >= s.timestampFromMs && ms < s.timestampToMs);
    if (active) setPreviewAyahNum(active.number);
  };

  const handleExportImage = async () => {
    if (slides.length === 0 || isTooLong) return;
    setIsExporting(true);
    setExportError(null);
    setExportSuccess(false);
    setSavedMedia(null);
    try {
      const result = await exportShareCardImage({
        slides,
        contentLayout,
        isUrduTranslation: exportLang === "ur",
        paletteId,
        bgStyle,
        surahNumber: seerah.id,
        surahTitle: seerah.title.en,
        rangeLabel,
        translatorCredit: resolvedTranslatorCredit,
        reciterName: audioData?.reciterName ?? null,
        hasLiveQfData: provider === "quran-foundation" && hasLiveData,
      });

      const fileName = `living-quran-${seerah.id}-${firstAyahNum}.png`;
      const native = getNativePlugin();
      if (native) {
        const base64 = await blobToBase64(result.blob);
        const saved = await native.saveToGallery({
          base64,
          mimeType: "image/png",
          fileName,
          album: "Living Quran",
        });
        setSavedMedia({
          contentUri: saved.contentUri,
          mimeType: "image/png",
          displayName: saved.displayName,
        });
      } else {
        const url = URL.createObjectURL(result.blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
      setExportSuccess(true);
    } catch (err) {
      if (err instanceof Error && err.message === "TOO_LONG") {
        setExportError(t.shareTooLongMessage);
      } else {
        setExportError(t.retry);
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportAudio = async () => {
    if (!canExportAudio || slides.length === 0 || isTooLong) return;
    previewAudioRef.current?.pause();
    setIsPreviewPlaying(false);
    setIsExporting(true);
    setExportProgress(0);
    setExportError(null);
    setExportSuccess(false);
    setSavedMedia(null);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const translationAudioUrls =
        useTranslationAudioInShare && shareAllowedVoice
          ? slides.map((s) =>
              apiUrl(
                `/api/audio-proxy?url=${encodeURIComponent(
                  buildTranslationAyahAudioUrl(shareAllowedVoice, seerah.id, s.number)
                )}`
              )
            )
          : undefined;

      const result = await exportSyncedAudioClip({
        proxyAudioUrl,
        translationAudioUrls,
        translationAudioCredit:
          useTranslationAudioInShare && shareAllowedVoice
            ? shareAllowedVoice.creditText
            : null,
        slides,
        contentLayout,
        isUrduTranslation: exportLang === "ur",
        paletteId,
        bgStyle,
        surahNumber: seerah.id,
        surahTitle: seerah.title.en,
        rangeLabel,
        translatorCredit: resolvedTranslatorCredit,
        reciterName: audioData?.reciterName ?? null,
        hasLiveQfData: provider === "quran-foundation" && hasLiveData,
        onProgress: setExportProgress,
        signal: controller.signal,
      });

      const fileName = `living-quran-${seerah.id}-${firstAyahNum}.${result.extension}`;
      const mimeType = result.mimeType || (result.extension === "mp4" ? "video/mp4" : "video/webm");
      const native = getNativePlugin();
      if (native) {
        const base64 = await blobToBase64(result.blob);
        const saved = await native.saveToGallery({
          base64,
          mimeType,
          fileName,
          album: "Living Quran",
        });
        setSavedMedia({
          contentUri: saved.contentUri,
          mimeType,
          displayName: saved.displayName,
        });
      } else {
        const url = URL.createObjectURL(result.blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
      setExportSuccess(true);
    } catch (err) {
      if (err instanceof Error && err.name !== "AbortError") {
        setExportError(err.message === "TOO_LONG" ? t.shareTooLongMessage : err.message);
      }
    } finally {
      setIsExporting(false);
    }
  };

  // Scale preview font sizes proportionally from the 1080px canvas layout (~0.30x)
  const previewScale = 0.31;
  const arabicPreviewSize = Math.max(12, Math.round(fitResult.arabicFontSize * previewScale));
  const trPreviewSize = Math.max(10.5, Math.round(fitResult.trFontSize * previewScale));

  const cardBackgroundStyle: React.CSSProperties =
    bgStyle === "gradient"
      ? { background: `linear-gradient(145deg, ${palette.gradStart} 0%, ${palette.gradEnd} 100%)` }
      : bgStyle === "geometric"
      ? {
          backgroundColor: palette.bgSolid,
          backgroundImage: buildGeometricPatternDataUri(palette.patternStroke),
        }
      : { backgroundColor: palette.bgSolid };

  const hasLiveQfAttribution = provider === "quran-foundation" && hasLiveData;

  return (
    <SheetShell
      isOpen={isOpen}
      onClose={onClose}
      title={t.shareAyahCard}
      dir={isUrdu ? "rtl" : "ltr"}
      doneLabel={t.close}
      fullHeight
    >
      <div dir="ltr" className="space-y-4">
        {/* Hidden audio element for clip preview */}
        {proxyAudioUrl && (
          <audio
            ref={previewAudioRef}
            src={proxyAudioUrl}
            preload="metadata"
            onTimeUpdate={handleTimeUpdatePreview}
            onEnded={() => setIsPreviewPlaying(false)}
          />
        )}

        {/* Format Toggle: Image | Audio clip */}
        <SegmentedControl<ShareMode>
          ariaLabel={t.shareLabel}
          value={mode}
          onChange={(v) => {
            previewAudioRef.current?.pause();
            setIsPreviewPlaying(false);
            setExportSuccess(false);
            setExportError(null);
            setMode(v);
          }}
          options={[
            { value: "text", label: t.textCardMode, isUrdu },
            { value: "audio", label: t.audioClipMode, isUrdu },
          ]}
        />

        {/* Card Preview (matches 1080×1350 4:5 canvas design) */}
        <div
          style={{ ...cardBackgroundStyle, color: palette.textPrimary }}
          className="w-full rounded-2xl p-5 flex flex-col justify-between gap-4 overflow-hidden min-h-[260px]"
        >
          {/* Card Header — full surah title, never truncated, NO ~Ns duration text */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                style={{ backgroundColor: palette.tileBg, color: palette.tileText }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold tabular-nums"
              >
                {String(seerah.id).padStart(2, "0")}
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold leading-snug">{seerah.title.en}</p>
                <p
                  style={{ color: palette.textSecondary }}
                  className="text-[11px] tabular-nums leading-tight"
                >
                  {rangeLabel}
                  {mode === "audio" && audioData?.reciterName
                    ? ` · ${audioData.reciterName}`
                    : ""}
                </p>
              </div>
            </div>
            {mode === "audio" && (
              <div aria-hidden="true" className="flex items-end gap-[2.5px] h-4 shrink-0">
                <span
                  style={{ backgroundColor: palette.textPrimary }}
                  className="w-[2.5px] h-2 rounded-full opacity-90"
                />
                <span
                  style={{ backgroundColor: palette.textPrimary }}
                  className="w-[2.5px] h-3.5 rounded-full opacity-90"
                />
                <span
                  style={{ backgroundColor: palette.textPrimary }}
                  className="w-[2.5px] h-2.5 rounded-full opacity-90"
                />
              </div>
            )}
          </div>

          {/* Center Content OR Clear Too-Long Readability Notice */}
          {isTooLong ? (
            <div
              dir={isUrdu ? "rtl" : "ltr"}
              style={{
                borderColor: palette.tileBg,
                backgroundColor: palette.tileBg,
              }}
              className="my-4 rounded-xl border p-4 text-center space-y-2"
            >
              <AlertCircle
                style={{ color: palette.accent }}
                className="mx-auto w-5 h-5"
              />
              <p
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[13px] leading-[2.1]"
                    : "text-[12.5px] leading-relaxed"
                }
              >
                {t.shareTooLongMessage}
              </p>
            </div>
          ) : (
            <div className="py-2 space-y-3 text-center">
              {slides.map((slide) => {
                const isDimmed =
                  mode === "audio" && isPreviewPlaying && previewAyahNum !== slide.number;
                return (
                  <div
                    key={slide.verseKey}
                    style={{ opacity: isDimmed ? 0.4 : 1 }}
                    className="space-y-2 transition-opacity"
                  >
                    {contentLayout !== "translation-only" && (
                      <p
                        dir="rtl"
                        lang="ar"
                        style={{ fontSize: `${arabicPreviewSize}px`, lineHeight: 2.0 }}
                        className="font-arabic text-center overflow-visible"
                      >
                        {slide.arabicText}
                      </p>
                    )}
                    {contentLayout !== "arabic-only" && slide.translationText && (
                      <p
                        dir={exportLang === "ur" ? "rtl" : "ltr"}
                        style={{
                          color:
                            contentLayout === "translation-only"
                              ? palette.textPrimary
                              : palette.textSecondary,
                          fontSize: `${trPreviewSize}px`,
                          lineHeight: exportLang === "ur" ? 2.2 : 1.5,
                        }}
                        className={
                          exportLang === "ur"
                            ? "font-urdu text-center"
                            : "text-center [text-wrap:balance]"
                        }
                      >
                        {slide.translationText}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Card Footer — single-line Living Quran + via Quran Foundation + translator credit */}
          <div className="pt-1 space-y-2">
            {mode === "audio" && (
              <div
                style={{ backgroundColor: palette.progressTrack }}
                className="h-[3px] w-full rounded-full overflow-hidden"
              >
                <div
                  style={{ backgroundColor: palette.progressFill, width: "28%" }}
                  className="h-full rounded-full"
                />
              </div>
            )}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 leading-tight">
                <p
                  style={{ color: palette.textPrimary }}
                  className="text-[11px] font-semibold opacity-90 whitespace-nowrap"
                >
                  Living Quran
                </p>
                {hasLiveQfAttribution && (
                  <p
                    style={{ color: palette.textQuietest }}
                    className="text-[9.5px] whitespace-nowrap mt-0.5"
                  >
                    via Quran Foundation
                  </p>
                )}
              </div>
              {contentLayout !== "arabic-only" && resolvedTranslatorCredit && (
                <div className="min-w-0 text-right leading-tight">
                  <p
                    style={{ color: palette.textSecondary }}
                    className="text-[10px] font-medium whitespace-nowrap"
                  >
                    {resolvedTranslatorCredit}
                  </p>
                  {useTranslationAudioInShare && shareAllowedVoice && (
                    <p
                      style={{ color: palette.textQuietest }}
                      className="text-[9px] leading-snug mt-0.5"
                    >
                      {shareAllowedVoice.creditText}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Audio Preview Pill (external — never inside exported frame) */}
        {mode === "audio" && proxyAudioUrl && !isTooLong && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={togglePreview}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3.5 text-[12.5px] font-medium text-[var(--text)]"
            >
              {isPreviewPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current text-[var(--accent)]" />
                  <span>{t.pause}</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current text-[var(--accent)]" />
                  <span className="tabular-nums">
                    {t.listen} · ~{clipDurationSec}s
                  </span>
                </>
              )}
            </button>
          </div>
        )}

        {/* 3 Layouts: Arabic | Both | Translation */}
        <SegmentedControl<ShareContentLayout>
          ariaLabel="Layout"
          value={contentLayout}
          onChange={(v) => {
            setExportSuccess(false);
            setExportError(null);
            setContentLayout(v);
          }}
          options={[
            { value: "arabic-only", label: "Arabic" },
            { value: "both", label: "Both" },
            { value: "translation-only", label: "Translation" },
          ]}
        />

        {/* Optional Share Video Translation Audio Track (ONLY shown when allowInShare === true) */}
        {canUseTranslationAudioInShare && shareAllowedVoice && (
          <SegmentedControl<"arabic" | "arabic-translation">
            ariaLabel={t.audioModeLabel}
            value={shareAudioTrack}
            onChange={(v) => {
              setExportSuccess(false);
              setExportError(null);
              setShareAudioTrack(v);
            }}
            options={[
              { value: "arabic", label: t.audioModeArabic, isUrdu },
              {
                value: "arabic-translation",
                label: t.shareIncludeTranslationAudio,
                isUrdu,
              },
            ]}
          />
        )}

        {/* Ayah Range Stepper (1–3) */}
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] font-medium text-[var(--muted)]">{t.ayahs}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={ayahCount <= 1}
              onClick={() => {
                setExportSuccess(false);
                setExportError(null);
                setAyahCount((c) => Math.max(1, c - 1));
              }}
              aria-label="Fewer ayahs"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text)] disabled:opacity-40"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-14 text-center text-[13px] font-medium tabular-nums text-[var(--text)]">
              {rangeLabel}
            </span>
            <button
              type="button"
              disabled={ayahCount >= 3 || firstAyahNum + ayahCount > verses.length}
              onClick={() => {
                setExportSuccess(false);
                setExportError(null);
                setAyahCount((c) => Math.min(3, c + 1));
              }}
              aria-label="More ayahs"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text)] disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 3 Colours: Emerald | Indigo | Parchment */}
        <div className="flex items-center justify-between gap-2">
          {SHARE_PALETTES.map((p) => {
            const active = p.id === paletteId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setExportSuccess(false);
                  setPaletteId(p.id);
                }}
                className={`flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-2 text-[13px] font-medium transition-colors ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]"
                    : "border-[var(--hairline)] bg-[var(--surface)] text-[var(--muted)]"
                }`}
              >
                <span
                  style={{ backgroundColor: p.swatch }}
                  className="h-4 w-4 rounded-full border border-[var(--hairline)] shrink-0"
                />
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>

        {/* 3 Backgrounds: Solid | Gradient | Geometric */}
        <SegmentedControl<ShareBgStyle>
          ariaLabel="Background"
          value={bgStyle}
          onChange={(v) => {
            setExportSuccess(false);
            setBgStyle(v);
          }}
          options={[
            { value: "solid", label: "Solid" },
            { value: "gradient", label: "Gradient" },
            { value: "geometric", label: "Geometric" },
          ]}
        />

        {exportError && (
          <p
            dir={isUrdu ? "rtl" : "ltr"}
            className={
              isUrdu
                ? "urdu-nastaliq text-[13px] text-[var(--accent)]"
                : "text-[12.5px] text-[var(--accent)]"
            }
          >
            {exportError}
          </p>
        )}

        {/* Primary Export Button + Native Gallery Share Button */}
        <div className="space-y-2">
          {savedMedia && (
            <p className="text-center text-[12px] text-[var(--accent)]">
              Saved to Gallery · Living Quran
            </p>
          )}
          <div dir="ltr" className="flex items-center gap-2">
            <PrimaryButton
              disabled={isExporting || isTooLong || (mode === "audio" && !canExportAudio)}
              onClick={() => {
                if (mode === "text") void handleExportImage();
                else void handleExportAudio();
              }}
              className="flex-1"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="tabular-nums">
                    {mode === "audio" ? `${exportProgress}%` : "..."}
                  </span>
                </>
              ) : exportSuccess ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>{savedMedia ? "Saved" : t.done}</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>
                    {mode === "text"
                      ? t.saveShareCard
                      : `${t.exportAudioClip} (~${clipDurationSec}s)`}
                  </span>
                </>
              )}
            </PrimaryButton>

            {savedMedia && (
              <button
                type="button"
                onClick={() => {
                  const native = getNativePlugin();
                  if (native) {
                    void native.shareMedia({
                      contentUri: savedMedia.contentUri,
                      mimeType: savedMedia.mimeType,
                      title: `${seerah.title.en} (${rangeLabel})`,
                    });
                  }
                }}
                className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 text-[14px] font-semibold text-[var(--text)]"
              >
                <Share2 className="w-4 h-4 text-[var(--accent)]" />
                <span>Share</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </SheetShell>
  );
}
