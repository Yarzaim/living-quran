"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PlaybackSpeed, RepeatMode } from "@/context/SettingsContext";
import {
  buildTranslationAyahAudioUrl,
  findActiveVoiceById,
  type AudioPlaybackMode,
  type PublicTranslationAudioSource,
} from "@/lib/translation-audio";
import { getNativePlugin } from "@/lib/native-bridge";
import {
  hasOfflineTranslationSurah,
  resolveOfflineArabicAudioUrl,
  resolveOfflineTranslationAyahAudioUrl,
} from "@/lib/offline-audio-store";
import type { AyahTimestamp } from "@/types/surah";

export type SleepTimerMode = "off" | "15m" | "30m" | "45m" | "end_of_surah";
export type AyahLoopMode = "off" | "ayah" | "range";
export type AyahLoopCount = 3 | 5 | 0; // 0 = infinite
export type ActiveAudioStep = "arabic" | "en" | "ur";

interface UseAudioRecitationOptions {
  surahId: number;
  reciterId?: number;
  surahTitle?: string;
  reciterName?: string;
  audioUrl: string;
  timestamps: AyahTimestamp[];
  totalAyahs: number;
  activeAyah: number;
  audioMode: AudioPlaybackMode;
  enAudioVoiceId: string;
  urAudioVoiceId: string;
  translationAudioSources: PublicTranslationAudioSource[];
  playbackSpeed: PlaybackSpeed;
  autoAdvance: boolean;
  repeatMode: RepeatMode;
  onAyahChange: (ayahNumber: number) => void;
}

export interface AudioRecitationState {
  isPlaying: boolean;
  isSessionActive: boolean;
  isSimulated: boolean;
  activeStep: ActiveAudioStep;
  progress: number;
  ayahElapsedMs: number;
  ayahDurationMs: number;
  // Sleep Timer
  sleepTimerMode: SleepTimerMode;
  sleepRemainingSec: number | null;
  setSleepTimer: (mode: SleepTimerMode) => void;
  // Ayah Loop (Reflection & Hifz)
  loopMode: AyahLoopMode;
  loopFrom: number;
  loopTo: number;
  loopTargetCount: AyahLoopCount;
  loopCurrentPass: number;
  configureLoop: (cfg: {
    mode?: AyahLoopMode;
    from?: number;
    to?: number;
    targetCount?: AyahLoopCount;
  }) => void;
  // Transport
  playFromAyah: (ayahNumber: number) => void;
  togglePlay: (fallbackStartAyah?: number) => void;
  pause: () => void;
  dismiss: () => void;
  prevAyah: () => void;
  nextAyah: () => void;
  seekWithinAyah: (ratio: number) => void;
}

const SLEEP_DURATION_SEC: Record<SleepTimerMode, number | null> = {
  off: null,
  "15m": 15 * 60,
  "30m": 30 * 60,
  "45m": 45 * 60,
  end_of_surah: null,
};

const MAX_STALL_RETRIES = 3;
const STALL_RECOVERY_MS = 8500;

function logAudio(event: string, details: Record<string, unknown> = {}) {
  try {
    const ts = new Date().toISOString();
    const kv = Object.entries(details)
      .map(([k, v]) => `${k}=${typeof v === "string" ? v : JSON.stringify(v)}`)
      .join(" ");
    console.info(`[LQ-AUDIO] ${ts} ${event}${kv ? " " + kv : ""}`);
  } catch {
    // Ignore logging errors
  }
}

