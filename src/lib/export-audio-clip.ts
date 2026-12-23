import { getSharePalette, type ShareBgStyle, type SharePaletteId } from "./share-card-themes";

export type ShareContentLayout = "arabic-only" | "both" | "translation-only";

export interface ClipAyahSlide {
  number: number;
  verseKey: string;
  arabicText: string;
  translationText: string;
  timestampFromMs: number;
  timestampToMs: number;
  segments?: number[][];
}

export interface ExportAudioClipOptions {
  proxyAudioUrl: string;
  slides: ClipAyahSlide[];
  contentLayout: ShareContentLayout;
  isUrduTranslation: boolean;
  paletteId: SharePaletteId;
  bgStyle: ShareBgStyle;
  photoObjectUrl?: string | null;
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
const CANVAS_W = 1080;
const CANVAS_H = 1350;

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

function resolveFontFamily(cssVarName: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(cssVarName).trim();
  return val ? `${val}, ${fallback}` : fallback;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) break;
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

/**
 * Wraps text into balanced lines (similar to CSS text-wrap: balance)
 * so multi-line English translations avoid single-word orphans.
 */
function wrapBalancedLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const initial = wrapLines(ctx, text, maxWidth, maxLines);
  if (initial.length <= 1) return initial;

  const targetCount = initial.length;
  const originalWords = text.trim().split(/\s+/).filter(Boolean).length;
  let lo = maxWidth * 0.52;
  let hi = maxWidth;
  let best = initial;

