"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PlaybackSpeed, RepeatMode } from "@/context/SettingsContext";
import {
  buildTranslationAyahAudioUrl,
  findActiveVoiceById,
  type AudioPlaybackMode,
  type PublicTranslationAudioSource,
} from "@/lib/translation-audio";
import { apiUrl } from "@/lib/api-url";
import { getNativePlugin } from "@/lib/native-bridge";
import {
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
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadedBlobMapRef = useRef<Map<string, string>>(new Map());
  const preloadInFlightRef = useRef<Set<string>>(new Set());
  const activeObjectUrlRef = useRef<string | null>(null);
  const loadedSourceKeyRef = useRef<string>("");
  const pendingSeekSecRef = useRef<number | null>(null);
  const boundaryTimerRef = useRef<number | null>(null);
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
    activeAyahRef.current = activeAyah;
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

  const isSimulated =
    (audioMode === "arabic" || audioMode === "arabic-en" || audioMode === "arabic-ur") &&
    !audioUrl;

  const getTimestampForAyah = useCallback((ayahNumber: number): AyahTimestamp | undefined => {
    return timestampsRef.current.find((t) => t.ayahNumber === ayahNumber);
  }, []);

  const ensureAudioElement = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = "auto";
      audioRef.current = el;
    }
    return audioRef.current;
  }, []);

  const clearBoundaryTimer = useCallback(() => {
    if (boundaryTimerRef.current !== null) {
      window.clearTimeout(boundaryTimerRef.current);
      boundaryTimerRef.current = null;
    }
  }, []);

  const scheduleArabicBoundaryGuard = useCallback(
    (ayahNumber: number, gen: number, onBoundaryHit: () => void) => {
      clearBoundaryTimer();
      const el = audioRef.current;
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
        pendingSeekSecRef.current !== null
          ? pendingSeekSecRef.current * 1000
          : el.currentTime * 1000;
      const remainingMs = ts.timestampTo - 35 - currentMs;
      const speed = Math.max(0.5, playbackSpeedRef.current || 1);
      const delayMs = Math.max(15, Math.round(remainingMs / speed));

      boundaryTimerRef.current = window.setTimeout(() => {
        boundaryTimerRef.current = null;
        if (generationRef.current !== gen) return;
        if (!audioRef.current || audioRef.current.paused) return;
        if (activeStepRef.current !== "arabic" || activeAyahRef.current !== ayahNumber) return;
        onBoundaryHit();
      }, delayMs);
    },
    [clearBoundaryTimer, getTimestampForAyah]
  );

  const revokeActiveObjectUrl = useCallback(() => {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
      if (!audioRef.current.paused && activeStepRef.current === "arabic") {
        const gen = generationRef.current;
        const curAyah = activeAyahRef.current;
        scheduleArabicBoundaryGuard(curAyah, gen, () => {
          const el = audioRef.current;
          if (!el) return;
          if (audioModeRef.current === "arabic-en" || audioModeRef.current === "arabic-ur") {
            el.pause();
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
  }, [playbackSpeed, scheduleArabicBoundaryGuard]);

  const getTranslationUrlForAyah = useCallback(
    (lang: "en" | "ur", sId: number, ayahNum: number): string => {
      const voiceId = lang === "en" ? enVoiceIdRef.current : urVoiceIdRef.current;
      const voice = findActiveVoiceById(translationSourcesRef.current, lang, voiceId);
      if (!voice) return "";
      const upstream = buildTranslationAyahAudioUrl(voice, sId, ayahNum);
      return apiUrl(`/api/audio-proxy?url=${encodeURIComponent(upstream)}`);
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
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      const url = getTranslationUrlForAyah(lang, sId, ayahNum);
      if (!url) return;
      const cacheKey = `${lang}:${sId}:${ayahNum}:${url}`;
      if (
        preloadedBlobMapRef.current.has(cacheKey) ||
        preloadInFlightRef.current.has(cacheKey)
      ) {
        return;
      }
      preloadInFlightRef.current.add(cacheKey);
      void fetch(url, { cache: "no-store" })
        .then((res) => (res.ok ? res.blob() : null))
        .then((blob) => {
          preloadInFlightRef.current.delete(cacheKey);
          if (!blob || surahIdRef.current !== sId) return;
          // Keep at most 2 preloaded clips in RAM
          if (preloadedBlobMapRef.current.size >= 2) {
            const oldestKey = preloadedBlobMapRef.current.keys().next().value;
            if (oldestKey) {
              const oldUrl = preloadedBlobMapRef.current.get(oldestKey);
              if (oldUrl) URL.revokeObjectURL(oldUrl);
              preloadedBlobMapRef.current.delete(oldestKey);
            }
          }
          preloadedBlobMapRef.current.set(cacheKey, URL.createObjectURL(blob));
        })
        .catch(() => {
          preloadInFlightRef.current.delete(cacheKey);
        });
    },
    [getTranslationUrlForAyah]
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
        if (mode === "en") preloadTranslationInMemory("en", sId, ayahNum + 1);
        else if (mode === "ur") preloadTranslationInMemory("ur", sId, ayahNum + 1);
      }
    },
    [preloadTranslationInMemory]
  );

  const playStepRef = useRef<((ayahNumber: number, step: ActiveAudioStep, gen: number) => Promise<void>) | null>(null);
  const completeAyahCycleRef = useRef<((completedAyah: number) => void) | null>(null);

  /**
   * Loads & plays a specific (ayahNumber, step) on the single reused <audio> element,
   * checking Cache Storage first and guarding against stale async completions via generationRef.
   */
  const playStep = useCallback(
    async (ayahNumber: number, step: ActiveAudioStep, gen: number) => {
      clearBoundaryTimer();
      const el = ensureAudioElement();
      activeStepRef.current = step;
      setActiveStep(step);

      let rawUrl = "";
      let nextObjectUrl: string | null = null;
      if (step === "arabic") {
        // Check app-private offline Arabic recitation first (works in Airplane Mode)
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
          if (offline.isObjectUrl) nextObjectUrl = offline.url;
        } else {
          rawUrl = audioUrlRef.current;
        }
      } else {
        // 1. Instant start from in-memory preloaded blob (zero network delay between ayahs)
        const remoteUrl = getTranslationUrlForAyah(step, surahIdRef.current, ayahNumber);
        const preloadKey = `${step}:${surahIdRef.current}:${ayahNumber}:${remoteUrl}`;
        const preloadedBlobUrl = preloadedBlobMapRef.current.get(preloadKey);
        if (preloadedBlobUrl) {
          preloadedBlobMapRef.current.delete(preloadKey);
          rawUrl = preloadedBlobUrl;
          nextObjectUrl = preloadedBlobUrl;
        } else {
          // 2. Check private in-app offline translation audio if allowDownload === true
          const voiceId = step === "en" ? enVoiceIdRef.current : urVoiceIdRef.current;
          const voice = findActiveVoiceById(translationSourcesRef.current, step, voiceId);
          const offlineTrUrl = voice
            ? await resolveOfflineTranslationAyahAudioUrl(
                voice.id,
                Boolean(voice.allowDownload),
                surahIdRef.current,
                ayahNumber
              )
            : null;
          if (generationRef.current !== gen) return;
          if (offlineTrUrl) {
            rawUrl = offlineTrUrl;
          } else if (typeof navigator !== "undefined" && !navigator.onLine) {
            completeAyahCycleRef.current?.(ayahNumber);
            return;
          } else {
            rawUrl = remoteUrl;
          }
        }
      }

      if (!rawUrl) {
        if (nextObjectUrl) URL.revokeObjectURL(nextObjectUrl);
        setIsPlaying(false);
        return;
      }

      const sourceKey =
        step === "arabic" && nextObjectUrl
          ? `arabic:offline:${reciterIdRef.current}:${surahIdRef.current}`
          : `${step}:${rawUrl}`;
      const ts = step === "arabic" ? getTimestampForAyah(ayahNumber) : undefined;
      const seekSec = step === "arabic" && ts ? ts.timestampFrom / 1000 : 0;

      if (loadedSourceKeyRef.current !== sourceKey) {
        el.pause();
        if (generationRef.current !== gen) {
          if (nextObjectUrl) URL.revokeObjectURL(nextObjectUrl);
          return;
        }
        revokeActiveObjectUrl();
        if (nextObjectUrl) activeObjectUrlRef.current = nextObjectUrl;
        el.src = rawUrl;
        loadedSourceKeyRef.current = sourceKey;
        pendingSeekSecRef.current = step === "arabic" ? seekSec : null;
        el.playbackRate = playbackSpeedRef.current;
        el.volume = 1;
        if (step === "arabic") {
          el.load();
        }
      } else {
        if (nextObjectUrl) URL.revokeObjectURL(nextObjectUrl);
        if (el.readyState >= 1) {
          el.currentTime = seekSec;
          pendingSeekSecRef.current = null;
        } else {
          pendingSeekSecRef.current = seekSec;
        }
        el.playbackRate = playbackSpeedRef.current;
      }

      setProgress(0);
      setAyahElapsedMs(0);
      setAyahDurationMs(ts && ts.timestampTo > ts.timestampFrom ? ts.timestampTo - ts.timestampFrom : 0);

      preloadNextClip(step, ayahNumber);

      try {
        await el.play();
      } catch {
        // On Android WebView, a freshly assigned remote MP3 may reject play() before buffering;
        // wait briefly for canplay and retry once if this generation is still active.
        if (generationRef.current !== gen) return;
        try {
          await new Promise<void>((resolve, reject) => {
            const onCanPlay = () => {
              cleanup();
              resolve();
            };
            const onErr = () => {
              cleanup();
              reject(new Error("Audio load error"));
            };
            const timer = window.setTimeout(() => {
              cleanup();
              reject(new Error("Audio load timeout"));
            }, 6000);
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
        } catch {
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
            if (!audioRef.current) return;
            if (audioModeRef.current === "arabic-en" || audioModeRef.current === "arabic-ur") {
              audioRef.current.pause();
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
      ensureAudioElement,
      getTimestampForAyah,
      getTranslationUrlForAyah,
      preloadNextClip,
      revokeActiveObjectUrl,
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
      const el = audioRef.current;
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
        el?.pause();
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
        el?.pause();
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
        el?.pause();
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

      el?.pause();
      setIsPlaying(false);
      setProgress(1);
    },
    [initialStepForMode, playStep]
  );

  useEffect(() => {
    completeAyahCycleRef.current = completeAyahCycle;
  }, [completeAyahCycle]);

  // Reset session when Surah changes
  useEffect(() => {
    generationRef.current += 1;
    clearBoundaryTimer();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.volume = 1;
    }
    loadedSourceKeyRef.current = "";
    pendingSeekSecRef.current = null;
    setIsPlaying(false);
    setIsSessionActive(false);
    setProgress(0);
    setSleepTimerMode("off");
    setSleepRemainingSec(null);
    setLoopMode("off");
    setLoopFrom(1);
    setLoopTo(Math.min(3, totalAyahs));
    setLoopCurrentPass(1);
  }, [surahId, totalAyahs]);

  // Restart active ayah cleanly when Audio Mode, Narrator, or Reciter URL changes mid-playback
  useEffect(() => {
    if (!isSessionActive) return;
    const gen = ++generationRef.current;
    loadedSourceKeyRef.current = "";
    if (isPlaying) {
      void playStep(activeAyahRef.current, initialStepForMode(audioMode), gen);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioMode, enAudioVoiceId, urAudioVoiceId, audioUrl]);

  // Sleep Timer countdown + smooth 3-second volume fade-out
  useEffect(() => {
    if (!isPlaying || sleepRemainingSec === null) return;
    if (sleepRemainingSec <= 0) {
      generationRef.current += 1;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.volume = 1;
      }
      setIsPlaying(false);
      setSleepTimerMode("off");
      setSleepRemainingSec(null);
      return;
    }

    if (audioRef.current) {
      if (sleepRemainingSec <= 3) {
        audioRef.current.volume = Math.max(0.08, sleepRemainingSec / 3);
      } else if (audioRef.current.volume !== 1) {
        audioRef.current.volume = 1;
      }
    }

    const timer = window.setTimeout(() => {
      setSleepRemainingSec((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [isPlaying, sleepRemainingSec]);

  const setSleepTimer = useCallback((mode: SleepTimerMode) => {
    setSleepTimerMode(mode);
    setSleepRemainingSec(SLEEP_DURATION_SEC[mode]);
    if (audioRef.current) {
      audioRef.current.volume = 1;
    }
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

  // Attach HTMLAudioElement listeners once
  useEffect(() => {
    const el = ensureAudioElement();

    const handleLoadedMetadata = () => {
      el.playbackRate = playbackSpeedRef.current;
      if (pendingSeekSecRef.current !== null) {
        const target = Math.min(
          Math.max(0, pendingSeekSecRef.current),
          Number.isFinite(el.duration) ? el.duration : pendingSeekSecRef.current
        );
        el.currentTime = target;
        pendingSeekSecRef.current = null;
      }
    };

    const handleTimeUpdate = () => {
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
              el.pause();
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
        // Translation ayah MP3 (each file is exactly one ayah)
        if (Number.isFinite(el.duration) && el.duration > 0) {
          setProgress(Math.min(1, Math.max(0, el.currentTime / el.duration)));
          setAyahElapsedMs(el.currentTime * 1000);
          setAyahDurationMs(el.duration * 1000);
        }
      }
    };

    const handleEnded = () => {
      const step = activeStepRef.current;
      const mode = audioModeRef.current;
      const currentAyah = activeAyahRef.current;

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
      setIsPlaying(false);
    };

    const handlePlay = () => {
      setIsPlaying(true);
    };

    const handleError = () => {
      clearBoundaryTimer();
      setIsPlaying(false);
    };

    el.addEventListener("loadedmetadata", handleLoadedMetadata);
    el.addEventListener("timeupdate", handleTimeUpdate);
    el.addEventListener("ended", handleEnded);
    el.addEventListener("pause", handlePause);
    el.addEventListener("play", handlePlay);
    el.addEventListener("error", handleError);

    return () => {
      el.removeEventListener("loadedmetadata", handleLoadedMetadata);
      el.removeEventListener("timeupdate", handleTimeUpdate);
      el.removeEventListener("ended", handleEnded);
      el.removeEventListener("pause", handlePause);
      el.removeEventListener("play", handlePlay);
      el.removeEventListener("error", handleError);
    };
  }, [completeAyahCycle, ensureAudioElement, getTimestampForAyah, playStep]);

  // Warm-preload the active translation ayah in RAM when in translation-only mode,
  // and immediately switch active playback when user toggles audioMode while playing.
  const prevAudioModeRef = useRef<AudioPlaybackMode>(audioMode);
  useEffect(() => {
    const prev = prevAudioModeRef.current;
    prevAudioModeRef.current = audioMode;

    if (audioMode === "en" || audioMode === "ur") {
      preloadTranslationInMemory(audioMode, surahId, activeAyah);
    }

    if (prev !== audioMode && isPlaying) {
      const gen = ++generationRef.current;
      void playStep(activeAyahRef.current, initialStepForMode(audioMode), gen);
    }
  }, [audioMode, surahId, activeAyah, isPlaying, initialStepForMode, playStep, preloadTranslationInMemory]);

  // Clear preloaded RAM blobs on Surah change or unmount
  useEffect(() => {
    clearPreloadedBlobs();
  }, [surahId, clearPreloadedBlobs]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      generationRef.current += 1;
      clearBoundaryTimer();
      audioRef.current?.pause();
      revokeActiveObjectUrl();
      clearPreloadedBlobs();
    };
  }, [clearBoundaryTimer, revokeActiveObjectUrl, clearPreloadedBlobs]);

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
    audioRef.current?.pause();
    setIsPlaying(false);
  }, [clearBoundaryTimer]);

  const dismiss = useCallback(() => {
    generationRef.current += 1;
    clearBoundaryTimer();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.volume = 1;
    }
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
  }, []);

  const togglePlay = useCallback(
    (fallbackStartAyah?: number) => {
      if (isPlaying) {
        pause();
        return;
      }
      if (isSessionActive && audioRef.current && loadedSourceKeyRef.current) {
        const gen = ++generationRef.current;
        void audioRef.current
          .play()
          .then(() => {
            if (generationRef.current === gen) {
              setIsPlaying(true);
              if (activeStepRef.current === "arabic") {
                const curAyah = activeAyahRef.current;
                scheduleArabicBoundaryGuard(curAyah, gen, () => {
                  if (!audioRef.current) return;
                  if (audioModeRef.current === "arabic-en" || audioModeRef.current === "arabic-ur") {
                    audioRef.current.pause();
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
    [isPlaying, isSessionActive, pause, playFromAyah, scheduleArabicBoundaryGuard]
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
      const el = audioRef.current;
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
              if (!audioRef.current) return;
              if (audioModeRef.current === "arabic-en" || audioModeRef.current === "arabic-ur") {
                audioRef.current.pause();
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
    [getTimestampForAyah]
  );

  // Native Android MediaSession Foreground Service + AudioFocus + Headphone-unplug bridge
  useEffect(() => {
    const native = getNativePlugin();
    if (!native) return;

    if (!isSessionActive) {
      void native.stopMediaSession().catch(() => {});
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

  // Lock-screen & notification Media Session controls (synced across Arabic <-> EN/UR steps)
  useEffect(() => {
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
