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

export interface ShareCardFrameOptions {
  slides: ClipAyahSlide[];
  contentLayout: ShareContentLayout;
  isUrduTranslation: boolean;
  paletteId: SharePaletteId;
  bgStyle: ShareBgStyle;
  surahNumber: number;
  surahTitle: string;
  rangeLabel: string;
  translatorCredit?: string | null;
  translationAudioCredit?: string | null;
  reciterName?: string | null;
  hasLiveQfData: boolean;
  isVideoFrame: boolean;
  activeAyahNumber?: number;
  elapsedRatio?: number;
  eqLevels?: [number, number, number];
}

export interface ShareCardFonts {
  arabicFont: string;
  urduFont: string;
  sansFont: string;
}

export interface ShareCardSlideBlock {
  slide: ClipAyahSlide;
  aLines: string[];
  tLines: string[];
  pairGap: number;
  blockH: number;
}

export interface ShareCardLayoutResult {
  fits: boolean;
  reason?: "too-long";
  arabicFontSize: number;
  arabicLineH: number;
  trFontSize: number;
  trLineH: number;
  slideGap: number;
  totalContentH: number;
  stageTop: number;
  stageBottom: number;
  stageHeight: number;
  slideBlocks: ShareCardSlideBlock[];
}

export const SHARE_CANVAS_W = 1080;
export const SHARE_CANVAS_H = 1350;

const PAD_X = 88;
const MIN_ARABIC_FONT = 32;
const MIN_EN_FONT = 22;
const MIN_UR_FONT = 22;

function resolveFontFamily(cssVarName: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(cssVarName).trim();
  return val ? `${val}, ${fallback}` : fallback;
}

function primaryFamilyName(fontStack: string): string {
  return fontStack.split(",")[0]?.trim() || fontStack;
}

export function getShareCardFonts(): ShareCardFonts {
  return {
    arabicFont: resolveFontFamily("--font-amiri", "serif"),
    urduFont: resolveFontFamily("--font-noto-nastaliq", "serif"),
    sansFont: resolveFontFamily("--font-plus-jakarta", "system-ui, sans-serif"),
  };
}

/**
 * Ensures Amiri, Noto Nastaliq Urdu, and Plus Jakarta Sans are loaded before Canvas 2D draws.
 */
export async function ensureShareCardFontsLoaded(): Promise<ShareCardFonts> {
  const fonts = getShareCardFonts();
  if (typeof document === "undefined" || !document.fonts) {
    return fonts;
  }

  await document.fonts.ready;

  const ar = primaryFamilyName(fonts.arabicFont);
  const ur = primaryFamilyName(fonts.urduFont);
  const sans = primaryFamilyName(fonts.sansFont);

  await Promise.allSettled([
    document.fonts.load(`400 48px ${ar}`, "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ"),
    document.fonts.load(`400 32px ${ur}`, "شروع اللہ کے نام سے جو بڑا مہربان نہایت رحم والا ہے"),
    document.fonts.load(`600 32px ${sans}`, "Living Quran Surah Al-Baqarah"),
    document.fonts.load(`500 24px ${sans}`, "via Quran Foundation"),
    document.fonts.load(`700 32px ${sans}`, "0123456789"),
  ]);

  await document.fonts.ready;
  return fonts;
}

/**
 * Wraps ALL words cleanly without ever dropping or truncating text.
 */
function wrapAllLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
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
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Balances shorter multi-line English translations (like CSS text-wrap: balance)
 * so single words don't sit alone as orphans, while never dropping any word.
 */
function wrapBalancedAllLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const initial = wrapAllLines(ctx, text, maxWidth);
  if (initial.length <= 1 || initial.length > 6) return initial;

  const targetCount = initial.length;
  let lo = maxWidth * 0.56;
  let hi = maxWidth;
  let best = initial;

  for (let iter = 0; iter < 7; iter += 1) {
    const mid = (lo + hi) / 2;
    const candidate = wrapAllLines(ctx, text, mid);
    if (candidate.length <= targetCount) {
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

function drawGeometricPattern(ctx: CanvasRenderingContext2D, strokeColor: string) {
  const step = 108;
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.5;

  for (let y = -step; y < SHARE_CANVAS_H + step; y += step) {
    for (let x = -step; x < SHARE_CANVAS_W + step; x += step) {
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

/**
 * Deterministic readability & overflow solver for 1080×1350 share cards.
 * Never truncates words and never shrinks below legible minimum sizes.
 */
export function computeShareCardLayout(
  ctx: CanvasRenderingContext2D,
  options: Pick<
    ShareCardFrameOptions,
    "slides" | "contentLayout" | "isUrduTranslation" | "isVideoFrame"
  >,
  fonts: ShareCardFonts
): ShareCardLayoutResult {
  const slideCount = options.slides.length;
  const showArabic = options.contentLayout !== "translation-only";
  const showTranslation = options.contentLayout !== "arabic-only";

  const stageTop = 224;
  const stageBottom = options.isVideoFrame ? SHARE_CANVAS_H - 186 : SHARE_CANVAS_H - 154;
  const stageHeight = stageBottom - stageTop;

  const arabicMaxW = SHARE_CANVAS_W - PAD_X * 2;
  const translationMaxW = options.isUrduTranslation
    ? SHARE_CANVAS_W - PAD_X * 2
    : Math.round(SHARE_CANVAS_W * 0.78);

  const totalArLen = options.slides.reduce((acc, s) => acc + s.arabicText.length, 0);
  const totalTrLen = options.slides.reduce((acc, s) => acc + s.translationText.length, 0);
  const isVeryShortSingle = slideCount === 1 && totalArLen <= 25 && totalTrLen <= 60;

  let arabicFontSize = isVeryShortSingle
    ? options.contentLayout === "arabic-only"
      ? 112
      : 98
    : options.contentLayout === "arabic-only"
    ? slideCount === 1
      ? 84
      : slideCount === 2
      ? 58
      : 48
    : slideCount === 1
    ? 70
    : slideCount === 2
    ? 48
    : 40;

  let trFontSize =
    options.contentLayout === "translation-only"
      ? slideCount === 1
        ? options.isUrduTranslation
          ? 42
          : 48
        : slideCount === 2
        ? 36
        : 30
      : slideCount === 1
      ? options.isUrduTranslation
        ? 34
        : 36
      : slideCount === 2
      ? 28
      : 24;

  const minTrFont = options.isUrduTranslation ? MIN_UR_FONT : MIN_EN_FONT;

  const measureAt = (arSize: number, trSize: number) => {
    const isDense = arSize <= 40 || trSize <= 26;
    const arabicLineH = Math.round(arSize * (isDense ? 1.88 : 2.12));
    // Urdu Nastaliq always >= 2.2x so dots and harakaat never clip
    const trLineH = options.isUrduTranslation
      ? Math.round(trSize * (isDense ? 2.22 : 2.38))
      : Math.round(trSize * (isDense ? 1.44 : 1.54));

    const slideGap = slideCount === 1 ? 0 : isDense ? 26 : slideCount === 2 ? 42 : 30;

    const slideBlocks: ShareCardSlideBlock[] = options.slides.map((slide) => {
      let aLines: string[] = [];
      let tLines: string[] = [];

      if (showArabic && slide.arabicText) {
        ctx.font = `400 ${arSize}px ${fonts.arabicFont}`;
        aLines = wrapAllLines(ctx, slide.arabicText, arabicMaxW);
      }

      if (showTranslation && slide.translationText) {
        ctx.font = options.isUrduTranslation
          ? `400 ${trSize}px ${fonts.urduFont}`
          : `500 ${trSize}px ${fonts.sansFont}`;
        tLines = options.isUrduTranslation
          ? wrapAllLines(ctx, slide.translationText, translationMaxW)
          : wrapBalancedAllLines(ctx, slide.translationText, translationMaxW);
      }

      const pairGap =
        aLines.length > 0 && tLines.length > 0
          ? isDense
            ? 24
            : slideCount === 1
            ? 42
            : slideCount === 2
            ? 28
            : 20
          : 0;

      const blockH = aLines.length * arabicLineH + pairGap + tLines.length * trLineH;
      return { slide, aLines, tLines, pairGap, blockH };
    });

    const totalContentH =
      slideBlocks.reduce((acc, b) => acc + b.blockH, 0) +
      slideGap * Math.max(0, slideBlocks.length - 1);

    return { arabicLineH, trLineH, slideGap, slideBlocks, totalContentH };
  };

  let measured = measureAt(arabicFontSize, trFontSize);

  // Step down smoothly until content fits cleanly inside [stageTop, stageBottom]
  while (measured.totalContentH > stageHeight) {
    const canShrinkAr = showArabic && arabicFontSize > MIN_ARABIC_FONT;
    const canShrinkTr = showTranslation && trFontSize > minTrFont;
    if (!canShrinkAr && !canShrinkTr) break;

    if (canShrinkAr) {
      arabicFontSize = Math.max(MIN_ARABIC_FONT, arabicFontSize - 2);
    }
    if (canShrinkTr) {
      trFontSize = Math.max(minTrFont, trFontSize - 2);
    }
    measured = measureAt(arabicFontSize, trFontSize);
  }

  const fits = measured.totalContentH <= stageHeight;
  return {
    fits,
    reason: fits ? undefined : "too-long",
    arabicFontSize,
    arabicLineH: measured.arabicLineH,
    trFontSize,
    trLineH: measured.trLineH,
    slideGap: measured.slideGap,
    totalContentH: measured.totalContentH,
    stageTop,
    stageBottom,
    stageHeight,
    slideBlocks: measured.slideBlocks,
  };
}

let cachedMeasureCanvas: HTMLCanvasElement | null = null;

/**
 * Synchronous fit check for the UI so ShareCardSheet can warn before export
 * whenever an ayah (such as 2:282) is too long to stay readable on a 1080×1350 card.
 */
export function measureShareCardFit(
  options: Pick<
    ShareCardFrameOptions,
    "slides" | "contentLayout" | "isUrduTranslation" | "isVideoFrame"
  >
): ShareCardLayoutResult {
  if (typeof document === "undefined") {
    return {
      fits: true,
      arabicFontSize: 64,
      arabicLineH: 128,
      trFontSize: 32,
      trLineH: 50,
      slideGap: 0,
      totalContentH: 0,
      stageTop: 224,
      stageBottom: SHARE_CANVAS_H - 154,
      stageHeight: SHARE_CANVAS_H - 378,
      slideBlocks: [],
    };
  }
  if (!cachedMeasureCanvas) {
    cachedMeasureCanvas = document.createElement("canvas");
    cachedMeasureCanvas.width = SHARE_CANVAS_W;
    cachedMeasureCanvas.height = SHARE_CANVAS_H;
  }
  const ctx = cachedMeasureCanvas.getContext("2d");
  if (!ctx) {
    return {
      fits: true,
      arabicFontSize: 64,
      arabicLineH: 128,
      trFontSize: 32,
      trLineH: 50,
      slideGap: 0,
      totalContentH: 0,
      stageTop: 224,
      stageBottom: SHARE_CANVAS_H - 154,
      stageHeight: SHARE_CANVAS_H - 378,
      slideBlocks: [],
    };
  }
  return computeShareCardLayout(ctx, options, getShareCardFonts());
}

/**
 * Renders a single 1080×1350 share card frame onto a 2D canvas.
 * Used identically for both PNG Image export and MP4/WebM Video export.
 * - Full surah title (never truncated)
 * - No "~6s" duration label in video frames
 * - Single-line "Living Quran" and "via Quran Foundation"
 * - Translator name shown whenever a translation is rendered
 */
export function renderShareCardFrame(
  ctx: CanvasRenderingContext2D,
  options: ShareCardFrameOptions,
  fonts: ShareCardFonts,
  precomputedLayout?: ShareCardLayoutResult
): void {
  const palette = getSharePalette(options.paletteId);
  const primaryInk = palette.textPrimary;
  const secondaryInk = palette.textSecondary;
  const quietestInk = palette.textQuietest;
  const tileBg = palette.tileBg;
  const tileInk = palette.tileText;
  const progTrack = palette.progressTrack;
  const progFill = palette.progressFill;

  // 1. Full-Bleed Background (Solid / Gradient / Geometric)
  if (options.bgStyle === "gradient") {
    const grad = ctx.createLinearGradient(0, 0, SHARE_CANVAS_W, SHARE_CANVAS_H);
    grad.addColorStop(0, palette.gradStart);
    grad.addColorStop(1, palette.gradEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, SHARE_CANVAS_W, SHARE_CANVAS_H);
  } else {
    ctx.fillStyle = palette.bgSolid;
    ctx.fillRect(0, 0, SHARE_CANVAS_W, SHARE_CANVAS_H);

    if (options.bgStyle === "geometric") {
      drawGeometricPattern(ctx, palette.patternStroke);
    }
  }

  // 2. Top Header Lockup (Surah Number Tile + Full Surah Title + Subtitle)
  const tileSize = 86;
  const headerY = 92;
  drawRoundedRect(ctx, PAD_X, headerY, tileSize, tileSize, 22);
  ctx.fillStyle = tileBg;
  ctx.fill();

  ctx.direction = "ltr";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 32px ${fonts.sansFont}`;
  ctx.fillStyle = tileInk;
  ctx.fillText(
    String(options.surahNumber).padStart(2, "0"),
    PAD_X + tileSize / 2,
    headerY + tileSize / 2 + 1
  );

  // Full surah title — never truncated (gently scale down only if very wide)
  const titleX = PAD_X + tileSize + 24;
  const eqReserveW = options.isVideoFrame ? 56 : 0;
  const maxTitleW = SHARE_CANVAS_W - PAD_X - eqReserveW - titleX;
  let titleFontSize = 31;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 ${titleFontSize}px ${fonts.sansFont}`;
  while (titleFontSize > 22 && ctx.measureText(options.surahTitle).width > maxTitleW) {
    titleFontSize -= 1;
    ctx.font = `600 ${titleFontSize}px ${fonts.sansFont}`;
  }
  ctx.fillStyle = primaryInk;
  ctx.fillText(options.surahTitle, titleX, headerY + 38);

  const fullReciter =
    options.isVideoFrame && options.reciterName ? options.reciterName.trim() : "";
  const headerSub = fullReciter
    ? `${options.rangeLabel} · ${fullReciter}`
    : options.rangeLabel;
  let subFontSize = 23;
  ctx.font = `500 ${subFontSize}px ${fonts.sansFont}`;
  while (subFontSize > 17 && ctx.measureText(headerSub).width > maxTitleW) {
    subFontSize -= 1;
    ctx.font = `500 ${subFontSize}px ${fonts.sansFont}`;
  }
  ctx.fillStyle = secondaryInk;
  ctx.fillText(headerSub, titleX, headerY + 72);

  // Top-right 3-bar equalizer ONLY for video frames (NO "~6s" duration text!)
  if (options.isVideoFrame) {
    const eqRightX = SHARE_CANVAS_W - PAD_X;
    const eqBaseY = headerY + 54;
    const levels = options.eqLevels ?? [0.55, 0.85, 0.45];
    ctx.fillStyle = primaryInk;
    for (let i = 0; i < 3; i += 1) {
      const energy = levels[i] ?? 0.5;
      const h = 10 + energy * 24;
      const bx = eqRightX - 6 - (2 - i) * 12;
      drawRoundedRect(ctx, bx, eqBaseY - h, 6, h, 3);
      ctx.fill();
    }
  }

  // 3. Center Verse Stage
  const layout = precomputedLayout ?? computeShareCardLayout(ctx, options, fonts);
  const showTranslation = options.contentLayout !== "arabic-only";
  const elapsedRatio = Math.max(0, Math.min(1, options.elapsedRatio ?? 0));

  let cursorY =
    layout.stageTop +
    Math.max(0, (layout.stageHeight - layout.totalContentH) / 2);

  for (const block of layout.slideBlocks) {
    const isCurrent =
      !options.isVideoFrame ||
      options.activeAyahNumber === undefined ||
      block.slide.number === options.activeAyahNumber;
    const slideAlpha = isCurrent ? 1 : 0.4;

    ctx.save();
    ctx.globalAlpha = slideAlpha;

    if (block.aLines.length > 0) {
      ctx.direction = "rtl";
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.font = `400 ${layout.arabicFontSize}px ${fonts.arabicFont}`;
      ctx.fillStyle = primaryInk;
      for (const line of block.aLines) {
        cursorY += layout.arabicLineH * 0.74;
        ctx.fillText(line, SHARE_CANVAS_W / 2, cursorY);
        cursorY += layout.arabicLineH * 0.26;
      }
      cursorY += block.pairGap;
    }

    if (block.tLines.length > 0) {
      ctx.direction = options.isUrduTranslation ? "rtl" : "ltr";
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.font = options.isUrduTranslation
        ? `400 ${layout.trFontSize}px ${fonts.urduFont}`
        : `500 ${layout.trFontSize}px ${fonts.sansFont}`;
      ctx.globalAlpha =
        options.contentLayout === "translation-only" ? slideAlpha : slideAlpha * 0.84;
      ctx.fillStyle =
        options.contentLayout === "translation-only" ? primaryInk : secondaryInk;
      for (const line of block.tLines) {
        cursorY += layout.trLineH * 0.72;
        ctx.fillText(line, SHARE_CANVAS_W / 2, cursorY);
        cursorY += layout.trLineH * 0.28;
      }
    }

    ctx.restore();
    cursorY += layout.slideGap;
  }

  // 4. Thin Bottom Progress Line (Video frames only)
  if (options.isVideoFrame) {
    const progW = SHARE_CANVAS_W - PAD_X * 2;
    const progY = SHARE_CANVAS_H - 148;
    drawRoundedRect(ctx, PAD_X, progY, progW, 5, 2.5);
    ctx.fillStyle = progTrack;
    ctx.fill();

    drawRoundedRect(ctx, PAD_X, progY, Math.max(12, progW * elapsedRatio), 5, 2.5);
    ctx.fillStyle = progFill;
    ctx.fill();
  }

  // 5. Compact Single-Line Footer Lockup
  // Left: "Living Quran" (line 1) + "via Quran Foundation" (line 2) — always single lines
  // Right: Translator credit whenever a translation is shown
  ctx.direction = "ltr";
  ctx.textBaseline = "alphabetic";

  ctx.textAlign = "left";
  ctx.font = `600 24px ${fonts.sansFont}`;
  ctx.fillStyle = primaryInk;
  ctx.globalAlpha = 0.88;
  const brandLabel = "Living Quran";
  const brandW = ctx.measureText(brandLabel).width;
  ctx.fillText(brandLabel, PAD_X, SHARE_CANVAS_H - 96);
  ctx.globalAlpha = 1;

  if (showTranslation && options.translatorCredit) {
    const maxCreditW = SHARE_CANVAS_W - PAD_X * 2 - brandW - 32;
    let creditSize = 21;
    ctx.textAlign = "right";
    ctx.font = `500 ${creditSize}px ${fonts.sansFont}`;
    while (creditSize > 16 && ctx.measureText(options.translatorCredit).width > maxCreditW) {
      creditSize -= 1;
      ctx.font = `500 ${creditSize}px ${fonts.sansFont}`;
    }
    ctx.fillStyle = secondaryInk;
    ctx.fillText(options.translatorCredit, SHARE_CANVAS_W - PAD_X, SHARE_CANVAS_H - 96);
  }

  if (options.hasLiveQfData) {
    ctx.textAlign = "left";
    ctx.font = `400 18px ${fonts.sansFont}`;
    ctx.fillStyle = quietestInk;
    ctx.fillText("via Quran Foundation", PAD_X, SHARE_CANVAS_H - 64);
  }

  // Bottom-right line 2: Spoken translation audio credit (reader, translator, everyayah.com) — never truncated
  if (options.isVideoFrame && options.translationAudioCredit) {
    ctx.font = `400 18px ${fonts.sansFont}`;
    const qfLeftW = options.hasLiveQfData
      ? ctx.measureText("via Quran Foundation").width
      : 0;
    const maxAudioCreditW = SHARE_CANVAS_W - PAD_X * 2 - qfLeftW - 28;
    let audioCreditSize = 18;
    ctx.textAlign = "right";
    ctx.font = `400 ${audioCreditSize}px ${fonts.sansFont}`;
    while (
      audioCreditSize > 13 &&
      ctx.measureText(options.translationAudioCredit).width > maxAudioCreditW
    ) {
      audioCreditSize -= 1;
      ctx.font = `400 ${audioCreditSize}px ${fonts.sansFont}`;
    }
    ctx.fillStyle = secondaryInk;
    ctx.fillText(options.translationAudioCredit, SHARE_CANVAS_W - PAD_X, SHARE_CANVAS_H - 64);
  }
}

/**
 * Exports a crisp 1080×1350 PNG matching the video export's exact design and fonts.
 * Waits for fonts to load before rendering. Refuses to export if ayah is too long to stay readable.
 */
export async function exportShareCardImage(
  options: Omit<ShareCardFrameOptions, "isVideoFrame" | "activeAyahNumber" | "elapsedRatio" | "eqLevels">
): Promise<{ blob: Blob; width: number; height: number }> {
  if (options.slides.length === 0) {
    throw new Error("No ayahs selected.");
  }

  const fonts = await ensureShareCardFontsLoaded();

  const canvas = document.createElement("canvas");
  canvas.width = SHARE_CANVAS_W;
  canvas.height = SHARE_CANVAS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to initialize 2D canvas.");
  }

  const frameOpts: ShareCardFrameOptions = {
    ...options,
    isVideoFrame: false,
  };

  const layout = computeShareCardLayout(ctx, frameOpts, fonts);
  if (!layout.fits) {
    throw new Error("TOO_LONG");
  }

  renderShareCardFrame(ctx, frameOpts, fonts, layout);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error("Could not encode PNG image."));
      },
      "image/png",
      1
    );
  });

  return { blob, width: SHARE_CANVAS_W, height: SHARE_CANVAS_H };
}