  for (let iter = 0; iter < 8; iter += 1) {
    const mid = (lo + hi) / 2;
    const candidate = wrapLines(ctx, text, mid, maxLines);
    const candidateWords = candidate.join(" ").trim().split(/\s+/).filter(Boolean).length;
    if (candidate.length <= targetCount && candidateWords === originalWords) {
      best = candidate;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return best;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function buildGrainTileCanvas(isLight: boolean): HTMLCanvasElement {
  const tile = document.createElement("canvas");
  tile.width = 160;
  tile.height = 160;
  const tctx = tile.getContext("2d");
  if (!tctx) return tile;
  const imgData = tctx.createImageData(160, 160);
  const data = imgData.data;
  const alpha = isLight ? 14 : 16;
  for (let i = 0; i < data.length; i += 4) {
    const v = Math.floor(Math.random() * 255);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = alpha;
  }
  tctx.putImageData(imgData, 0, 0);
  return tile;
}

function drawGeometricPattern(ctx: CanvasRenderingContext2D, strokeColor: string) {
  const step = 108;
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.5;

  for (let y = -step; y < CANVAS_H + step; y += step) {
    for (let x = -step; x < CANVAS_W + step; x += step) {
      const cx = x + step / 2;
      const cy = y + step / 2;
      const rOuter = step * 0.44;
      const rInner = step * 0.16;

      ctx.beginPath();
      for (let k = 0; k < 8; k += 1) {
        const angle = (k * Math.PI) / 4;
        const r = k % 2 === 0 ? rOuter : rInner;
        const px = cx + Math.cos(angle) * r;
        const py = cy + Math.sin(angle) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, step * 0.08, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

async function loadPhotoElement(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawCoverImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement) {
  const scale = Math.max(CANVAS_W / img.width, CANVAS_H / img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  const dx = (CANVAS_W - drawW) / 2;
  const dy = (CANVAS_H - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

/**
 * Full-bleed 1080×1350 Spotify-Lyrics-style Audio Clip exporter:
 * - Zero play button or big waveform inside the exported video frame
 * - Faithful palette + background style (Solid / Gradient / Geometric / Grain / Photo with scrim)
 * - Top Surah tile + whisper-quiet 3-bar equalizer + lowercase duration
 * - Center-aligned multi-ayah Spotify-lyrics highlight synced to QF timestamps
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

  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const arabicFont = resolveFontFamily("--font-amiri", "serif");
  const urduFont = resolveFontFamily("--font-noto-nastaliq", "serif");
  const sansFont = resolveFontFamily("--font-plus-jakarta", "system-ui, sans-serif");

  const palette = getSharePalette(options.paletteId);
  const loadedPhoto =
    options.bgStyle === "photo" && options.photoObjectUrl
      ? await loadPhotoElement(options.photoObjectUrl)
      : null;

  // When a Photo is active, always use crisp white ink over the tonal dark scrim
  const usePhotoInk = Boolean(loadedPhoto);
  const primaryInk = usePhotoInk ? "#F8F5EE" : palette.textPrimary;
  const secondaryInk = usePhotoInk ? "rgba(248, 245, 238, 0.76)" : palette.textSecondary;
  const quietestInk = usePhotoInk ? "rgba(248, 245, 238, 0.44)" : palette.textQuietest;
  const tileBg = usePhotoInk ? "rgba(255, 255, 255, 0.16)" : palette.tileBg;
  const tileInk = usePhotoInk ? "#F8F5EE" : palette.tileText;
  const progTrack = usePhotoInk ? "rgba(255, 255, 255, 0.22)" : palette.progressTrack;
  const progFill = usePhotoInk ? "#F8F5EE" : palette.progressFill;

  const maxDurationCap =
    options.slides.length === 1
      ? MAX_SINGLE_AYAH_DURATION_MS
      : MAX_MULTI_AYAH_DURATION_MS;
  const startMs = options.slides[0].timestampFromMs;
  const rawEndMs = options.slides[options.slides.length - 1].timestampToMs;
  const clipDurationMs = Math.min(maxDurationCap, Math.max(1500, rawEndMs - startMs));
  const endMs = startMs + clipDurationMs;
  const durationSeconds = Math.round(clipDurationMs / 1000);

  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to initialize 2D canvas.");

  const grainPattern =
    options.bgStyle === "grain"
      ? ctx.createPattern(buildGrainTileCanvas(palette.isLight), "repeat")
      : null;

  const audio = new Audio();
  audio.crossOrigin = "anonymous";
  audio.preload = "auto";
  audio.src = options.proxyAudioUrl;

  await new Promise<void>((resolve, reject) => {
    const onReady = () => {
      cleanupListeners();
      resolve();
    };
    const onErr = () => {
      cleanupListeners();
      reject(new Error("Failed to load Quran audio stream for clip export."));
    };
    const cleanupListeners = () => {
      audio.removeEventListener("canplaythrough", onReady);
      audio.removeEventListener("canplay", onReady);
      audio.removeEventListener("error", onErr);
    };
    audio.addEventListener("canplaythrough", onReady, { once: true });
    audio.addEventListener("canplay", onReady, { once: true });
    audio.addEventListener("error", onErr, { once: true });
    audio.load();
  });

  audio.currentTime = startMs / 1000;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  if (audioCtx.state === "suspended") {
    await audioCtx.resume();
  }

  const sourceNode = audioCtx.createMediaElementSource(audio);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  const freqData = new Uint8Array(analyser.frequencyBinCount);
  const destNode = audioCtx.createMediaStreamDestination();

  sourceNode.connect(analyser);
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

  const cleanup = () => {
    stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
    audio.pause();
    audio.src = "";
    for (const track of combinedStream.getTracks()) {
      track.stop();
    }
    void audioCtx.close().catch(() => {});
  };

  const drawFrame = (nowMs: number, elapsedRatio: number) => {
    // 1. Full-Bleed Background (Solid / Gradient / Geometric / Grain / Photo + Scrim)
    if (loadedPhoto) {
      drawCoverImage(ctx, loadedPhoto);
      ctx.fillStyle = palette.scrimRgba;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    } else if (options.bgStyle === "gradient") {
      const grad = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
      grad.addColorStop(0, palette.gradStart);
      grad.addColorStop(1, palette.gradEnd);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    } else {
      ctx.fillStyle = palette.bgSolid;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      if (options.bgStyle === "geometric") {
        drawGeometricPattern(ctx, palette.patternStroke);
      } else if (options.bgStyle === "grain" && grainPattern) {
        ctx.fillStyle = grainPattern;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }
    }

    const padX = 88;

    // 2. Top Spotify Album-Art Lockup (Surah Tile + Title + Subtitle + 3-Bar Equalizer)
    const tileSize = 86;
    const headerY = 92;
    drawRoundedRect(ctx, padX, headerY, tileSize, tileSize, 22);
    ctx.fillStyle = tileBg;
    ctx.fill();

    ctx.direction = "ltr";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 32px ${sansFont}`;
    ctx.fillStyle = tileInk;
    ctx.fillText(String(options.surahNumber).padStart(2, "0"), padX + tileSize / 2, headerY + tileSize / 2 + 1);

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `600 31px ${sansFont}`;
    ctx.fillStyle = primaryInk;
    ctx.fillText(options.surahTitle, padX + tileSize + 24, headerY + 38);

    const shortReciter = options.reciterName ? options.reciterName.split(" ").slice(-1)[0] : "";
    const headerSub = shortReciter
      ? `${options.rangeLabel} · ${shortReciter}`
      : options.rangeLabel;
    ctx.font = `500 23px ${sansFont}`;
    ctx.fillStyle = secondaryInk;
    ctx.fillText(headerSub, padX + tileSize + 24, headerY + 72);

    // Top-right whisper-quiet 3-bar animated equalizer + lowercase ~Ns duration
    analyser.getByteFrequencyData(freqData);
    const eqRightX = CANVAS_W - padX;
    const eqBaseY = headerY + 54;
    ctx.fillStyle = primaryInk;
    for (let i = 0; i < 3; i += 1) {
      const binVal = freqData[i * 3 + 2] ?? 0;
      const energy =
        binVal > 10
          ? binVal / 255
          : 0.35 + 0.35 * Math.abs(Math.sin(elapsedRatio * 20 + i * 1.1));
      const h = 10 + energy * 24;
      const bx = eqRightX - 96 - (2 - i) * 11;
      drawRoundedRect(ctx, bx, eqBaseY - h, 6, h, 3);
      ctx.fill();
    }

    ctx.textAlign = "right";
    ctx.font = `500 24px ${sansFont}`;
    ctx.fillStyle = secondaryInk;
    ctx.fillText(`~${durationSeconds}s`, eqRightX, headerY + 52);

    // 3. Center-Aligned Spotify Lyrics Stage (Multi-Ayah Live Highlight)
    const activeSlide =
      options.slides.find((s) => nowMs >= s.timestampFromMs && nowMs < s.timestampToMs) ??
      options.slides[options.slides.length - 1];

    const slideCount = options.slides.length;
    const arabicMaxW = CANVAS_W - padX * 2;
    // Narrower ~74% measure for English translations so lines balance gracefully without stretching edge-to-edge
    const translationMaxW = options.isUrduTranslation
      ? CANVAS_W - padX * 2
      : Math.round(CANVAS_W * 0.74);
    const showArabic = options.contentLayout !== "translation-only";
    const showTranslation = options.contentLayout !== "arabic-only";

    const totalArLen = options.slides.reduce((acc, s) => acc + s.arabicText.length, 0);
    const totalTrLen = options.slides.reduce((acc, s) => acc + s.translationText.length, 0);
    const isVeryShortSingle = slideCount === 1 && totalArLen <= 25;
    const isVeryLong = totalArLen >= 180 || totalTrLen >= 320;
    const isMediumLong = !isVeryLong && (totalArLen >= 110 || totalTrLen >= 200);

    // Length-aware dynamic auto-scaling: bold 2:1 short scale, graceful compact 2:255 long scale
    const arabicFontSize = isVeryShortSingle
      ? options.contentLayout === "arabic-only"
        ? 116
        : 102
      : isVeryLong
      ? options.contentLayout === "arabic-only"
        ? 42
        : 34
      : isMediumLong
      ? options.contentLayout === "arabic-only"
        ? 54
        : 44
      : options.contentLayout === "arabic-only"
      ? slideCount === 1
        ? 88
        : slideCount === 2
        ? 58
        : 48
      : slideCount === 1
      ? 74
      : slideCount === 2
      ? 44
      : 38;
    const arabicLineH = Math.round(arabicFontSize * (isVeryLong ? 1.92 : 2.14));

    const trFontSize = isVeryLong
      ? options.contentLayout === "translation-only"
        ? 26
        : 22
      : isMediumLong
      ? options.contentLayout === "translation-only"
        ? 34
        : 27
      : options.contentLayout === "translation-only"
      ? slideCount === 1
        ? 50
        : slideCount === 2
        ? 36
        : 30
      : slideCount === 1
      ? 36
      : slideCount === 2
      ? 27
      : 24;
    // Urdu Nastaliq always >= 2.25x line-height so dots & harakaat never clip
    const trLineH = options.isUrduTranslation
      ? Math.round(trFontSize * (isVeryLong ? 2.25 : 2.38))
      : Math.round(trFontSize * (isVeryLong ? 1.44 : 1.56));

    const maxArabicLines = isVeryLong ? 9 : slideCount === 1 ? 4 : 2;
    const maxTrLines = isVeryLong ? 11 : slideCount === 1 ? 5 : slideCount === 2 ? 3 : 2;

    // Pre-measure total block height so the verses sit optically centered
    const slideBlocks = options.slides.map((slide) => {
      let aLines: string[] = [];
      let tLines: string[] = [];

      if (showArabic && slide.arabicText) {
        ctx.font = `400 ${arabicFontSize}px ${arabicFont}`;
        aLines = wrapLines(ctx, slide.arabicText, arabicMaxW, maxArabicLines);
      }
      if (showTranslation && slide.translationText) {
        ctx.font = options.isUrduTranslation
          ? `400 ${trFontSize}px ${urduFont}`
          : `500 ${trFontSize}px ${sansFont}`;
        tLines = options.isUrduTranslation
          ? wrapLines(ctx, slide.translationText, translationMaxW, maxTrLines)
          : wrapBalancedLines(ctx, slide.translationText, translationMaxW, maxTrLines);
      }

      // Generous breathing room between Arabic descenders/harakaat and paired translation
      const pairGap =
        aLines.length > 0 && tLines.length > 0
          ? slideCount === 1
            ? 44
            : slideCount === 2
            ? 28
            : 18
          : 0;
      const blockH = aLines.length * arabicLineH + pairGap + tLines.length * trLineH;

      return { slide, aLines, tLines, pairGap, blockH };
    });

    const slideGap = slideCount === 1 ? 0 : slideCount === 2 ? 44 : 30;
    const totalContentH =
      slideBlocks.reduce((acc, b) => acc + b.blockH, 0) +
      slideGap * Math.max(0, slideBlocks.length - 1);

    const stageTop = 232;
    const stageBottom = CANVAS_H - 216;
    let cursorY = stageTop + Math.max(16, (stageBottom - stageTop - totalContentH) / 2);

    for (const block of slideBlocks) {
      const isCurrent = block.slide.number === activeSlide.number;
      const slideAlpha = isCurrent ? 1 : 0.4;
      ctx.save();
      ctx.globalAlpha = slideAlpha;

      if (block.aLines.length > 0) {
        ctx.direction = "rtl";
        ctx.textAlign = "center";
        ctx.font = `400 ${arabicFontSize}px ${arabicFont}`;
        ctx.fillStyle = primaryInk;
        for (const line of block.aLines) {
          cursorY += arabicLineH * 0.74;
          ctx.fillText(line, CANVAS_W / 2, cursorY);
          cursorY += arabicLineH * 0.26;
        }
        cursorY += block.pairGap;
      }

      if (block.tLines.length > 0) {
        ctx.direction = options.isUrduTranslation ? "rtl" : "ltr";
        ctx.textAlign = "center";
        ctx.font = options.isUrduTranslation
          ? `400 ${trFontSize}px ${urduFont}`
          : `500 ${trFontSize}px ${sansFont}`;
        // Level 1 Arabic (1.0) vs Level 2 paired translation (0.84) for crisp hierarchy
        ctx.globalAlpha =
          options.contentLayout === "translation-only" ? slideAlpha : slideAlpha * 0.84;
        ctx.fillStyle =
          options.contentLayout === "translation-only" ? primaryInk : secondaryInk;
        for (const line of block.tLines) {
          cursorY += trLineH * 0.72;
          ctx.fillText(line, CANVAS_W / 2, cursorY);
          cursorY += trLineH * 0.28;
        }
      }

      ctx.restore();
      cursorY += slideGap;
    }

    // 4. Ultra-Thin Bottom Progress Line (NO <hr> divider)
    const progW = CANVAS_W - padX * 2;
    const progY = CANVAS_H - 148;
    drawRoundedRect(ctx, padX, progY, progW, 5, 2.5);
    ctx.fillStyle = progTrack;
    ctx.fill();

    drawRoundedRect(ctx, padX, progY, Math.max(12, progW * elapsedRatio), 5, 2.5);
    ctx.fillStyle = progFill;
    ctx.fill();

    // 5. Compact Single-Row Footer Lockup (left: Living Quran, right: translator credit, quietest: via Quran Foundation)
    ctx.direction = "ltr";
    ctx.textAlign = "left";
    ctx.font = `600 24px ${sansFont}`;
    ctx.fillStyle = primaryInk;
    ctx.globalAlpha = 0.86;
    ctx.fillText("Living Quran", padX, CANVAS_H - 96);
    ctx.globalAlpha = 1;

    if (showTranslation && options.translatorCredit) {
      ctx.textAlign = "right";
      ctx.font = `500 21px ${sansFont}`;
      ctx.fillStyle = secondaryInk;
      ctx.fillText(options.translatorCredit, CANVAS_W - padX, CANVAS_H - 96);
    }

    if (options.hasLiveQfData) {
      ctx.textAlign = "left";
      ctx.font = `400 18px ${sansFont}`;
      ctx.fillStyle = quietestInk;
      ctx.fillText("via Quran Foundation", padX, CANVAS_H - 64);
    }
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

    const tick = () => {
      if (stopped) return;
      const nowMs = audio.currentTime * 1000;
      const ratio = Math.max(0, Math.min(1, (nowMs - startMs) / clipDurationMs));
      drawFrame(nowMs, ratio);
      options.onProgress?.(Math.round(ratio * 100));

      if (nowMs >= endMs || audio.ended) {
        options.onProgress?.(100);
        if (recorder.state !== "inactive") recorder.stop();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    void audio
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
