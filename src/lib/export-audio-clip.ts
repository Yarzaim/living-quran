import {
  computeShareCardLayout,
  ensureShareCardFontsLoaded,
  renderShareCardFrame,
  SHARE_CANVAS_H,
  SHARE_CANVAS_W,
  type ClipAyahSlide,
  type ShareContentLayout,
} from "./share-card-renderer";
import type { ShareBgStyle, SharePaletteId } from "./share-card-themes";

export type { ClipAyahSlide, ShareContentLayout };

export interface ExportAudioClipOptions {
  proxyAudioUrl: string;
  /** Optional per-slide proxied translation audio URLs (Arabic plays first, then unaltered translation audio). */
  translationAudioUrls?: string[];
  translationAudioCredit?: string | null;
  slides: ClipAyahSlide[];
  contentLayout: ShareContentLayout;
  isUrduTranslation: boolean;
  paletteId: SharePaletteId;
  bgStyle: ShareBgStyle;
  surahNumber: number;
  surahTitle: string;
  rangeLabel: string;
  translatorCredit?: string | null;
  reciterName?: string | null;
  hasLiveQfData: boolean;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export interface ExportAudioClipResult {
  blob: Blob;
  mimeType: string;
  extension: "mp4" | "webm";
  durationSeconds: number;
}

const MAX_SINGLE_AYAH_DURATION_MS = 65_000;
const MAX_MULTI_AYAH_DURATION_MS = 35_000;

const MIME_CANDIDATES: { mime: string; ext: "mp4" | "webm" }[] = [
  { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" },
  { mime: "video/mp4", ext: "mp4" },
  { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
  { mime: "video/webm;codecs=vp8,opus", ext: "webm" },
  { mime: "video/webm", ext: "webm" },
];

export function pickSupportedVideoMime(): { mime: string; ext: "mp4" | "webm" } | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const candidate of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate.mime)) {
      return candidate;
    }
  }
  return null;
}

async function waitForAudioReady(audio: HTMLAudioElement, errMsg: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error(errMsg));
    };
    const cleanup = () => {
      audio.removeEventListener("canplaythrough", onReady);
      audio.removeEventListener("canplay", onReady);
      audio.removeEventListener("error", onErr);
    };
    audio.addEventListener("canplaythrough", onReady, { once: true });
    audio.addEventListener("canplay", onReady, { once: true });
    audio.addEventListener("error", onErr, { once: true });
    audio.load();
  });
}

/**
 * Full-bleed 1080×1350 Audio Clip exporter using the shared share-card-renderer.
 * - Matches Image export design & fonts
 * - No "~Ns" duration label inside the video frames
 * - When translationAudioUrls are provided (allowInShare: true), plays unaltered Arabic first,
 *   then unaltered translation audio, crediting reciter, reader, translator, everyayah.com, and Quran Foundation.
 */
