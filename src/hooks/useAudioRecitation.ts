"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PlaybackSpeed, RepeatMode } from "@/context/SettingsContext";
import type { AyahTimestamp } from "@/types/surah";

export type SleepTimerMode = "off" | "15m" | "30m" | "45m" | "end_of_surah";
export type AyahLoopMode = "off" | "ayah" | "range";
export type AyahLoopCount = 3 | 5 | 0; // 0 = infinite

interface UseAudioRecitationOptions {
  surahId: number;
  surahTitle?: string;
  reciterName?: string;
  audioUrl: string;
  timestamps: AyahTimestamp[];
  totalAyahs: number;
  activeAyah: number;
  playbackSpeed: PlaybackSpeed;
  autoAdvance: boolean;
  repeatMode: RepeatMode;
  onAyahChange: (ayahNumber: number) => void;
}

export interface AudioRecitationState {
  isPlaying: boolean;
  isSessionActive: boolean;
  isSimulated: boolean;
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
  surahTitle = "",
  reciterName = "",
  audioUrl,
  timestamps,
  totalAyahs,
  activeAyah,
  playbackSpeed,
  autoAdvance,
  repeatMode,
  onAyahChange,
}: UseAudioRecitationOptions): AudioRecitationState {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const simIntervalRef = useRef<number | null>(null);
  const pendingSeekSecRef = useRef<number | null>(null);
  const loadedUrlRef = useRef<string>("");

  const [isPlaying, setIsPlaying] = useState(false);
  const [isSessionActive, setIsSessionActive] = useState(false);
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

  // Fresh refs for audio event handlers
  const activeAyahRef = useRef(activeAyah);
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
    activeAyahRef.current = activeAyah;
  }, [activeAyah]);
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
    playbackSpeedRef.current = playbackSpeed;
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  const isSimulated = !audioUrl;

  const stopSimulatedTimer = useCallback(() => {
    if (simIntervalRef.current !== null) {
      window.clearInterval(simIntervalRef.current);
      simIntervalRef.current = null;
    }
  }, []);

  const getTimestampForAyah = useCallback((ayahNumber: number): AyahTimestamp | undefined => {
    return timestampsRef.current.find((t) => t.ayahNumber === ayahNumber);
  }, []);

  const ensureAudioElement = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = "metadata";
      audioRef.current = el;
    }
    return audioRef.current;
  }, []);

  // Reset session, sleep timer & loop when Surah changes
  useEffect(() => {
    stopSimulatedTimer();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.volume = 1;
    }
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
  }, [surahId, stopSimulatedTimer, totalAyahs]);

  // Sleep Timer countdown + smooth 3-second volume fade-out before pausing
  useEffect(() => {
    if (!isPlaying || sleepRemainingSec === null) return;
    if (sleepRemainingSec <= 0) {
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

  // Update audio source when audioUrl changes
  useEffect(() => {
    if (!audioUrl) return;
    const el = ensureAudioElement();
    if (loadedUrlRef.current === audioUrl) return;

    const wasPlaying = isPlaying;
    loadedUrlRef.current = audioUrl;
    el.src = audioUrl;
    el.playbackRate = playbackSpeedRef.current;
    el.volume = 1;
    el.load();

    if (wasPlaying) {
      const ts = getTimestampForAyah(activeAyahRef.current);
      pendingSeekSecRef.current = ts ? ts.timestampFrom / 1000 : 0;
      const playPromise = el.play();
      if (playPromise) {
        playPromise.catch(() => setIsPlaying(false));
      }
    }
  }, [audioUrl, ensureAudioElement, getTimestampForAyah, isPlaying]);

  // Attach HTMLAudioElement listeners
  useEffect(() => {
    if (!audioUrl) return;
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
      const currentMs = el.currentTime * 1000;
      const currentAyah = activeAyahRef.current;
      const ts = getTimestampForAyah(currentAyah);

      if (ts && ts.timestampTo > ts.timestampFrom) {
        const span = ts.timestampTo - ts.timestampFrom;
        const elapsed = Math.min(span, Math.max(0, currentMs - ts.timestampFrom));
        const ratio = Math.min(1, Math.max(0, elapsed / span));
        setProgress(ratio);
        setAyahElapsedMs(elapsed);
        setAyahDurationMs(span);

        if (currentMs >= ts.timestampTo - 45) {
          // 1. Check Ayah Loop (Reflection / Hifz)
          const lMode = loopModeRef.current;
          if (lMode === "ayah" || lMode === "range") {
            const startAyah = lMode === "ayah" ? currentAyah : loopFromRef.current;
            const endAyah = lMode === "ayah" ? currentAyah : loopToRef.current;

            if (currentAyah < endAyah) {
              const nextNum = currentAyah + 1;
              activeAyahRef.current = nextNum;
              onAyahChangeRef.current(nextNum);
              setProgress(0);
              return;
            }

            // Reached end of loop pass
            const target = loopTargetCountRef.current;
            const pass = loopCurrentPassRef.current;
            if (target === 0 || pass < target) {
              const nextPass = pass + 1;
              loopCurrentPassRef.current = nextPass;
              setLoopCurrentPass(nextPass);
              const startTs = getTimestampForAyah(startAyah);
              activeAyahRef.current = startAyah;
              onAyahChangeRef.current(startAyah);
              el.currentTime = startTs ? startTs.timestampFrom / 1000 : 0;
              setProgress(0);
              return;
            }

            // Completed requested finite loop count: turn off loop cleanly & pause
            setLoopMode("off");
            setLoopCurrentPass(1);
            el.pause();
            setIsPlaying(false);
            setProgress(1);
            return;
          }

          // 2. Standard Repeat / Auto-advance / End-of-Surah Sleep Timer
          if (repeatModeRef.current === "ayah") {
            el.currentTime = ts.timestampFrom / 1000;
            setProgress(0);
            return;
          }
          if (!autoAdvanceRef.current) {
            el.pause();
            setIsPlaying(false);
            setProgress(1);
            return;
          }
          if (currentAyah < totalAyahsRef.current) {
            const nextAyahNum = currentAyah + 1;
            activeAyahRef.current = nextAyahNum;
            onAyahChangeRef.current(nextAyahNum);
            setProgress(0);
          } else if (sleepTimerModeRef.current === "end_of_surah") {
            el.pause();
            setIsPlaying(false);
            setSleepTimerMode("off");
            setSleepRemainingSec(null);
            setProgress(1);
          } else if (repeatModeRef.current === "surah") {
            const firstTs = getTimestampForAyah(1);
            activeAyahRef.current = 1;
            onAyahChangeRef.current(1);
            el.currentTime = firstTs ? firstTs.timestampFrom / 1000 : 0;
            setProgress(0);
          } else {
            el.pause();
            setIsPlaying(false);
            setProgress(1);
          }
        }
      } else if (Number.isFinite(el.duration) && el.duration > 0) {
        setProgress(Math.min(1, Math.max(0, el.currentTime / el.duration)));
      }
    };

    const handleEnded = () => {
      if (sleepTimerModeRef.current === "end_of_surah") {
        setIsPlaying(false);
        setSleepTimerMode("off");
        setSleepRemainingSec(null);
        setProgress(1);
        return;
      }
      if (repeatModeRef.current === "surah") {
        const firstTs = getTimestampForAyah(1);
        activeAyahRef.current = 1;
        onAyahChangeRef.current(1);
        el.currentTime = firstTs ? firstTs.timestampFrom / 1000 : 0;
        setProgress(0);
        void el.play().catch(() => setIsPlaying(false));
      } else {
        setIsPlaying(false);
        setProgress(1);
      }
    };

    const handlePause = () => setIsPlaying(false);
    const handlePlay = () => {
      setIsPlaying(true);
      setIsSessionActive(true);
    };

    el.addEventListener("loadedmetadata", handleLoadedMetadata);
    el.addEventListener("timeupdate", handleTimeUpdate);
    el.addEventListener("ended", handleEnded);
    el.addEventListener("pause", handlePause);
    el.addEventListener("play", handlePlay);

    return () => {
      el.removeEventListener("loadedmetadata", handleLoadedMetadata);
      el.removeEventListener("timeupdate", handleTimeUpdate);
      el.removeEventListener("ended", handleEnded);
      el.removeEventListener("pause", handlePause);
      el.removeEventListener("play", handlePlay);
    };
  }, [audioUrl, ensureAudioElement, getTimestampForAyah]);

  // Simulated fallback timer
  useEffect(() => {
    if (!isSimulated || !isPlaying) {
      stopSimulatedTimer();
      return;
    }
    const tickMs = 100;
    const ayahDurationMs = 4800 / playbackSpeed;
    simIntervalRef.current = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + tickMs / ayahDurationMs;
        if (next >= 1) {
          if (repeatModeRef.current === "ayah") return 0;
          if (!autoAdvanceRef.current) {
            setIsPlaying(false);
            return 1;
          }
          const cur = activeAyahRef.current;
          if (cur < totalAyahsRef.current) {
            const nextNum = cur + 1;
            activeAyahRef.current = nextNum;
            onAyahChangeRef.current(nextNum);
            return 0;
          }
          setIsPlaying(false);
          return 1;
        }
        return next;
      });
    }, tickMs);
    return stopSimulatedTimer;
  }, [isSimulated, isPlaying, playbackSpeed, stopSimulatedTimer]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopSimulatedTimer();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
        audioRef.current = null;
      }
    };
  }, [stopSimulatedTimer]);

  const seekAndPlayAyah = useCallback(
    (ayahNumber: number, shouldPlay: boolean) => {
      const clamped = Math.min(totalAyahsRef.current, Math.max(1, ayahNumber));
      activeAyahRef.current = clamped;
      onAyahChangeRef.current(clamped);
      setProgress(0);
      setIsSessionActive(true);
      setLoopCurrentPass(1);

      if (!audioUrl) {
        setIsPlaying(shouldPlay);
        return;
      }

      const el = ensureAudioElement();
      if (loadedUrlRef.current !== audioUrl) {
        loadedUrlRef.current = audioUrl;
        el.src = audioUrl;
        el.load();
      }
      el.playbackRate = playbackSpeedRef.current;
      el.volume = 1;

      const ts = getTimestampForAyah(clamped);
      const startSec = ts ? ts.timestampFrom / 1000 : 0;
      setAyahElapsedMs(0);
      setAyahDurationMs(ts && ts.timestampTo > ts.timestampFrom ? ts.timestampTo - ts.timestampFrom : 0);

      if (el.readyState >= 1) {
        el.currentTime = startSec;
        pendingSeekSecRef.current = null;
      } else {
        pendingSeekSecRef.current = startSec;
      }

      if (shouldPlay) {
        const promise = el.play();
        if (promise) {
          promise.then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
        } else {
          setIsPlaying(true);
        }
      } else {
        el.pause();
        setIsPlaying(false);
      }
    },
    [audioUrl, ensureAudioElement, getTimestampForAyah]
  );

  const playFromAyah = useCallback(
    (ayahNumber: number) => seekAndPlayAyah(ayahNumber, true),
    [seekAndPlayAyah]
  );

  const pause = useCallback(() => {
    stopSimulatedTimer();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.volume = 1;
    }
    setIsPlaying(false);
  }, [stopSimulatedTimer]);

  const togglePlay = useCallback(
    (fallbackStartAyah?: number) => {
      if (isPlaying) {
        pause();
        return;
      }
      if (!isSessionActive) {
        const startAyah = fallbackStartAyah ?? activeAyahRef.current ?? 1;
        seekAndPlayAyah(startAyah, true);
        return;
      }
      if (!audioUrl) {
        setIsPlaying(true);
        return;
      }
      const el = ensureAudioElement();
      el.playbackRate = playbackSpeedRef.current;
      el.volume = 1;
      const promise = el.play();
      if (promise) {
        promise.then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      } else {
        setIsPlaying(true);
      }
    },
    [audioUrl, ensureAudioElement, isPlaying, isSessionActive, pause, seekAndPlayAyah]
  );

  const dismiss = useCallback(() => {
    stopSimulatedTimer();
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
    setLoopCurrentPass(1);
    if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = "none";
      } catch {
        // Ignore on unsupported browsers
      }
    }
  }, [stopSimulatedTimer]);

  const prevAyah = useCallback(() => {
    const target = Math.max(1, activeAyahRef.current - 1);
    seekAndPlayAyah(target, isPlaying);
  }, [isPlaying, seekAndPlayAyah]);

  const nextAyah = useCallback(() => {
    const target = Math.min(totalAyahsRef.current, activeAyahRef.current + 1);
    seekAndPlayAyah(target, isPlaying);
  }, [isPlaying, seekAndPlayAyah]);

  const seekWithinAyah = useCallback(
    (ratio: number) => {
      const clamped = Math.min(1, Math.max(0, ratio));
      setProgress(clamped);
      if (!audioUrl || !audioRef.current) return;
      const ts = getTimestampForAyah(activeAyahRef.current);
      if (ts && ts.timestampTo > ts.timestampFrom) {
        const targetMs = ts.timestampFrom + clamped * (ts.timestampTo - ts.timestampFrom);
        audioRef.current.currentTime = targetMs / 1000;
      }
    },
    [audioUrl, getTimestampForAyah]
  );

  // Lock-Screen Audio Controls (Media Session API)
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

    try {
      const shortTitle = surahTitle
        ? `${surahTitle.replace(/^Surah\s+/i, "")} · ${surahId}:${activeAyah}`
        : `Surah ${surahId} · ${surahId}:${activeAyah}`;

      if (typeof MediaMetadata !== "undefined") {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: shortTitle,
          artist: reciterName || "Mahmoud Khaleel Al-Husary",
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
      // Ignore on browsers that restrict individual action handlers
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
    activeAyah,
    dismiss,
    isPlaying,
    isSessionActive,
    nextAyah,
    pause,
    prevAyah,
    reciterName,
    surahId,
    surahTitle,
    togglePlay,
  ]);

  return {
    isPlaying,
    isSessionActive,
    isSimulated,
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
