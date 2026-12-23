"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { toBlob } from "html-to-image";
import {
  AlertCircle,
  Check,
  Image as ImageIcon,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  Share2,
  Video,
  X,
} from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import {
  buildGeometricPatternDataUri,
  buildGrainDataUri,
  getDefaultPaletteForEra,
  getSharePalette,
  SHARE_PALETTES,
  type ShareBgStyle,
  type SharePaletteId,
} from "@/lib/share-card-themes";
import {
  exportSyncedAudioClip,
  type ClipAyahSlide,
  type ShareContentLayout,
} from "@/lib/export-audio-clip";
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
}

const BG_STYLES: { id: ShareBgStyle; label: string }[] = [
  { id: "solid", label: "Solid" },
  { id: "gradient", label: "Gradient" },
  { id: "geometric", label: "Geometric" },
  { id: "grain", label: "Grain" },
  { id: "photo", label: "Photo" },
];

const FADE_MASK_STYLE = {
  maskImage: "linear-gradient(to right, black 88%, transparent 100%)",
  WebkitMaskImage: "linear-gradient(to right, black 88%, transparent 100%)",
};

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
}: ShareCardSheetProps) {
  const { settings } = useSettings();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const paletteRowRef = useRef<HTMLDivElement | null>(null);
  const bgRowRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const photoUrlRef = useRef<string | null>(null);
  const paletteBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const bgBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [shareMode, setShareMode] = useState<ShareMode>("text");
  const [contentLayout, setContentLayout] = useState<ShareContentLayout>("both");
  const [ayahCountInClip, setAyahCountInClip] = useState<number>(1);
  const [paletteId, setPaletteId] = useState<SharePaletteId>(() =>
    getDefaultPaletteForEra(seerah.eraTheme)
  );
  const [bgStyle, setBgStyle] = useState<ShareBgStyle>("solid");
  const [photoObjectUrl, setPhotoObjectUrl] = useState<string | null>(null);
  const [exportLangOverride, setExportLangOverride] = useState<"en" | "ur" | null>(null);

  // External audio preview state
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewProgress, setPreviewProgress] = useState(0);
  const [previewActiveAyah, setPreviewActiveAyah] = useState(activeAyah);

  // Export state
  const [isExporting, setIsExporting] = useState(false);
  const [exportPercent, setExportPercent] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const reduced = settings.reducedMotion;

  // Reset transient state on open / Surah change
  useEffect(() => {
    if (isOpen) {
      setAyahCountInClip(1);
      setPreviewActiveAyah(activeAyah);
      setPreviewProgress(0);
      setStatusMessage(null);
      setErrorMessage(null);
      setPaletteId(getDefaultPaletteForEra(seerah.eraTheme));
    } else {
      previewAudioRef.current?.pause();
      setIsPreviewPlaying(false);
      abortRef.current?.abort();
      abortRef.current = null;
    }
  }, [isOpen, activeAyah, seerah.eraTheme]);

  // Revoke object URL and clean up audio/recorders on unmount
  useEffect(() => {
    return () => {
      previewAudioRef.current?.pause();
      abortRef.current?.abort();
      if (photoUrlRef.current) {
        URL.revokeObjectURL(photoUrlRef.current);
        photoUrlRef.current = null;
      }
    };
  }, []);

  const handlePhotoSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (photoUrlRef.current) {
      URL.revokeObjectURL(photoUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    photoUrlRef.current = nextUrl;
    setPhotoObjectUrl(nextUrl);
    setBgStyle("photo");
    e.target.value = "";
  };

  const handleClearPhoto = () => {
    if (photoUrlRef.current) {
      URL.revokeObjectURL(photoUrlRef.current);
      photoUrlRef.current = null;
    }
    setPhotoObjectUrl(null);
    if (bgStyle === "photo") {
      setBgStyle("solid");
    }
  };

  // Selected 1–3 consecutive ayahs
  const selectedVerses = useMemo(() => {
    const startIdx = Math.max(
      0,
      verses.findIndex((v) => v.number === activeAyah)
    );
    return verses.slice(startIdx, startIdx + ayahCountInClip);
  }, [verses, activeAyah, ayahCountInClip]);

  const maxSelectableCount = useMemo(() => {
    const startIdx = Math.max(
      0,
      verses.findIndex((v) => v.number === activeAyah)
    );
    return Math.min(3, Math.max(1, verses.length - startIdx));
  }, [verses, activeAyah]);

  const hasAllLocalRoman = selectedVerses.every((v) =>
    Boolean(seerah.romanUrduLocal?.[String(v.number)]?.trim())
  );
  const isRomanUnavailable =
    lang === "roman" && !hasAllLocalRoman && romanSource !== "quran-foundation";

  const effectiveLang: LanguageCode =
    isRomanUnavailable && exportLangOverride ? exportLangOverride : lang;
  const isUrduCard = effectiveLang === "ur";

  const useIndoPak =
    settings.arabicScript === "indopak" ||
    (settings.arabicScript === "auto" && isUrduCard);

  const getArabicForVerse = (v: ApiVerseItem) =>
    (useIndoPak && v.textIndopakNastaleeq ? v.textIndopakNastaleeq : v.textUthmani)
      .replace(/[\uE000-\uF8FF\u06DD]/g, "")
      .replace(/\s+/g, " ")
      .trim();

  const normalizePunctuationSpacing = (raw: string) =>
    // Fix pure missing-space punctuation artifacts from API text (e.g. "Watchful.Neither" -> "Watchful. Neither"), skipping abbreviations like M.A.S.
    raw.replace(/([a-z]{2,})([.!?])([A-Z][a-z])/g, "$1$2 $3");

  const getTranslationForVerse = (v: ApiVerseItem) => {
    if (effectiveLang === "en") return normalizePunctuationSpacing(v.translations.en);
    if (effectiveLang === "ur") return v.translations.ur;
    if (hasAllLocalRoman) return seerah.romanUrduLocal[String(v.number)].trim();
    if (romanSource === "quran-foundation") return v.translations.roman;
    return "";
  };

  const clipSlides: ClipAyahSlide[] = useMemo(() => {
    const tsList = audioData?.timestamps ?? [];
    return selectedVerses.map((v, idx) => {
      const ts = tsList.find((t) => t.ayahNumber === v.number);
      const fallbackStart = idx * 4500;
      return {
        number: v.number,
        verseKey: v.verseKey,
        arabicText: getArabicForVerse(v),
        translationText: getTranslationForVerse(v),
        timestampFromMs: ts ? ts.timestampFrom : fallbackStart,
        timestampToMs: ts ? ts.timestampTo : fallbackStart + 4500,
        segments: ts?.segments,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVerses, audioData?.timestamps, effectiveLang, useIndoPak]);

  const rawClipStartMs = clipSlides[0]?.timestampFromMs ?? 0;
  const rawClipEndMs = clipSlides[clipSlides.length - 1]?.timestampToMs ?? 4500;
  const rawDurationMs = Math.max(1500, rawClipEndMs - rawClipStartMs);
  // Allow longer single-ayah recitation (e.g. Ayat ul Kursi 2:255 ~55s), cap multi-ayah clips at 35s
  const maxClipCapMs = selectedVerses.length === 1 ? 65_000 : 35_000;
  const isClipCapped = rawDurationMs > maxClipCapMs;
  const cappedDurationMs = Math.min(maxClipCapMs, rawDurationMs);
  const clipDurationSec = Math.round(cappedDurationMs / 1000);
  const hasRealAudio = Boolean(audioData?.audioUrl && (audioData?.timestamps?.length ?? 0) > 0);
  const proxyAudioUrl = audioData?.audioUrl
    ? `/api/audio-proxy?url=${encodeURIComponent(audioData.audioUrl)}`
    : "";

  // External audio preview toggle (never rendered inside the card!)
  const togglePreviewPlay = () => {
    if (!hasRealAudio || !proxyAudioUrl) return;

    if (isPreviewPlaying) {
      previewAudioRef.current?.pause();
      setIsPreviewPlaying(false);
      return;
    }

    let audio = previewAudioRef.current;
    if (!audio || audio.dataset.src !== proxyAudioUrl) {
      audio?.pause();
      audio = new Audio(proxyAudioUrl);
      audio.crossOrigin = "anonymous";
      audio.dataset.src = proxyAudioUrl;
      previewAudioRef.current = audio;
    }

    audio.currentTime = rawClipStartMs / 1000;
    const stopAtMs = rawClipStartMs + cappedDurationMs;

    audio.ontimeupdate = () => {
      if (!audio) return;
      const nowMs = audio.currentTime * 1000;
      const ratio = Math.max(0, Math.min(1, (nowMs - rawClipStartMs) / cappedDurationMs));
      setPreviewProgress(ratio);

      const matched = clipSlides.find(
        (s) => nowMs >= s.timestampFromMs && nowMs < s.timestampToMs
      );
      if (matched) setPreviewActiveAyah(matched.number);

      if (nowMs >= stopAtMs || audio.ended) {
        audio.pause();
        setIsPreviewPlaying(false);
        setPreviewProgress(0);
        setPreviewActiveAyah(selectedVerses[0]?.number ?? activeAyah);
      }
    };

    void audio
      .play()
      .then(() => setIsPreviewPlaying(true))
      .catch(() => setErrorMessage("Could not play audio preview."));
  };

  // Stop and reset preview cleanly whenever mode, content layout, or ayah range changes
  useEffect(() => {
    previewAudioRef.current?.pause();
    setIsPreviewPlaying(false);
    setPreviewProgress(0);
    setPreviewActiveAyah(selectedVerses[0]?.number ?? activeAyah);
  }, [shareMode, contentLayout, ayahCountInClip, activeAyah, selectedVerses]);

  // Reset sheet vertical scroll to top when opening or switching Text Card / Audio Clip
  useEffect(() => {
    if (isOpen && scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [isOpen, shareMode]);

  // Center active Color Vibe pill HORIZONTALLY ONLY (never shifts vertical sheet scroll!)
  useEffect(() => {
    if (!isOpen) return;
    const row = paletteRowRef.current;
    const btn = paletteBtnRefs.current[paletteId];
    if (!row || !btn) return;
    const targetLeft = btn.offsetLeft - (row.clientWidth - btn.offsetWidth) / 2;
    row.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: reduced ? "auto" : "smooth",
    });
  }, [isOpen, paletteId, reduced]);

  // Center active Background pill HORIZONTALLY ONLY (never shifts vertical sheet scroll!)
  useEffect(() => {
    if (!isOpen) return;
    const row = bgRowRef.current;
    const btn = bgBtnRefs.current[bgStyle];
    if (!row || !btn) return;
    const targetLeft = btn.offsetLeft - (row.clientWidth - btn.offsetWidth) / 2;
    row.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: reduced ? "auto" : "smooth",
    });
  }, [isOpen, bgStyle, reduced]);

  if (selectedVerses.length === 0) return null;

  const palette = getSharePalette(paletteId);
  const usingPhoto = bgStyle === "photo" && Boolean(photoObjectUrl);

  const primaryInk = usingPhoto ? "#F8F5EE" : palette.textPrimary;
  const secondaryInk = usingPhoto ? "rgba(248, 245, 238, 0.76)" : palette.textSecondary;
  const quietestInk = usingPhoto ? "rgba(248, 245, 238, 0.44)" : palette.textQuietest;
  const tileBg = usingPhoto ? "rgba(255, 255, 255, 0.16)" : palette.tileBg;
  const tileInk = usingPhoto ? "#F8F5EE" : palette.tileText;
  const progTrack = usingPhoto ? "rgba(255, 255, 255, 0.22)" : palette.progressTrack;
  const progFill = usingPhoto ? "#F8F5EE" : palette.progressFill;

  const rangeLabel =
    selectedVerses.length === 1
      ? selectedVerses[0].verseKey
      : `${selectedVerses[0].verseKey}–${selectedVerses[selectedVerses.length - 1].number}`;

  const shortReciterName = (audioData?.reciterName ?? credits?.reciter ?? "")
    .split(" ")
    .slice(-1)[0];

  const headerSubtitle =
    shareMode === "audio" && shortReciterName
      ? `${rangeLabel} · ${shortReciterName}`
      : rangeLabel;

  const translatorCredit =
    effectiveLang === "ur"
      ? credits?.translations.ur
      : effectiveLang === "en"
      ? credits?.translations.en
      : credits?.translations.roman;

  const showArabic = contentLayout !== "translation-only";
  const showTranslation = contentLayout !== "arabic-only";

  const cardSurfaceStyle: React.CSSProperties = (() => {
    if (bgStyle === "gradient") {
      return {
        background: `linear-gradient(135deg, ${palette.gradStart} 0%, ${palette.gradEnd} 100%)`,
      };
    }
    if (bgStyle === "geometric") {
      return {
        backgroundColor: palette.bgSolid,
        backgroundImage: buildGeometricPatternDataUri(palette.patternStroke),
        backgroundSize: "64px 64px",
      };
    }
    if (bgStyle === "grain") {
      return {
        backgroundColor: palette.bgSolid,
        backgroundImage: buildGrainDataUri(palette.isLight),
        backgroundSize: "140px 140px",
      };
    }
    return {
      backgroundColor: palette.bgSolid,
    };
  })();

  const deliverFile = async (
    blob: Blob,
    filename: string,
    title: string,
    fallbackNote?: string
  ) => {
    const file = new File([blob], filename, { type: blob.type });
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({ files: [file], title });
      setStatusMessage(fallbackNote ? `Shared (${fallbackNote})` : "Shared successfully.");
      return;
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatusMessage(fallbackNote ? `Saved ${filename} (${fallbackNote})` : `Saved ${filename}`);
  };

  const handlePrimaryExport = async () => {
    if (isExporting) return;
    setStatusMessage(null);
    setErrorMessage(null);

    if (shareMode === "text") {
      if (!cardRef.current) return;
      setIsExporting(true);
      try {
        if (typeof document !== "undefined" && document.fonts?.ready) {
          await document.fonts.ready;
        }
        const blob = await toBlob(cardRef.current, { pixelRatio: 3, cacheBust: true });
        if (!blob) throw new Error("Failed to render card PNG.");
        await deliverFile(
          blob,
          `living-quran-${seerah.slug}-${rangeLabel.replace(":", "-")}.png`,
          `${seerah.title.en} · ${rangeLabel}`
        );
      } catch (err) {
        if (!(err instanceof Error && err.name === "AbortError")) {
          setErrorMessage("Could not export PNG card. Try again.");
        }
      } finally {
        setIsExporting(false);
      }
      return;
    }

    if (!hasRealAudio || !proxyAudioUrl) {
      setErrorMessage("Live Quran audio timestamps are required to export an audio clip.");
      return;
    }

    previewAudioRef.current?.pause();
    setIsPreviewPlaying(false);
    setIsExporting(true);
    setExportPercent(0);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await exportSyncedAudioClip({
        proxyAudioUrl,
        slides: clipSlides,
        contentLayout,
        isUrduTranslation: isUrduCard,
        paletteId,
        bgStyle,
        photoObjectUrl,
        surahNumber: seerah.id,
        surahTitle: seerah.title.en,
        rangeLabel,
        translatorCredit,
        reciterName: audioData?.reciterName ?? credits?.reciter,
        hasLiveQfData: provider === "quran-foundation" && hasLiveData,
        onProgress: setExportPercent,
        signal: controller.signal,
      });

      const webmNote =
        result.extension === "webm"
          ? "WebM — browser doesn't record native MP4"
          : undefined;

      await deliverFile(
        result.blob,
        `living-quran-${seerah.slug}-${rangeLabel.replace(":", "-")}.${result.extension}`,
        `${seerah.title.en} · ${rangeLabel} Audio Clip`,
        webmNote
      );
    } catch (err) {
      if (!(err instanceof Error && err.name === "AbortError")) {
        setErrorMessage(err instanceof Error ? err.message : "Audio clip export failed.");
      }
    } finally {
      abortRef.current = null;
      setIsExporting(false);
      setExportPercent(0);
    }
  };

  const handleDragEnd = (_e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 500) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="absolute inset-0 z-50 flex flex-col justify-end">
          {/* Hidden Client-Side Local Photo Picker */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoSelected}
            className="hidden"
          />

          {/* Uniform Backdrop Blur */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.22 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/55 backdrop-blur-md"
          />

          {/* Spotify-Inspired Share Sheet */}
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label="Share Ayah"
            drag={reduced ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.5 }}
            onDragEnd={handleDragEnd}
            initial={reduced ? { opacity: 0 } : { y: "100%" }}
            animate={reduced ? { opacity: 1 } : { y: 0 }}
            exit={reduced ? { opacity: 0 } : { y: "100%" }}
            transition={
              reduced
                ? { duration: 0.12 }
                : { type: "spring", damping: 32, stiffness: 320 }
            }
            dir="ltr"
            className="relative z-10 flex max-h-[93%] flex-col rounded-t-[30px] border-t border-white/[0.12] bg-[#13151B]/96 backdrop-blur-2xl shadow-[0_-18px_60px_rgba(0,0,0,0.75)] overflow-hidden"
          >
            {/* Top Drag Handle + 2-Option Segmented Toggle (Zero Jump!) */}
            <div className="shrink-0 px-5 pt-3 pb-2.5 border-b border-white/10 select-none">
              <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/25" />
              <div className="mx-auto grid grid-cols-2 rounded-full border border-white/[0.1] bg-white/[0.04] p-1 max-w-[260px]">
                {(
                  [
                    { id: "text", label: "Text Card" },
                    { id: "audio", label: "Audio Clip" },
                  ] as { id: ShareMode; label: string }[]
                ).map((mode) => {
                  const active = shareMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setShareMode(mode.id);
                        setStatusMessage(null);
                        setErrorMessage(null);
                      }}
                      className={`min-h-[34px] rounded-full text-[12.5px] font-semibold transition-all ${
                        active
                          ? "bg-gradient-to-b from-[#F0D18E] to-[#DFB668] text-[#17120A] shadow-[0_2px_12px_rgba(223,182,104,0.3)]"
                          : "text-white/60 hover:text-white"
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Body (pinned to top on open/tab switch — zero top card clipping!) */}
            <div
              ref={scrollBodyRef}
              className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 pt-3 pb-4 space-y-3"
            >
              {/* Top-Aligned Preview Wrapper (justify-start prevents upward overflow) */}
              <div className="mx-auto w-full max-w-[350px] flex flex-col items-center justify-start gap-2">
                {/* BOLD SPOTIFY-STYLE CARD (Zero glass outline, zero <hr>, zero play button inside!) */}
                <div
                  ref={cardRef}
                  onClick={shareMode === "audio" ? togglePreviewPlay : undefined}
                  style={cardSurfaceStyle}
                  className={`relative w-full overflow-hidden rounded-[24px] px-5 py-4 flex flex-col justify-between min-h-[208px] shadow-[0_14px_40px_rgba(0,0,0,0.45)] ${
                    shareMode === "audio" ? "cursor-pointer" : ""
                  }`}
                >
                  {/* Local Photo Background + Automatic Tonal Dark Scrim */}
                  {usingPhoto && photoObjectUrl && (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photoObjectUrl}
                        alt=""
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                      />
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{ backgroundColor: palette.scrimRgba }}
                      />
                    </>
                  )}

                  {/* Top Spotify Album-Art Lockup */}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        style={{ backgroundColor: tileBg, color: tileInk }}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[13px] font-bold tabular-nums"
                      >
                        {String(seerah.id).padStart(2, "0")}
                      </span>
                      <div className="min-w-0">
                        <p
                          style={{ color: primaryInk }}
                          className="text-[13.5px] font-bold tracking-normal [word-spacing:0.06em] truncate"
                        >
                          {seerah.title.en}
                        </p>
                        <p
                          style={{ color: secondaryInk }}
                          className="text-[11px] font-medium truncate tabular-nums"
                        >
                          {headerSubtitle}
                        </p>
                      </div>
                    </div>

                    {/* Top-right (Audio Clip ONLY): whisper-quiet 3-bar equalizer + lowercase ~Ns */}
                    {shareMode === "audio" && (
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-end gap-[2.5px] h-3.5" aria-hidden="true">
                          {[0.55, 1, 0.7].map((h, i) => (
                            <motion.span
                              key={i}
                              animate={
                                isPreviewPlaying
                                  ? { scaleY: [h * 0.5, 1, h * 0.4, h] }
                                  : { scaleY: h * 0.55 }
                              }
                              transition={
                                isPreviewPlaying
                                  ? { duration: 0.6 + i * 0.14, repeat: Infinity }
                                  : { duration: 0.2 }
                              }
                              style={{ backgroundColor: primaryInk }}
                              className="w-[2.5px] h-3.5 origin-bottom rounded-full"
                            />
                          ))}
                        </div>
                        <span
                          style={{ color: secondaryInk }}
                          className="text-[11px] font-medium normal-case tracking-normal tabular-nums"
                        >
                          ~{clipDurationSec}s
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Center Stage: Length-Aware Scaling (Short 2:1 bold, Long 2:255 compact & unclipped) */}
                  {(() => {
                    const totalArLen = selectedVerses.reduce(
                      (acc, v) => acc + getArabicForVerse(v).length,
                      0
                    );
                    const totalTrLen = selectedVerses.reduce(
                      (acc, v) => acc + getTranslationForVerse(v).length,
                      0
                    );
                    const isVeryShortSingle =
                      selectedVerses.length === 1 && totalArLen <= 25;
                    const isVeryLong =
                      totalArLen >= 180 || totalTrLen >= 320;
                    const isMediumLong =
                      !isVeryLong && (totalArLen >= 110 || totalTrLen >= 200);

                    return (
                      <div
                        className={`relative z-10 text-center overflow-visible ${
                          isVeryLong
                            ? "my-2 space-y-1.5"
                            : selectedVerses.length === 3
                            ? "my-2.5 space-y-2"
                            : "my-3.5 space-y-3"
                        }`}
                      >
                        {selectedVerses.map((v) => {
                          const ar = getArabicForVerse(v);
                          const tr = getTranslationForVerse(v);
                          const isMultiAudio = shareMode === "audio" && selectedVerses.length > 1;
                          const isDimmed = isMultiAudio && v.number !== previewActiveAyah;

                          const arabicSizeClass = isVeryShortSingle
                            ? contentLayout === "arabic-only"
                              ? "text-[38px] leading-[1.8]"
                              : "text-[34px] leading-[1.8]"
                            : isVeryLong
                            ? contentLayout === "arabic-only"
                              ? "text-[15.5px] leading-[1.88]"
                              : "text-[13.5px] leading-[1.78]"
                            : isMediumLong
                            ? contentLayout === "arabic-only"
                              ? "text-[19px] leading-[1.95]"
                              : "text-[16px] leading-[1.88]"
                            : contentLayout === "arabic-only"
                            ? selectedVerses.length === 1
                              ? "text-[25px] leading-[2.05]"
                              : selectedVerses.length === 2
                              ? "text-[21px] leading-[2.0]"
                              : "text-[18px] leading-[1.95]"
                            : selectedVerses.length === 1
                            ? "text-[22px] leading-[2.05]"
                            : selectedVerses.length === 2
                            ? "text-[18px] leading-[1.95]"
                            : "text-[16px] leading-[1.9]";

                          const trSizeClass = isUrduCard
                            ? isVeryLong
                              ? "font-urdu text-[11px] leading-[2.0] py-0.5"
                              : isMediumLong || selectedVerses.length === 3
                              ? "urdu-nastaliq text-[12.5px] py-0.5 [text-wrap:balance]"
                              : "urdu-nastaliq text-[14.5px] py-0.5 [text-wrap:balance]"
                            : isVeryLong
                            ? contentLayout === "translation-only"
                              ? "font-sans text-[11.5px] leading-[1.46] font-medium"
                              : "font-sans text-[10.5px] leading-[1.38] font-medium"
                            : isMediumLong
                            ? contentLayout === "translation-only"
                              ? "font-sans text-[13px] leading-[1.5] font-semibold [text-wrap:balance]"
                              : "font-sans text-[11.5px] leading-[1.45] font-medium [text-wrap:balance]"
                            : contentLayout === "translation-only"
                            ? selectedVerses.length === 1
                              ? "font-sans text-[15px] leading-[1.6] font-semibold [text-wrap:balance]"
                              : selectedVerses.length === 2
                              ? "font-sans text-[13.5px] leading-[1.52] font-semibold [text-wrap:balance]"
                              : "font-sans text-[12px] leading-[1.45] font-medium [text-wrap:balance]"
                            : selectedVerses.length === 3
                            ? "font-sans text-[11.5px] leading-[1.45] font-medium [text-wrap:balance]"
                            : "font-sans text-[12.5px] leading-[1.52] font-medium [text-wrap:balance]";

                          return (
                            <div
                              key={v.number}
                              className={`flex flex-col items-center transition-opacity duration-300 overflow-visible ${
                                isVeryLong || selectedVerses.length === 3 ? "gap-1" : "gap-1.5"
                              } ${isDimmed ? "opacity-40" : "opacity-100"}`}
                            >
                              {showArabic && (
                                <p
                                  dir="rtl"
                                  lang="ar"
                                  style={{ color: primaryInk }}
                                  className={`font-arabic break-words overflow-visible ${arabicSizeClass}`}
                                >
                                  {ar}
                                </p>
                              )}

                              {showTranslation && tr && (
                                <p
                                  dir={isUrduCard ? "rtl" : "ltr"}
                                  lang={isUrduCard ? "ur" : "en"}
                                  style={{
                                    color:
                                      contentLayout === "translation-only"
                                        ? primaryInk
                                        : secondaryInk,
                                  }}
                                  className={`break-words overflow-visible ${trSizeClass}`}
                                >
                                  {tr}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* Subtle Bottom Chrome inside Card (NO <hr> divider!) */}
                  <div className="relative z-10 space-y-2.5">
                    {shareMode === "audio" && (
                      <div
                        style={{ backgroundColor: progTrack }}
                        className="h-[2.5px] w-full overflow-hidden rounded-full"
                      >
                        <div
                          style={{
                            backgroundColor: progFill,
                            width: `${Math.max(4, previewProgress * 100)}%`,
                          }}
                          className="h-full rounded-full transition-[width] duration-100"
                        />
                      </div>
                    )}

                    <div className="flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <p
                          style={{ color: primaryInk, opacity: 0.86 }}
                          className="text-[11px] font-semibold tracking-normal [word-spacing:0.06em]"
                        >
                          Living Quran
                        </p>
                        {provider === "quran-foundation" && hasLiveData && (
                          <p
                            style={{ color: quietestInk }}
                            className="text-[9.5px] leading-tight tracking-normal [word-spacing:0.06em]"
                          >
                            via Quran Foundation
                          </p>
                        )}
                      </div>

                      {showTranslation && translatorCredit && (
                        <p
                          style={{ color: secondaryInk }}
                          className="text-[10.5px] font-medium text-right truncate max-w-[180px]"
                        >
                          {translatorCredit}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* External Audio Preview Pill (OUTSIDE the card — only takes space in Audio Clip mode) */}
                {shareMode === "audio" && (
                  <div className="flex flex-col items-center justify-center gap-1 pt-0.5">
                    <button
                      type="button"
                      disabled={!hasRealAudio}
                      onClick={togglePreviewPlay}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.05] px-3.5 py-1 text-[11.5px] font-medium text-[#F5EFE2] hover:bg-white/[0.1] disabled:opacity-40 transition-colors normal-case tracking-normal tabular-nums"
                    >
                      {isPreviewPlaying ? (
                        <>
                          <Pause className="w-3 h-3 fill-current text-gold-300" />
                          <span>Pause Preview</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3 fill-current text-gold-300" />
                          <span>Preview Audio · ~{clipDurationSec}s</span>
                        </>
                      )}
                    </button>

                    {contentLayout === "translation-only" && shortReciterName && (
                      <p className="text-[10px] text-white/45 tracking-normal [word-spacing:0.04em]">
                        Audio: {shortReciterName} (Arabic recitation)
                      </p>
                    )}

                    {isClipCapped && (
                      <p className="text-[10px] text-amber-200/75 tabular-nums">
                        Long clip capped at ~{Math.round(maxClipCapMs / 1000)}s for smooth mobile export
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Roman Urdu Honesty Prompt (only when translation is shown and Roman unavailable) */}
              {showTranslation && isRomanUnavailable && !exportLangOverride && (
                <div className="mx-auto max-w-[350px] flex items-start gap-2 rounded-2xl border border-amber-400/25 bg-amber-500/[0.08] px-3.5 py-2.5 text-[11.5px] text-amber-100/90">
                  <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div className="space-y-2">
                    <p>
                      Roman Urdu isn&apos;t available in QF Prelive. Pick English or Urdu (or use
                      Arabic Only):
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setExportLangOverride("en")}
                        className="rounded-full border border-[#E3C27A]/70 bg-[#E3C27A]/15 px-3 py-1 text-[11px] font-medium text-[#F6E1AE]"
                      >
                        Use EN
                      </button>
                      <button
                        type="button"
                        onClick={() => setExportLangOverride("ur")}
                        className="rounded-full border border-[#E3C27A]/70 bg-[#E3C27A]/15 px-3 py-1 font-urdu text-[12px] text-[#F6E1AE]"
                      >
                        اردو
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* CONTROL ROW 1: Content Mode (3 clean pills) */}
              <div className="mx-auto max-w-[350px] flex items-center gap-1.5">
                {(
                  [
                    { id: "arabic-only", label: "Arabic Only" },
                    { id: "both", label: "Arabic + Translation" },
                    { id: "translation-only", label: "Translation Only" },
                  ] as { id: ShareContentLayout; label: string }[]
                ).map((opt) => {
                  const active = contentLayout === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setContentLayout(opt.id)}
                      className={`flex-1 min-h-[34px] rounded-full border px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? "bg-[#E3C27A]/15 border-[#E3C27A]/70 text-[#F6E1AE]"
                          : "bg-white/[0.04] border-white/[0.08] text-white/60 hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* CONTROL ROW 2: Ayah Range (own separate line — zero crowding!) */}
              <div className="mx-auto max-w-[350px] flex items-center justify-between py-0.5">
                <span className="text-[12px] font-medium text-white/55">Ayahs</span>
                <div className="flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] px-1.5 py-0.5">
                  <button
                    type="button"
                    disabled={ayahCountInClip <= 1}
                    onClick={() => setAyahCountInClip((c) => Math.max(1, c - 1))}
                    aria-label="Fewer ayahs"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-white/75 hover:bg-white/10 disabled:opacity-30"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="min-w-[54px] text-center text-[11.5px] font-medium tabular-nums text-[#F6E1AE]">
                    {ayahCountInClip} {ayahCountInClip === 1 ? "ayah" : "ayahs"}
                  </span>
                  <button
                    type="button"
                    disabled={ayahCountInClip >= maxSelectableCount}
                    onClick={() =>
                      setAyahCountInClip((c) => Math.min(maxSelectableCount, c + 1))
                    }
                    aria-label="Include next ayah"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-white/75 hover:bg-white/10 disabled:opacity-30"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* CONTROL ROW 3: Color Vibe (6 curated palettes, single scrollable row with fade mask) */}
              <div className="mx-auto max-w-[350px] space-y-1.5">
                <span className="block text-[11px] font-medium text-white/45">Color Vibe</span>
                <div
                  ref={paletteRowRef}
                  style={FADE_MASK_STYLE}
                  className="relative flex items-center gap-2 overflow-x-auto no-scrollbar pr-6 py-0.5"
                >
                  {SHARE_PALETTES.map((p) => {
                    const active = paletteId === p.id;
                    return (
                      <button
                        key={p.id}
                        ref={(el) => {
                          paletteBtnRefs.current[p.id] = el;
                        }}
                        type="button"
                        onClick={() => setPaletteId(p.id)}
                        className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? "bg-[#E3C27A]/15 border-[#E3C27A]/70 text-[#F6E1AE]"
                            : "bg-white/[0.04] border-white/[0.08] text-white/65 hover:text-white"
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full ring-1 ring-white/35 shrink-0"
                          style={{ backgroundColor: p.swatch }}
                        />
                        <span>{p.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* CONTROL ROW 4: Background Style (5 clean choices with right-edge fade mask) */}
              <div className="mx-auto max-w-[350px] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-white/45">Background</span>
                  {photoObjectUrl && (
                    <div className="flex items-center gap-2.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-gold-200 hover:text-gold-100"
                      >
                        Change
                      </button>
                      <button
                        type="button"
                        onClick={handleClearPhoto}
                        className="inline-flex items-center gap-0.5 text-white/50 hover:text-white"
                      >
                        <X className="w-3 h-3" />
                        Clear
                      </button>
                    </div>
                  )}
                </div>
                <div
                  ref={bgRowRef}
                  style={FADE_MASK_STYLE}
                  className="relative flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-6 py-0.5"
                >
                  {BG_STYLES.map((st) => {
                    const active = bgStyle === st.id;
                    return (
                      <button
                        key={st.id}
                        ref={(el) => {
                          bgBtnRefs.current[st.id] = el;
                        }}
                        type="button"
                        onClick={() => {
                          if (st.id === "photo" && !photoObjectUrl) {
                            fileInputRef.current?.click();
                          } else {
                            setBgStyle(st.id);
                          }
                        }}
                        className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? "bg-[#E3C27A]/15 border-[#E3C27A]/70 text-[#F6E1AE]"
                            : "bg-white/[0.04] border-white/[0.08] text-white/65 hover:text-white"
                        }`}
                      >
                        {st.id === "photo" && <ImageIcon className="w-3 h-3" />}
                        <span>{st.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Status / Error Feedback */}
              {statusMessage && (
                <p className="flex items-center justify-center gap-1.5 text-[11.5px] text-gold-200">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{statusMessage}</span>
                </p>
              )}
              {errorMessage && (
                <p className="text-center text-[11.5px] text-amber-300">{errorMessage}</p>
              )}
            </div>

            {/* Sticky Thumb-First Bottom Action Row */}
            <div className="shrink-0 flex items-center gap-2.5 border-t border-white/10 px-5 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] bg-[#111318]/92 backdrop-blur-xl">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] px-4 rounded-2xl bg-white/[0.07] hover:bg-white/[0.12] text-[13px] font-medium text-white/80 transition-colors shrink-0"
              >
                Close
              </button>

              <button
                type="button"
                disabled={isExporting || (shareMode === "audio" && !hasRealAudio)}
                onClick={handlePrimaryExport}
                className="gold-cta flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl px-4 text-[14px] font-semibold normal-case tracking-normal tabular-nums disabled:opacity-55 active:scale-[0.985] transition-transform"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>
                      {shareMode === "audio"
                        ? `Recording · ${exportPercent}%`
                        : "Rendering PNG…"}
                    </span>
                  </>
                ) : shareMode === "audio" ? (
                  <>
                    <Video className="w-4 h-4" />
                    <span>Export Audio Clip (~{clipDurationSec}s)</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    <span>Save / Share Card</span>
                  </>
                )}
              </button>
            </div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}