export async function exportSyncedAudioClip(
  options: ExportAudioClipOptions
): Promise<ExportAudioClipResult> {
  const pickedMime = pickSupportedVideoMime();
  if (!pickedMime) {
    throw new Error("Video recording is not supported in this browser.");
  }

  if (options.slides.length === 0) {
    throw new Error("No ayahs selected for audio clip.");
  }

  const fonts = await ensureShareCardFontsLoaded();

  const canvas = document.createElement("canvas");
  canvas.width = SHARE_CANVAS_W;
  canvas.height = SHARE_CANVAS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to initialize 2D canvas.");

  const layout = computeShareCardLayout(
    ctx,
    {
      slides: options.slides,
      contentLayout: options.contentLayout,
      isUrduTranslation: options.isUrduTranslation,
      isVideoFrame: true,
    },
    fonts
  );
  if (!layout.fits) {
    throw new Error("TOO_LONG");
  }

  const maxDurationCap =
    options.slides.length === 1
      ? MAX_SINGLE_AYAH_DURATION_MS
      : MAX_MULTI_AYAH_DURATION_MS;
  const startMs = options.slides[0].timestampFromMs;
  const rawEndMs = options.slides[options.slides.length - 1].timestampToMs;
  const arabicClipMs = Math.min(maxDurationCap, Math.max(1500, rawEndMs - startMs));
  const arabicEndMs = startMs + arabicClipMs;

  // Load Arabic audio element (unaltered 1.0x stream)
  const arabicAudio = new Audio();
  arabicAudio.crossOrigin = "anonymous";
  arabicAudio.preload = "auto";
  arabicAudio.playbackRate = 1;
  arabicAudio.src = options.proxyAudioUrl;
  await waitForAudioReady(arabicAudio, "Failed to load Quran audio stream for clip export.");
  arabicAudio.currentTime = startMs / 1000;

  // Optionally load translation audio elements (unaltered 1.0x streams) when allowInShare is enabled
  const trUrls = (options.translationAudioUrls ?? []).filter(Boolean);
  const trAudios: HTMLAudioElement[] = [];
  let totalTrMs = 0;
  for (const url of trUrls) {
    const el = new Audio();
    el.crossOrigin = "anonymous";
    el.preload = "auto";
    el.playbackRate = 1;
    el.src = url;
    await waitForAudioReady(el, "Failed to load translation audio stream for clip export.");
    const durMs = Number.isFinite(el.duration) && el.duration > 0 ? el.duration * 1000 : 3500;
    totalTrMs += durMs;
    trAudios.push(el);
  }

  const totalClipMs = arabicClipMs + totalTrMs;
  const durationSeconds = Math.round(totalClipMs / 1000);

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  if (audioCtx.state === "suspended") {
    await audioCtx.resume();
  }

  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  const freqData = new Uint8Array(analyser.frequencyBinCount);
  const destNode = audioCtx.createMediaStreamDestination();

  const arabicSource = audioCtx.createMediaElementSource(arabicAudio);
  arabicSource.connect(analyser);
  for (const trEl of trAudios) {
    const trSrc = audioCtx.createMediaElementSource(trEl);
    trSrc.connect(analyser);
  }
  analyser.connect(destNode);

  const videoStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...destNode.stream.getAudioTracks(),
  ]);

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType: pickedMime.mime,
    videoBitsPerSecond: 3_500_000,
    audioBitsPerSecond: 128_000,
  });

  let rafId = 0;
  let stopped = false;
  let phase: "arabic" | "translation" = "arabic";
  let trIndex = 0;
  let trElapsedPriorMs = 0;

  const cleanup = () => {
    stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
    arabicAudio.pause();
    arabicAudio.src = "";
    for (const trEl of trAudios) {
      trEl.pause();
      trEl.src = "";
    }
    for (const track of combinedStream.getTracks()) {
      track.stop();
    }
    void audioCtx.close().catch(() => {});
  };

  const drawFrame = (activeAyahNumber: number | undefined, elapsedRatio: number) => {
    analyser.getByteFrequencyData(freqData);
    const eqLevels: [number, number, number] = [0, 1, 2].map((i) => {
      const binVal = freqData[i * 3 + 2] ?? 0;
      return binVal > 10
        ? binVal / 255
        : 0.35 + 0.35 * Math.abs(Math.sin(elapsedRatio * 20 + i * 1.1));
    }) as [number, number, number];

    renderShareCardFrame(
      ctx,
      {
        slides: options.slides,
        contentLayout: options.contentLayout,
        isUrduTranslation: options.isUrduTranslation,
        paletteId: options.paletteId,
        bgStyle: options.bgStyle,
        surahNumber: options.surahNumber,
        surahTitle: options.surahTitle,
        rangeLabel: options.rangeLabel,
        translatorCredit: options.translatorCredit,
        translationAudioCredit: trAudios.length > 0 ? options.translationAudioCredit : null,
        reciterName: options.reciterName,
        hasLiveQfData: options.hasLiveQfData,
        isVideoFrame: true,
        activeAyahNumber,
        elapsedRatio,
        eqLevels,
      },
      fonts,
      layout
    );
  };

  return new Promise<ExportAudioClipResult>((resolve, reject) => {
    const abortHandler = () => {
      if (recorder.state !== "inactive") recorder.stop();
      cleanup();
      reject(new DOMException("Export cancelled", "AbortError"));
    };

    if (options.signal) {
      if (options.signal.aborted) {
        abortHandler();
        return;
      }
      options.signal.addEventListener("abort", abortHandler, { once: true });
    }

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onerror = () => {
      cleanup();
      reject(new Error("MediaRecorder encountered an error during clip export."));
    };

    recorder.onstop = () => {
      options.signal?.removeEventListener("abort", abortHandler);
      const blob = new Blob(chunks, { type: pickedMime.mime });
      cleanup();
      resolve({
        blob,
        mimeType: pickedMime.mime,
        extension: pickedMime.ext,
        durationSeconds,
      });
    };

    recorder.start(250);

    const startNextTranslation = () => {
      if (stopped) return;
      if (trIndex >= trAudios.length) {
        options.onProgress?.(100);
        if (recorder.state !== "inactive") recorder.stop();
        return;
      }
      const trEl = trAudios[trIndex];
      trEl.currentTime = 0;
      trEl.onended = () => {
        if (stopped) return;
        const durMs =
          Number.isFinite(trEl.duration) && trEl.duration > 0 ? trEl.duration * 1000 : 3500;
        trElapsedPriorMs += durMs;
        trIndex += 1;
        startNextTranslation();
      };
      void trEl.play().catch((err) => {
        if (recorder.state !== "inactive") recorder.stop();
        cleanup();
        reject(err instanceof Error ? err : new Error("Could not play translation audio."));
      });
    };

    const tick = () => {
      if (stopped) return;

      if (phase === "arabic") {
        const nowMs = arabicAudio.currentTime * 1000;
        const arabicElapsed = Math.max(0, Math.min(arabicClipMs, nowMs - startMs));
        const ratio = Math.max(0, Math.min(1, arabicElapsed / totalClipMs));
        const activeSlide =
          options.slides.find((s) => nowMs >= s.timestampFromMs && nowMs < s.timestampToMs) ??
          options.slides[options.slides.length - 1];

        drawFrame(activeSlide?.number, ratio);
        options.onProgress?.(Math.round(ratio * 100));

        if (nowMs >= arabicEndMs || arabicAudio.ended) {
          arabicAudio.pause();
          if (trAudios.length > 0) {
            phase = "translation";
            startNextTranslation();
          } else {
            options.onProgress?.(100);
            if (recorder.state !== "inactive") recorder.stop();
            return;
          }
        }
      } else {
        const curTr = trAudios[trIndex];
        const curTrMs = curTr ? curTr.currentTime * 1000 : 0;
        const totalElapsed = arabicClipMs + trElapsedPriorMs + curTrMs;
        const ratio = Math.max(0, Math.min(1, totalElapsed / totalClipMs));
        const activeSlide = options.slides[Math.min(trIndex, options.slides.length - 1)];
        drawFrame(activeSlide?.number, ratio);
        options.onProgress?.(Math.round(ratio * 100));
      }

      rafId = requestAnimationFrame(tick);
    };

    void arabicAudio
      .play()
      .then(() => {
        rafId = requestAnimationFrame(tick);
      })
      .catch((err) => {
        if (recorder.state !== "inactive") recorder.stop();
        cleanup();
        reject(err instanceof Error ? err : new Error("Could not start audio playback."));
      });
  });
}