export function useAudioRecitation({
  surahId,
  reciterId = 6,
  surahTitle = "",
  reciterName = "",
  audioUrl,
  timestamps,
  totalAyahs,
  activeAyah,
  audioMode,
  enAudioVoiceId,
  urAudioVoiceId,
  translationAudioSources,
  playbackSpeed,
  autoAdvance,
  repeatMode,
  onAyahChange,
}: UseAudioRecitationOptions): AudioRecitationState {
  // Dual dedicated elements (strictly mutually exclusive; never play simultaneously):
  // - arabicAudioRef keeps the full Surah MP3 buffered across bilingual ayah transitions
  // - translationAudioRef handles per-ayah EN/UR translation MP3s
  const arabicAudioRef = useRef<HTMLAudioElement | null>(null);
  const translationAudioRef = useRef<HTMLAudioElement | null>(null);

  const preloadedBlobMapRef = useRef<Map<string, string>>(new Map());
  const preloadInFlightRef = useRef<Set<string>>(new Set());
  const arabicObjectUrlRef = useRef<string | null>(null);
  const translationObjectUrlRef = useRef<string | null>(null);
  const loadedArabicKeyRef = useRef<string>("");
  const loadedTranslationKeyRef = useRef<string>("");
  const pendingArabicSeekSecRef = useRef<number | null>(null);
  const boundaryTimerRef = useRef<number | null>(null);
  const stallTimerRef = useRef<number | null>(null);
  const waitingStartedAtRef = useRef<number | null>(null);
  const retryCountRef = useRef<number>(0);
  const expectedPauseReasonRef = useRef<string | null>(null);
  const mediaServiceStartedRef = useRef<boolean>(false);
  const generationRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [activeStep, setActiveStep] = useState<ActiveAudioStep>("arabic");
  const [progress, setProgress] = useState(0);
  const [ayahElapsedMs, setAyahElapsedMs] = useState(0);
  const [ayahDurationMs, setAyahDurationMs] = useState(0);

  // Sleep Timer state
  const [sleepTimerMode, setSleepTimerMode] = useState<SleepTimerMode>("off");
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);

  // Ayah Loop state
  const [loopMode, setLoopMode] = useState<AyahLoopMode>("off");
  const [loopFrom, setLoopFrom] = useState<number>(1);
  const [loopTo, setLoopTo] = useState<number>(1);
  const [loopTargetCount, setLoopTargetCount] = useState<AyahLoopCount>(3);
  const [loopCurrentPass, setLoopCurrentPass] = useState<number>(1);

  // Fresh refs for event handlers
  const surahIdRef = useRef(surahId);
  const reciterIdRef = useRef(reciterId);
  const audioUrlRef = useRef(audioUrl);
  const activeAyahRef = useRef(activeAyah);
  const activeStepRef = useRef<ActiveAudioStep>("arabic");
  const audioModeRef = useRef(audioMode);
  const enVoiceIdRef = useRef(enAudioVoiceId);
  const urVoiceIdRef = useRef(urAudioVoiceId);
  const translationSourcesRef = useRef(translationAudioSources);
  const timestampsRef = useRef(timestamps);
  const totalAyahsRef = useRef(totalAyahs);
  const autoAdvanceRef = useRef(autoAdvance);
  const repeatModeRef = useRef(repeatMode);
  const onAyahChangeRef = useRef(onAyahChange);
  const playbackSpeedRef = useRef(playbackSpeed);
  const sleepTimerModeRef = useRef(sleepTimerMode);
  const loopModeRef = useRef(loopMode);
  const loopFromRef = useRef(loopFrom);
  const loopToRef = useRef(loopTo);
  const loopTargetCountRef = useRef(loopTargetCount);
  const loopCurrentPassRef = useRef(loopCurrentPass);
  const isPlayingRef = useRef(isPlaying);

  useEffect(() => {
    surahIdRef.current = surahId;
  }, [surahId]);
  useEffect(() => {
    reciterIdRef.current = reciterId;
  }, [reciterId]);
  useEffect(() => {
    audioUrlRef.current = audioUrl;
  }, [audioUrl]);
  useEffect(() => {
    if (!isPlayingRef.current) {
      activeAyahRef.current = activeAyah;
    }
  }, [activeAyah]);
  useEffect(() => {
    audioModeRef.current = audioMode;
  }, [audioMode]);
  useEffect(() => {
    enVoiceIdRef.current = enAudioVoiceId;
  }, [enAudioVoiceId]);
  useEffect(() => {
    urVoiceIdRef.current = urAudioVoiceId;
  }, [urAudioVoiceId]);
  useEffect(() => {
    translationSourcesRef.current = translationAudioSources;
  }, [translationAudioSources]);
  useEffect(() => {
    timestampsRef.current = timestamps;
  }, [timestamps]);
  useEffect(() => {
    totalAyahsRef.current = totalAyahs;
  }, [totalAyahs]);
  useEffect(() => {
    autoAdvanceRef.current = autoAdvance;
  }, [autoAdvance]);
  useEffect(() => {
    repeatModeRef.current = repeatMode;
  }, [repeatMode]);
  useEffect(() => {
    onAyahChangeRef.current = onAyahChange;
  }, [onAyahChange]);
  useEffect(() => {
    sleepTimerModeRef.current = sleepTimerMode;
  }, [sleepTimerMode]);
  useEffect(() => {
    loopModeRef.current = loopMode;
  }, [loopMode]);
  useEffect(() => {
    loopFromRef.current = loopFrom;
  }, [loopFrom]);
  useEffect(() => {
    loopToRef.current = loopTo;
  }, [loopTo]);
  useEffect(() => {
    loopTargetCountRef.current = loopTargetCount;
  }, [loopTargetCount]);
  useEffect(() => {
    loopCurrentPassRef.current = loopCurrentPass;
  }, [loopCurrentPass]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  const isSimulated =
    (audioMode === "arabic" || audioMode === "arabic-en" || audioMode === "arabic-ur") &&
    !audioUrl;

  const getTimestampForAyah = useCallback((ayahNumber: number): AyahTimestamp | undefined => {
    return timestampsRef.current.find((t) => t.ayahNumber === ayahNumber);
  }, []);

  const ensureArabicElement = useCallback((): HTMLAudioElement => {
    if (!arabicAudioRef.current) {
      const el = new Audio();
      el.preload = "auto";
      arabicAudioRef.current = el;
    }
    return arabicAudioRef.current;
  }, []);

  const ensureTranslationElement = useCallback((): HTMLAudioElement => {
    if (!translationAudioRef.current) {
      const el = new Audio();
      el.preload = "auto";
      translationAudioRef.current = el;
    }
    return translationAudioRef.current;
  }, []);

  const getActiveElement = useCallback((): HTMLAudioElement | null => {
    return activeStepRef.current === "arabic"
      ? arabicAudioRef.current
      : translationAudioRef.current;
  }, []);

  const clearBoundaryTimer = useCallback(() => {
    if (boundaryTimerRef.current !== null) {
      window.clearTimeout(boundaryTimerRef.current);
      boundaryTimerRef.current = null;
    }
  }, []);

  const clearStallTimer = useCallback(() => {
    if (stallTimerRef.current !== null) {
      window.clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
  }, []);

  const pauseElementWithReason = useCallback((el: HTMLAudioElement | null, reason: string) => {
    if (!el || el.paused) return;
    expectedPauseReasonRef.current = reason;
    el.pause();
  }, []);

  const revokeArabicObjectUrl = useCallback(() => {
    if (arabicObjectUrlRef.current) {
      URL.revokeObjectURL(arabicObjectUrlRef.current);
      arabicObjectUrlRef.current = null;
    }
  }, []);

  const revokeTranslationObjectUrl = useCallback(() => {
    if (translationObjectUrlRef.current) {
      URL.revokeObjectURL(translationObjectUrlRef.current);
      translationObjectUrlRef.current = null;
    }
  }, []);

  const scheduleArabicBoundaryGuard = useCallback(
    (ayahNumber: number, gen: number, onBoundaryHit: () => void) => {
      clearBoundaryTimer();
      const el = arabicAudioRef.current;
      if (!el || activeStepRef.current !== "arabic") return;
      const mode = audioModeRef.current;
      const needsStrictCut =
        mode === "arabic-en" ||
        mode === "arabic-ur" ||
        loopModeRef.current !== "off" ||
        repeatModeRef.current === "ayah" ||
        !autoAdvanceRef.current;
      if (!needsStrictCut) return;

      const ts = getTimestampForAyah(ayahNumber);
      if (!ts || ts.timestampTo <= ts.timestampFrom) return;

      const currentMs =
        pendingArabicSeekSecRef.current !== null
          ? pendingArabicSeekSecRef.current * 1000
          : el.currentTime * 1000;
      const remainingMs = ts.timestampTo - 35 - currentMs;
      const speed = Math.max(0.5, playbackSpeedRef.current || 1);
      const delayMs = Math.max(15, Math.round(remainingMs / speed));

      boundaryTimerRef.current = window.setTimeout(() => {
        boundaryTimerRef.current = null;
        if (generationRef.current !== gen) return;
        if (!arabicAudioRef.current || arabicAudioRef.current.paused) return;
        if (activeStepRef.current !== "arabic" || activeAyahRef.current !== ayahNumber) return;
        onBoundaryHit();
      }, delayMs);
    },
    [clearBoundaryTimer, getTimestampForAyah]
  );

  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
    if (arabicAudioRef.current) {
      arabicAudioRef.current.playbackRate = playbackSpeed;
    }
    if (translationAudioRef.current) {
      translationAudioRef.current.playbackRate = playbackSpeed;
    }
    if (arabicAudioRef.current && !arabicAudioRef.current.paused && activeStepRef.current === "arabic") {
      const gen = generationRef.current;
      const curAyah = activeAyahRef.current;
      scheduleArabicBoundaryGuard(curAyah, gen, () => {
        const el = arabicAudioRef.current;
        if (!el) return;
        if (audioModeRef.current === "arabic-en" || audioModeRef.current === "arabic-ur") {
          pauseElementWithReason(el, "step-switch");
          const nextStep: ActiveAudioStep =
            audioModeRef.current === "arabic-en" ? "en" : "ur";
          const nextGen = ++generationRef.current;
          void playStepRef.current?.(curAyah, nextStep, nextGen);
        } else {
          completeAyahCycleRef.current?.(curAyah);
        }
      });
    }
  }, [playbackSpeed, pauseElementWithReason, scheduleArabicBoundaryGuard]);

  /**
   * Returns direct HTTPS URL for active server-approved translation voices.
   * Streaming directly from everyayah.com (which serves HTTP 206 + ACAO: *) eliminates
   * the Worker proxy double-hop latency while still honoring the server registry:
   * disabled/declined sources are excluded from translationAudioSources by the server.
   */
  const getDirectTranslationUrlForAyah = useCallback(
    (lang: "en" | "ur", sId: number, ayahNum: number): { url: string; voice: PublicTranslationAudioSource } | null => {
      const voiceId = lang === "en" ? enVoiceIdRef.current : urVoiceIdRef.current;
      const voice = findActiveVoiceById(translationSourcesRef.current, lang, voiceId);
      if (!voice) return null;
      const upstream = buildTranslationAyahAudioUrl(voice, sId, ayahNum);
      if (!upstream) return null;
      return { url: upstream, voice };
    },
    []
  );

  const clearPreloadedBlobs = useCallback(() => {
    for (const url of preloadedBlobMapRef.current.values()) {
      URL.revokeObjectURL(url);
    }
    preloadedBlobMapRef.current.clear();
    preloadInFlightRef.current.clear();
  }, []);

  const preloadTranslationInMemory = useCallback(
    (lang: "en" | "ur", sId: number, ayahNum: number) => {
      if (ayahNum < 1 || ayahNum > totalAyahsRef.current) return;
      const resolved = getDirectTranslationUrlForAyah(lang, sId, ayahNum);
      if (!resolved) return;

      // Never hit the network if this Surah's translation audio is already downloaded on disk
      if (hasOfflineTranslationSurah(resolved.voice.id, Boolean(resolved.voice.allowDownload), sId)) {
        return;
      }
      if (typeof navigator !== "undefined" && !navigator.onLine) return;

      const cacheKey = `${lang}:${sId}:${ayahNum}:${resolved.url}`;
      if (
        preloadedBlobMapRef.current.has(cacheKey) ||
        preloadInFlightRef.current.has(cacheKey)
      ) {
        return;
      }

      preloadInFlightRef.current.add(cacheKey);
      const startedAt = Date.now();
      // cache: "no-store" ensures translation audio is never persisted in HTTP/SW caches
      void fetch(resolved.url, { cache: "no-store" })
        .then((res) => (res.ok ? res.blob() : null))
        .then((blob) => {
          preloadInFlightRef.current.delete(cacheKey);
          if (!blob || surahIdRef.current !== sId) return;
          if (preloadedBlobMapRef.current.size >= 2) {
            const oldestKey = preloadedBlobMapRef.current.keys().next().value;
            if (oldestKey) {
              const oldUrl = preloadedBlobMapRef.current.get(oldestKey);
              if (oldUrl) URL.revokeObjectURL(oldUrl);
              preloadedBlobMapRef.current.delete(oldestKey);
            }
          }
          preloadedBlobMapRef.current.set(cacheKey, URL.createObjectURL(blob));
          logAudio("preload-ready", {
            lang,
            ayah: `${sId}:${ayahNum}`,
            bytes: blob.size,
            ms: Date.now() - startedAt,
          });
        })
        .catch(() => {
          preloadInFlightRef.current.delete(cacheKey);
        });
    },
    [getDirectTranslationUrlForAyah]
  );

  const preloadNextClip = useCallback(
    (step: ActiveAudioStep, ayahNum: number) => {
      const mode = audioModeRef.current;
      const sId = surahIdRef.current;
      const total = totalAyahsRef.current;

      if (step === "arabic") {
        if (mode === "arabic-en") preloadTranslationInMemory("en", sId, ayahNum);
        else if (mode === "arabic-ur") preloadTranslationInMemory("ur", sId, ayahNum);
      } else if (ayahNum < total) {
        // Preload the next ayah's translation in BOTH translation-only and bilingual modes
        if (mode === "en" || mode === "arabic-en") {
          preloadTranslationInMemory("en", sId, ayahNum + 1);
        } else if (mode === "ur" || mode === "arabic-ur") {
          preloadTranslationInMemory("ur", sId, ayahNum + 1);
        }
      }
    },
    [preloadTranslationInMemory]
  );

  const playStepRef = useRef<((ayahNumber: number, step: ActiveAudioStep, gen: number) => Promise<void>) | null>(null);
  const completeAyahCycleRef = useRef<((completedAyah: number) => void) | null>(null);

  /**
   * Loads & plays a specific (ayahNumber, step) on its dedicated <audio> element.
   * Arabic chapter audio stays permanently loaded on arabicAudioRef across bilingual steps
   * so switching Arabic -> Translation -> next Arabic incurs ZERO re-buffering.
   */
  const playStep = useCallback(
    async (ayahNumber: number, step: ActiveAudioStep, gen: number) => {
      clearBoundaryTimer();
      clearStallTimer();
      waitingStartedAtRef.current = null;
      retryCountRef.current = 0;

      const arabicEl = ensureArabicElement();
      const translationEl = ensureTranslationElement();

      // Strictly pause the inactive element before starting the active one
      if (step === "arabic") {
        pauseElementWithReason(translationEl, "step-switch");
      } else {
        pauseElementWithReason(arabicEl, "step-switch");
      }

      activeStepRef.current = step;
      setActiveStep(step);

      const el = step === "arabic" ? arabicEl : translationEl;
      let rawUrl = "";
      let nextObjectUrl: string | null = null;
      let sourceKind: "offline-file" | "ram-blob" | "direct-stream" = "direct-stream";

      if (step === "arabic") {
        const offline = await resolveOfflineArabicAudioUrl(
          reciterIdRef.current,
          surahIdRef.current
        );
        if (generationRef.current !== gen) {
          if (offline?.isObjectUrl) URL.revokeObjectURL(offline.url);
          return;
        }
        if (offline) {
          rawUrl = offline.url;
          sourceKind = "offline-file";
          if (offline.isObjectUrl) nextObjectUrl = offline.url;
        } else {
          rawUrl = audioUrlRef.current;
          sourceKind = "direct-stream";
        }
      } else {
        const resolved = getDirectTranslationUrlForAyah(step, surahIdRef.current, ayahNumber);
        const remoteUrl = resolved?.url ?? "";

        // 1. Check private in-app offline translation audio FIRST (zero network if downloaded)
        const offlineTrUrl = resolved
          ? await resolveOfflineTranslationAyahAudioUrl(
              resolved.voice.id,
              Boolean(resolved.voice.allowDownload),
              surahIdRef.current,
              ayahNumber
            )
          : null;
        if (generationRef.current !== gen) return;

        if (offlineTrUrl) {
          rawUrl = offlineTrUrl;
          sourceKind = "offline-file";
        } else {
          // 2. Check in-memory preloaded RAM blob (zero network delay between ayahs)
          const preloadKey = `${step}:${surahIdRef.current}:${ayahNumber}:${remoteUrl}`;
          const preloadedBlobUrl = preloadedBlobMapRef.current.get(preloadKey);
          if (preloadedBlobUrl) {
            preloadedBlobMapRef.current.delete(preloadKey);
            rawUrl = preloadedBlobUrl;
            nextObjectUrl = preloadedBlobUrl;
            sourceKind = "ram-blob";
          } else if (typeof navigator !== "undefined" && !navigator.onLine) {
            logAudio("offline-skip-translation", { step, ayah: `${surahIdRef.current}:${ayahNumber}` });
            completeAyahCycleRef.current?.(ayahNumber);
            return;
          } else {
            rawUrl = remoteUrl;
            sourceKind = "direct-stream";
          }
        }
      }

      if (!rawUrl) {
        if (nextObjectUrl) URL.revokeObjectURL(nextObjectUrl);
        logAudio("no-audio-url", { step, ayah: `${surahIdRef.current}:${ayahNumber}` });
        setIsPlaying(false);
        return;
      }

      const ts = step === "arabic" ? getTimestampForAyah(ayahNumber) : undefined;
      const seekSec = step === "arabic" && ts ? ts.timestampFrom / 1000 : 0;

      if (step === "arabic") {
        const sourceKey =
          sourceKind === "offline-file"
            ? `arabic:offline:${reciterIdRef.current}:${surahIdRef.current}`
            : `arabic:direct:${rawUrl}`;

        if (loadedArabicKeyRef.current !== sourceKey) {
          pauseElementWithReason(el, "source-change");
          if (generationRef.current !== gen) {
            if (nextObjectUrl) URL.revokeObjectURL(nextObjectUrl);
            return;
          }
          revokeArabicObjectUrl();
          if (nextObjectUrl) arabicObjectUrlRef.current = nextObjectUrl;
          el.src = rawUrl;
          loadedArabicKeyRef.current = sourceKey;
          pendingArabicSeekSecRef.current = seekSec;
          el.playbackRate = playbackSpeedRef.current;
          el.volume = 1;
          el.load();
        } else {
          // Already loaded & buffered! Just seek if needed (no el.load()!)
          if (nextObjectUrl) URL.revokeObjectURL(nextObjectUrl);
          if (el.readyState >= 1) {
            if (Math.abs(el.currentTime - seekSec) > 0.25) {
              el.currentTime = seekSec;
            }
            pendingArabicSeekSecRef.current = null;
          } else {
            pendingArabicSeekSecRef.current = seekSec;
          }
          el.playbackRate = playbackSpeedRef.current;
          el.volume = 1;
        }
      } else {
        const sourceKey = `${step}:${rawUrl}`;
        if (loadedTranslationKeyRef.current !== sourceKey) {
          pauseElementWithReason(el, "source-change");
          if (generationRef.current !== gen) {
            if (nextObjectUrl) URL.revokeObjectURL(nextObjectUrl);
            return;
          }
          revokeTranslationObjectUrl();
          if (nextObjectUrl) translationObjectUrlRef.current = nextObjectUrl;
          el.src = rawUrl;
          loadedTranslationKeyRef.current = sourceKey;
          el.playbackRate = playbackSpeedRef.current;
          el.volume = 1;
        } else {
          if (nextObjectUrl) URL.revokeObjectURL(nextObjectUrl);
          if (el.readyState >= 1) {
            el.currentTime = 0;
          }
          el.playbackRate = playbackSpeedRef.current;
          el.volume = 1;
        }
      }

      logAudio("play-step", {
        step,
        ayah: `${surahIdRef.current}:${ayahNumber}`,
        mode: audioModeRef.current,
        source: sourceKind,
        reusedBuffer: step === "arabic" && pendingArabicSeekSecRef.current === null,
      });

      setProgress(0);
      setAyahElapsedMs(0);
      setAyahDurationMs(ts && ts.timestampTo > ts.timestampFrom ? ts.timestampTo - ts.timestampFrom : 0);

      preloadNextClip(step, ayahNumber);

      try {
        await el.play();
      } catch (err) {
        if (generationRef.current !== gen) return;
        logAudio("play-retry-canplay", {
          step,
          ayah: `${surahIdRef.current}:${ayahNumber}`,
          err: err instanceof Error ? err.message : String(err),
        });
        try {
          await new Promise<void>((resolve, reject) => {
            const onCanPlay = () => {
              cleanup();
              resolve();
            };
            const onErr = () => {
              cleanup();
              reject(new Error(`Audio load error code=${el.error?.code ?? "unknown"}`));
            };
            const timer = window.setTimeout(() => {
              cleanup();
              reject(new Error("Audio load timeout (10s)"));
            }, 10000);
            const cleanup = () => {
              window.clearTimeout(timer);
              el.removeEventListener("canplay", onCanPlay);
              el.removeEventListener("error", onErr);
            };
            if (el.readyState >= 2) {
              cleanup();
              resolve();
              return;
            }
            el.addEventListener("canplay", onCanPlay, { once: true });
            el.addEventListener("error", onErr, { once: true });
          });
          if (generationRef.current !== gen) return;
          await el.play();
        } catch (retryErr) {
          logAudio("play-failed", {
            step,
            ayah: `${surahIdRef.current}:${ayahNumber}`,
            err: retryErr instanceof Error ? retryErr.message : String(retryErr),
          });
          if (generationRef.current === gen) {
            setIsPlaying(false);
          }
          return;
        }
      }

      if (generationRef.current === gen) {
        setIsPlaying(true);
        if (step === "arabic") {
          scheduleArabicBoundaryGuard(ayahNumber, gen, () => {
            if (!arabicAudioRef.current) return;
            if (audioModeRef.current === "arabic-en" || audioModeRef.current === "arabic-ur") {
              pauseElementWithReason(arabicAudioRef.current, "step-switch");
              const nextStep: ActiveAudioStep =
                audioModeRef.current === "arabic-en" ? "en" : "ur";
              const nextGen = ++generationRef.current;
              void playStepRef.current?.(ayahNumber, nextStep, nextGen);
            } else {
              completeAyahCycleRef.current?.(ayahNumber);
            }
          });
        }
      }
    },
    [
      clearBoundaryTimer,
      clearStallTimer,
      ensureArabicElement,
      ensureTranslationElement,
      getDirectTranslationUrlForAyah,
      getTimestampForAyah,
      pauseElementWithReason,
      preloadNextClip,
      revokeArabicObjectUrl,
      revokeTranslationObjectUrl,
      scheduleArabicBoundaryGuard,
    ]
  );

  useEffect(() => {
    playStepRef.current = playStep;
  }, [playStep]);

  const initialStepForMode = useCallback((mode: AudioPlaybackMode): ActiveAudioStep => {
    if (mode === "en") return "en";
    if (mode === "ur") return "ur";
    return "arabic";
  }, []);

  /**
   * Handles completion of a full ayah cycle (Arabic + optional translation).
   * Respects Ayah Loop/Range, Repeat Mode, Auto-Advance, and End-of-Surah Sleep Timer.
   */
  const completeAyahCycle = useCallback(
    (completedAyah: number) => {
      const el = getActiveElement();
      const mode = audioModeRef.current;
      const firstStep = initialStepForMode(mode);
      const lMode = loopModeRef.current;

      // 1. Check Ayah Loop / Range
      if (lMode === "ayah" || lMode === "range") {
        const startAyah = lMode === "ayah" ? completedAyah : loopFromRef.current;
        const endAyah = lMode === "ayah" ? completedAyah : loopToRef.current;

        if (completedAyah < endAyah) {
          const nextNum = completedAyah + 1;
          activeAyahRef.current = nextNum;
          onAyahChangeRef.current(nextNum);
          const gen = ++generationRef.current;
          void playStep(nextNum, firstStep, gen);
          return;
        }

        const target = loopTargetCountRef.current;
        const pass = loopCurrentPassRef.current;
        if (target === 0 || pass < target) {
          const nextPass = pass + 1;
          loopCurrentPassRef.current = nextPass;
          setLoopCurrentPass(nextPass);
          activeAyahRef.current = startAyah;
          onAyahChangeRef.current(startAyah);
          const gen = ++generationRef.current;
          void playStep(startAyah, firstStep, gen);
          return;
        }

        setLoopMode("off");
        setLoopCurrentPass(1);
        pauseElementWithReason(el, "loop-complete");
        setIsPlaying(false);
        setProgress(1);
        return;
      }

      // 2. Single-ayah repeat
      if (repeatModeRef.current === "ayah") {
        const gen = ++generationRef.current;
        void playStep(completedAyah, firstStep, gen);
        return;
      }

      // 3. Auto-advance off
      if (!autoAdvanceRef.current) {
        pauseElementWithReason(el, "auto-advance-off");
        setIsPlaying(false);
        setProgress(1);
        return;
      }

      // 4. Advance to next ayah
      if (completedAyah < totalAyahsRef.current) {
        const nextNum = completedAyah + 1;
        activeAyahRef.current = nextNum;
        onAyahChangeRef.current(nextNum);
        const gen = ++generationRef.current;
        if (mode === "arabic" && activeStepRef.current === "arabic") {
          // Seamless continuous chapter playback in Arabic-only mode
          setProgress(0);
          return;
        }
        void playStep(nextNum, firstStep, gen);
        return;
      }

      // 5. Reached end of Surah
      if (sleepTimerModeRef.current === "end_of_surah") {
        pauseElementWithReason(el, "sleep-end-of-surah");
        setIsPlaying(false);
        setSleepTimerMode("off");
        setSleepRemainingSec(null);
        setProgress(1);
        return;
      }

      if (repeatModeRef.current === "surah") {
        activeAyahRef.current = 1;
        onAyahChangeRef.current(1);
        const gen = ++generationRef.current;
        void playStep(1, firstStep, gen);
        return;
      }

      pauseElementWithReason(el, "surah-ended");
      setIsPlaying(false);
      setProgress(1);
    },
    [getActiveElement, initialStepForMode, pauseElementWithReason, playStep]
  );

  useEffect(() => {
    completeAyahCycleRef.current = completeAyahCycle;
  }, [completeAyahCycle]);

  // Reset session when Surah changes
  useEffect(() => {
    generationRef.current += 1;
    clearBoundaryTimer();
    clearStallTimer();
    pauseElementWithReason(arabicAudioRef.current, "surah-change");
    pauseElementWithReason(translationAudioRef.current, "surah-change");
    if (arabicAudioRef.current) arabicAudioRef.current.volume = 1;
    if (translationAudioRef.current) translationAudioRef.current.volume = 1;
    loadedArabicKeyRef.current = "";
    loadedTranslationKeyRef.current = "";
    pendingArabicSeekSecRef.current = null;
    setIsPlaying(false);
    setIsSessionActive(false);
    setProgress(0);
    setSleepTimerMode("off");
    setSleepRemainingSec(null);
    setLoopMode("off");
    setLoopFrom(1);
    setLoopTo(Math.min(3, totalAyahs));
    setLoopCurrentPass(1);
  }, [surahId, totalAyahs, clearBoundaryTimer, clearStallTimer, pauseElementWithReason]);

  // Single effect to restart active ayah cleanly when Audio Mode, Narrator, or Reciter URL changes
  useEffect(() => {
    if (!isSessionActive) return;
    const gen = ++generationRef.current;
    if (audioMode === "en" || audioMode === "ur") {
      loadedTranslationKeyRef.current = "";
    } else {
      loadedArabicKeyRef.current = "";
      loadedTranslationKeyRef.current = "";
    }
    if (isPlayingRef.current) {
      void playStep(activeAyahRef.current, initialStepForMode(audioMode), gen);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioMode, enAudioVoiceId, urAudioVoiceId, audioUrl]);

  // Warm-preload translation clip when user switches to translation-only mode while idle
  useEffect(() => {
    if ((audioMode === "en" || audioMode === "ur") && !isPlaying) {
      preloadTranslationInMemory(audioMode, surahId, activeAyah);
    }
  }, [audioMode, surahId, activeAyah, isPlaying, preloadTranslationInMemory]);

  // Sleep Timer countdown + smooth 3-second volume fade-out
  useEffect(() => {
    if (!isPlaying || sleepRemainingSec === null) return;
    const activeEl = getActiveElement();
    if (sleepRemainingSec <= 0) {
      generationRef.current += 1;
      pauseElementWithReason(arabicAudioRef.current, "sleep-timer");
      pauseElementWithReason(translationAudioRef.current, "sleep-timer");
      if (arabicAudioRef.current) arabicAudioRef.current.volume = 1;
      if (translationAudioRef.current) translationAudioRef.current.volume = 1;
      setIsPlaying(false);
      setSleepTimerMode("off");
      setSleepRemainingSec(null);
      return;
    }

    if (activeEl) {
      if (sleepRemainingSec <= 3) {
        activeEl.volume = Math.max(0.08, sleepRemainingSec / 3);
      } else if (activeEl.volume !== 1) {
        activeEl.volume = 1;
      }
    }

    const timer = window.setTimeout(() => {
      setSleepRemainingSec((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [isPlaying, sleepRemainingSec, getActiveElement, pauseElementWithReason]);

  const setSleepTimer = useCallback((mode: SleepTimerMode) => {
    setSleepTimerMode(mode);
    setSleepRemainingSec(SLEEP_DURATION_SEC[mode]);
    if (arabicAudioRef.current) arabicAudioRef.current.volume = 1;
    if (translationAudioRef.current) translationAudioRef.current.volume = 1;
  }, []);

  const configureLoop = useCallback(
    (cfg: {
      mode?: AyahLoopMode;
      from?: number;
      to?: number;
      targetCount?: AyahLoopCount;
    }) => {
      const nextMode = cfg.mode ?? loopModeRef.current;
      const curAyah = activeAyahRef.current;
      let nextFrom = cfg.from ?? loopFromRef.current;
      let nextTo = cfg.to ?? loopToRef.current;

      if (cfg.mode === "ayah") {
        nextFrom = curAyah;
        nextTo = curAyah;
      } else if (cfg.mode === "range" && cfg.from === undefined && cfg.to === undefined) {
        nextFrom = curAyah;
        nextTo = Math.min(totalAyahsRef.current, curAyah + 2);
      }

      nextFrom = Math.min(totalAyahsRef.current, Math.max(1, nextFrom));
      nextTo = Math.min(totalAyahsRef.current, Math.max(nextFrom, nextTo));

      setLoopMode(nextMode);
      setLoopFrom(nextFrom);
      setLoopTo(nextTo);
      if (cfg.targetCount !== undefined) {
        setLoopTargetCount(cfg.targetCount);
      }
      setLoopCurrentPass(1);
    },
    []
  );

  // Attach listeners to BOTH dedicated HTMLAudioElements once
  useEffect(() => {
    const arabicEl = ensureArabicElement();
    const translationEl = ensureTranslationElement();

    const triggerStallRecovery = (kind: "arabic" | "translation", reason: string) => {
      const isArabicActive = activeStepRef.current === "arabic";
      if ((kind === "arabic") !== isArabicActive) return;
      if (!isPlayingRef.current) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        logAudio("recovery-skipped-offline", { kind, reason });
        return;
      }
      if (retryCountRef.current >= MAX_STALL_RETRIES) {
        logAudio("recovery-exhausted", { kind, reason, retries: retryCountRef.current });
        setIsPlaying(false);
        return;
      }
      retryCountRef.current += 1;
      const attempt = retryCountRef.current;
      const backoffMs = attempt * 1500;
      const gen = generationRef.current;
      logAudio("recovery-scheduled", {
        kind,
        reason,
        attempt,
        backoffMs,
        ayah: `${surahIdRef.current}:${activeAyahRef.current}`,
      });
      clearStallTimer();
      stallTimerRef.current = window.setTimeout(() => {
        if (generationRef.current !== gen) return;
        const targetEl = kind === "arabic" ? arabicEl : translationEl;
        if (kind === "arabic") {
          loadedArabicKeyRef.current = "";
        } else {
          loadedTranslationKeyRef.current = "";
        }
        if (targetEl.paused || targetEl.readyState < 3) {
          const nextGen = ++generationRef.current;
          void playStepRef.current?.(activeAyahRef.current, activeStepRef.current, nextGen);
        }
      }, backoffMs);
    };

    const bindCommonListeners = (el: HTMLAudioElement, kind: "arabic" | "translation") => {
      const isThisActive = () => (kind === "arabic") === (activeStepRef.current === "arabic");

      const handleLoadedMetadata = () => {
        el.playbackRate = playbackSpeedRef.current;
        if (kind === "arabic" && pendingArabicSeekSecRef.current !== null) {
          const target = Math.min(
            Math.max(0, pendingArabicSeekSecRef.current),
            Number.isFinite(el.duration) ? el.duration : pendingArabicSeekSecRef.current
          );
          el.currentTime = target;
          pendingArabicSeekSecRef.current = null;
        }
      };

      const handleTimeUpdate = () => {
        if (!isThisActive()) return;
        const step = activeStepRef.current;
        const mode = audioModeRef.current;
        const currentAyah = activeAyahRef.current;

        if (step === "arabic") {
          const currentMs = el.currentTime * 1000;
          const ts = getTimestampForAyah(currentAyah);

          if (ts && ts.timestampTo > ts.timestampFrom) {
            const span = ts.timestampTo - ts.timestampFrom;
            const elapsed = Math.min(span, Math.max(0, currentMs - ts.timestampFrom));
            setProgress(Math.min(1, Math.max(0, elapsed / span)));
            setAyahElapsedMs(elapsed);
            setAyahDurationMs(span);

            // Accurate ayah boundary slice (fallback if timer hasn't fired yet)
            if (currentMs >= ts.timestampTo - 35) {
              clearBoundaryTimer();
              if (mode === "arabic-en" || mode === "arabic-ur") {
                pauseElementWithReason(el, "step-switch");
                const nextStep: ActiveAudioStep = mode === "arabic-en" ? "en" : "ur";
                const gen = ++generationRef.current;
                void playStep(currentAyah, nextStep, gen);
                return;
              }
              completeAyahCycle(currentAyah);
            }
          } else if (Number.isFinite(el.duration) && el.duration > 0) {
            setProgress(Math.min(1, Math.max(0, el.currentTime / el.duration)));
            setAyahElapsedMs(el.currentTime * 1000);
            setAyahDurationMs(el.duration * 1000);
          }
        } else {
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setProgress(Math.min(1, Math.max(0, el.currentTime / el.duration)));
            setAyahElapsedMs(el.currentTime * 1000);
            setAyahDurationMs(el.duration * 1000);
          }
        }
      };

      const handleEnded = () => {
        if (!isThisActive()) return;
        clearStallTimer();
        const step = activeStepRef.current;
        const mode = audioModeRef.current;
        const currentAyah = activeAyahRef.current;

        logAudio("ended", { kind, step, ayah: `${surahIdRef.current}:${currentAyah}` });

        if (step === "arabic" && (mode === "arabic-en" || mode === "arabic-ur")) {
          const nextStep: ActiveAudioStep = mode === "arabic-en" ? "en" : "ur";
          const gen = ++generationRef.current;
          void playStep(currentAyah, nextStep, gen);
          return;
        }

        completeAyahCycle(currentAyah);
      };

      const handlePause = () => {
        if (el.ended) return;
        const reason = expectedPauseReasonRef.current ?? "external-focus-or-system";
        expectedPauseReasonRef.current = null;
        if (!isThisActive()) return;
        logAudio("pause", {
          kind,
          reason,
          ayah: `${surahIdRef.current}:${activeAyahRef.current}`,
          t: Number(el.currentTime.toFixed(2)),
        });
        if (reason !== "step-switch" && reason !== "source-change") {
          clearStallTimer();
          setIsPlaying(false);
        }
      };

      const handlePlaying = () => {
        if (!isThisActive()) return;
        clearStallTimer();
        retryCountRef.current = 0;
        if (waitingStartedAtRef.current !== null) {
          const waitMs = Date.now() - waitingStartedAtRef.current;
          waitingStartedAtRef.current = null;
          logAudio("buffer-recovered", {
            kind,
            waitMs,
            ayah: `${surahIdRef.current}:${activeAyahRef.current}`,
          });
        }
        setIsPlaying(true);
      };

      const handleWaiting = () => {
        if (!isThisActive() || el.paused) return;
        if (waitingStartedAtRef.current === null) {
          waitingStartedAtRef.current = Date.now();
        }
        logAudio("waiting", {
          kind,
          readyState: el.readyState,
          networkState: el.networkState,
          ayah: `${surahIdRef.current}:${activeAyahRef.current}`,
        });
        clearStallTimer();
        stallTimerRef.current = window.setTimeout(() => {
          if (isThisActive() && !el.paused && el.readyState < 3) {
            logAudio("stall-timeout", { kind, ayah: `${surahIdRef.current}:${activeAyahRef.current}` });
            triggerStallRecovery(kind, "waiting-timeout");
          }
        }, STALL_RECOVERY_MS);
      };

      const handleStalled = () => {
        if (!isThisActive() || el.paused) return;
        logAudio("stalled", {
          kind,
          readyState: el.readyState,
          networkState: el.networkState,
          ayah: `${surahIdRef.current}:${activeAyahRef.current}`,
        });
        if (el.readyState < 3) {
          clearStallTimer();
          stallTimerRef.current = window.setTimeout(() => {
            if (isThisActive() && !el.paused && el.readyState < 3) {
              triggerStallRecovery(kind, "stalled-timeout");
            }
          }, STALL_RECOVERY_MS);
        }
      };

      const handleError = () => {
        if (!isThisActive()) return;
        clearBoundaryTimer();
        const code = el.error?.code ?? 0;
        logAudio("error", {
          kind,
          code,
          msg: el.error?.message ?? "",
          ayah: `${surahIdRef.current}:${activeAyahRef.current}`,
        });
        // Retry transient network errors (MEDIA_ERR_NETWORK=2) while online
        if (code === 2 && typeof navigator !== "undefined" && navigator.onLine) {
          triggerStallRecovery(kind, `media-error-${code}`);
          return;
        }
        setIsPlaying(false);
      };

      el.addEventListener("loadedmetadata", handleLoadedMetadata);
      el.addEventListener("timeupdate", handleTimeUpdate);
      el.addEventListener("ended", handleEnded);
      el.addEventListener("pause", handlePause);
      el.addEventListener("playing", handlePlaying);
      el.addEventListener("waiting", handleWaiting);
      el.addEventListener("stalled", handleStalled);
      el.addEventListener("error", handleError);

      return () => {
        el.removeEventListener("loadedmetadata", handleLoadedMetadata);
        el.removeEventListener("timeupdate", handleTimeUpdate);
        el.removeEventListener("ended", handleEnded);
        el.removeEventListener("pause", handlePause);
        el.removeEventListener("playing", handlePlaying);
        el.removeEventListener("waiting", handleWaiting);
        el.removeEventListener("stalled", handleStalled);
        el.removeEventListener("error", handleError);
      };
    };

    const unbindArabic = bindCommonListeners(arabicEl, "arabic");
    const unbindTranslation = bindCommonListeners(translationEl, "translation");

    // Progress watchdog: detects dead TCP sockets on Wi-Fi <-> Mobile Data handoff
    // where Chromium neither advances currentTime nor emits waiting/stalled/error.
    let lastWatchKey = "";
    let lastWatchTime = -1;
    let stuckChecks = 0;
    const watchdogInterval = window.setInterval(() => {
      if (!isPlayingRef.current) {
        stuckChecks = 0;
        lastWatchTime = -1;
        return;
      }
      const kind: "arabic" | "translation" =
        activeStepRef.current === "arabic" ? "arabic" : "translation";
      const activeEl = kind === "arabic" ? arabicEl : translationEl;
      if (activeEl.paused || activeEl.ended) {
        stuckChecks = 0;
        return;
      }
      const key = `${kind}:${surahIdRef.current}:${activeAyahRef.current}`;
      const curT = activeEl.currentTime;
      if (key === lastWatchKey && Math.abs(curT - lastWatchTime) < 0.05) {
        stuckChecks += 1;
        if (stuckChecks >= 2) {
          stuckChecks = 0;
          logAudio("watchdog-stall", {
            kind,
            ayah: `${surahIdRef.current}:${activeAyahRef.current}`,
            t: Number(curT.toFixed(2)),
            readyState: activeEl.readyState,
          });
          triggerStallRecovery(kind, "progress-watchdog");
        }
      } else {
        lastWatchKey = key;
        lastWatchTime = curT;
        stuckChecks = 0;
      }
    }, 5000);

    const handleOnline = () => {
      if (!isPlayingRef.current) return;
      const kind: "arabic" | "translation" =
        activeStepRef.current === "arabic" ? "arabic" : "translation";
      const activeEl = kind === "arabic" ? arabicEl : translationEl;
      if (!activeEl.paused && activeEl.readyState < 3) {
        logAudio("online-reconnect", { kind, ayah: `${surahIdRef.current}:${activeAyahRef.current}` });
        triggerStallRecovery(kind, "online-event");
      }
    };
    window.addEventListener("online", handleOnline);

    return () => {
      window.clearInterval(watchdogInterval);
      window.removeEventListener("online", handleOnline);
      unbindArabic();
      unbindTranslation();
    };
  }, [
    clearBoundaryTimer,
    clearStallTimer,
    completeAyahCycle,
    ensureArabicElement,
    ensureTranslationElement,
    getTimestampForAyah,
    pauseElementWithReason,
    playStep,
  ]);

  // Clear preloaded RAM blobs on Surah change or unmount
  useEffect(() => {
    clearPreloadedBlobs();
  }, [surahId, clearPreloadedBlobs]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      generationRef.current += 1;
      clearBoundaryTimer();
      clearStallTimer();
      arabicAudioRef.current?.pause();
      translationAudioRef.current?.pause();
      revokeArabicObjectUrl();
      revokeTranslationObjectUrl();
      clearPreloadedBlobs();
    };
  }, [
    clearBoundaryTimer,
    clearStallTimer,
    revokeArabicObjectUrl,
    revokeTranslationObjectUrl,
    clearPreloadedBlobs,
  ]);

  const playFromAyah = useCallback(
    (ayahNumber: number) => {
      const bounded = Math.min(totalAyahsRef.current, Math.max(1, ayahNumber));
      activeAyahRef.current = bounded;
      onAyahChangeRef.current(bounded);
      setIsSessionActive(true);
      const gen = ++generationRef.current;
      void playStep(bounded, initialStepForMode(audioModeRef.current), gen);
    },
    [initialStepForMode, playStep]
  );

  const pause = useCallback(() => {
    generationRef.current += 1;
    clearBoundaryTimer();
    clearStallTimer();
    pauseElementWithReason(arabicAudioRef.current, "user");
    pauseElementWithReason(translationAudioRef.current, "user");
    setIsPlaying(false);
  }, [clearBoundaryTimer, clearStallTimer, pauseElementWithReason]);

  const dismiss = useCallback(() => {
    generationRef.current += 1;
    clearBoundaryTimer();
    clearStallTimer();
    pauseElementWithReason(arabicAudioRef.current, "dismiss");
    pauseElementWithReason(translationAudioRef.current, "dismiss");
    if (arabicAudioRef.current) arabicAudioRef.current.volume = 1;
    if (translationAudioRef.current) translationAudioRef.current.volume = 1;
    setIsPlaying(false);
    setIsSessionActive(false);
    setProgress(0);
    setSleepTimerMode("off");
    setSleepRemainingSec(null);
    setLoopMode("off");
    if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = "none";
      } catch {
        // Ignore
      }
    }
  }, [clearBoundaryTimer, clearStallTimer, pauseElementWithReason]);

  const togglePlay = useCallback(
    (fallbackStartAyah?: number) => {
      if (isPlayingRef.current) {
        pause();
        return;
      }
      const activeEl = getActiveElement();
      const hasLoaded =
        activeStepRef.current === "arabic"
          ? Boolean(loadedArabicKeyRef.current)
          : Boolean(loadedTranslationKeyRef.current);

      if (isSessionActive && activeEl && hasLoaded) {
        const gen = ++generationRef.current;
        void activeEl
          .play()
          .then(() => {
            if (generationRef.current === gen) {
              setIsPlaying(true);
              if (activeStepRef.current === "arabic") {
                const curAyah = activeAyahRef.current;
                scheduleArabicBoundaryGuard(curAyah, gen, () => {
                  if (!arabicAudioRef.current) return;
                  if (audioModeRef.current === "arabic-en" || audioModeRef.current === "arabic-ur") {
                    pauseElementWithReason(arabicAudioRef.current, "step-switch");
                    const nextStep: ActiveAudioStep =
                      audioModeRef.current === "arabic-en" ? "en" : "ur";
                    const nextGen = ++generationRef.current;
                    void playStepRef.current?.(curAyah, nextStep, nextGen);
                  } else {
                    completeAyahCycleRef.current?.(curAyah);
                  }
                });
              }
            }
          })
          .catch(() => {
            if (generationRef.current === gen) setIsPlaying(false);
          });
        return;
      }
      playFromAyah(fallbackStartAyah ?? activeAyahRef.current ?? 1);
    },
    [
      getActiveElement,
      isSessionActive,
      pause,
      pauseElementWithReason,
      playFromAyah,
      scheduleArabicBoundaryGuard,
    ]
  );

  const prevAyah = useCallback(() => {
    const prev = Math.max(1, activeAyahRef.current - 1);
    playFromAyah(prev);
  }, [playFromAyah]);

  const nextAyah = useCallback(() => {
    const next = Math.min(totalAyahsRef.current, activeAyahRef.current + 1);
    playFromAyah(next);
  }, [playFromAyah]);

  const seekWithinAyah = useCallback(
    (ratio: number) => {
      const clamped = Math.min(1, Math.max(0, ratio));
      const el = getActiveElement();
      if (!el) return;

      if (activeStepRef.current === "arabic") {
        const ts = getTimestampForAyah(activeAyahRef.current);
        if (ts && ts.timestampTo > ts.timestampFrom) {
          const targetSec = (ts.timestampFrom + (ts.timestampTo - ts.timestampFrom) * clamped) / 1000;
          el.currentTime = targetSec;
          setProgress(clamped);
          if (!el.paused) {
            const gen = generationRef.current;
            const curAyah = activeAyahRef.current;
            scheduleArabicBoundaryGuard(curAyah, gen, () => {
              if (!arabicAudioRef.current) return;
              if (audioModeRef.current === "arabic-en" || audioModeRef.current === "arabic-ur") {
                pauseElementWithReason(arabicAudioRef.current, "step-switch");
                const nextStep: ActiveAudioStep =
                  audioModeRef.current === "arabic-en" ? "en" : "ur";
                const nextGen = ++generationRef.current;
                void playStepRef.current?.(curAyah, nextStep, nextGen);
              } else {
                completeAyahCycleRef.current?.(curAyah);
              }
            });
          }
          return;
        }
      }

      if (Number.isFinite(el.duration) && el.duration > 0) {
        el.currentTime = el.duration * clamped;
        setProgress(clamped);
      }
    },
    [getActiveElement, getTimestampForAyah, pauseElementWithReason, scheduleArabicBoundaryGuard]
  );

  // Native Android MediaSession Foreground Service + Headphone-unplug + WakeLock bridge
  useEffect(() => {
    const native = getNativePlugin();
    if (!native) return;

    if (!isSessionActive) {
      if (mediaServiceStartedRef.current) {
        mediaServiceStartedRef.current = false;
        void native.stopMediaSession().catch(() => {});
      }
      return;
    }

    const activeArtist =
      activeStep === "en"
        ? findActiveVoiceById(translationAudioSources, "en", enAudioVoiceId)?.label ??
          "English Translation"
        : activeStep === "ur"
        ? findActiveVoiceById(translationAudioSources, "ur", urAudioVoiceId)?.label ??
          "Urdu Translation"
        : reciterName || "Quran Recitation";

    mediaServiceStartedRef.current = true;
    void native
      .updateMediaSession({
        isPlaying,
        title: `${surahTitle || `Surah ${surahId}`} · Ayah ${activeAyah}`,
        artist: activeArtist,
        album: "Living Quran",
      })
      .catch(() => {});
  }, [
    isSessionActive,
    isPlaying,
    activeAyah,
    activeStep,
    surahId,
    surahTitle,
    reciterName,
    enAudioVoiceId,
    urAudioVoiceId,
    translationAudioSources,
  ]);

  useEffect(() => {
    const native = getNativePlugin();
    if (!native) return;
    let handle: { remove: () => Promise<void> } | null = null;
    void native
      .addListener("mediaAction", ({ action }) => {
        if (action === "play") togglePlay();
        else if (action === "pause") pause();
        else if (action === "next") nextAyah();
        else if (action === "previous") prevAyah();
        else if (action === "stop") dismiss();
      })
      .then((h) => {
        handle = h;
      })
      .catch(() => {});

    return () => {
      void handle?.remove();
    };
  }, [togglePlay, pause, nextAyah, prevAyah, dismiss]);

  // Lock-screen & notification Media Session controls (web fallback; native Android uses MediaPlaybackService)
  useEffect(() => {
    if (getNativePlugin()) return;
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (!isSessionActive) {
      try {
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = "none";
      } catch {
        // Ignore
      }
      return;
    }

    const activeArtist =
      activeStep === "en"
        ? findActiveVoiceById(translationAudioSources, "en", enAudioVoiceId)?.label ??
          "English Translation"
        : activeStep === "ur"
        ? findActiveVoiceById(translationAudioSources, "ur", urAudioVoiceId)?.label ??
          "Urdu Translation"
        : reciterName || "Quran Recitation";

    try {
      if (typeof MediaMetadata !== "undefined") {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `${surahTitle || `Surah ${surahId}`} · Ayah ${activeAyah}`,
          artist: activeArtist,
          album: "Living Quran",
          artwork: [
            { src: "/icons/icon-192.svg", sizes: "192x192", type: "image/svg+xml" },
            { src: "/icons/icon-512.svg", sizes: "512x512", type: "image/svg+xml" },
          ],
        });
      }
      navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";

      navigator.mediaSession.setActionHandler("play", () => togglePlay());
      navigator.mediaSession.setActionHandler("pause", () => pause());
      navigator.mediaSession.setActionHandler("previoustrack", () => prevAyah());
      navigator.mediaSession.setActionHandler("nexttrack", () => nextAyah());
      navigator.mediaSession.setActionHandler("stop", () => dismiss());
    } catch {
      // Ignore unsupported handlers
    }

    return () => {
      try {
        navigator.mediaSession.setActionHandler("play", null);
        navigator.mediaSession.setActionHandler("pause", null);
        navigator.mediaSession.setActionHandler("previoustrack", null);
        navigator.mediaSession.setActionHandler("nexttrack", null);
        navigator.mediaSession.setActionHandler("stop", null);
      } catch {
        // Ignore
      }
    };
  }, [
    isSessionActive,
    isPlaying,
    activeAyah,
    activeStep,
    surahId,
    surahTitle,
    reciterName,
    enAudioVoiceId,
    urAudioVoiceId,
    translationAudioSources,
    togglePlay,
    pause,
    prevAyah,
    nextAyah,
    dismiss,
  ]);

  return {
    isPlaying,
    isSessionActive,
    isSimulated,
    activeStep,
    progress,
    ayahElapsedMs,
    ayahDurationMs,
    sleepTimerMode,
    sleepRemainingSec,
    setSleepTimer,
    loopMode,
    loopFrom,
    loopTo,
    loopTargetCount,
    loopCurrentPass,
    configureLoop,
    playFromAyah,
    togglePlay,
    pause,
    dismiss,
    prevAyah,
    nextAyah,
    seekWithinAyah,
  };
}
