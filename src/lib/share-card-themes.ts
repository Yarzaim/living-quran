/**
 * Share Card Export Theme Palette (single file holding export hex colours).
 * Strictly 3 colours (Emerald, Indigo, Parchment) and 3 backgrounds (Solid, Gradient, Geometric).
 */

export type SharePaletteId = "emerald" | "indigo" | "parchment";

export type ShareBgStyle = "solid" | "gradient" | "geometric";

export interface SharePalette {
  id: SharePaletteId;
  label: string;
  isLight: boolean;
  bgSolid: string;
  gradStart: string;
  gradEnd: string;
  swatch: string;
  textPrimary: string;
  textSecondary: string;
  textQuietest: string;
  tileBg: string;
  tileText: string;
  accent: string;
  patternStroke: string;
  scrimRgba: string;
  progressTrack: string;
  progressFill: string;
}

export const SHARE_PALETTES: SharePalette[] = [
  {
    id: "emerald",
    label: "Emerald",
    isLight: false,
    bgSolid: "#0E5A46",
    gradStart: "#15735A",
    gradEnd: "#083A2D",
    swatch: "#0E5A46",
    textPrimary: "#F8F5EE",
    textSecondary: "rgba(248, 245, 238, 0.78)",
    textQuietest: "rgba(248, 245, 238, 0.48)",
    tileBg: "rgba(255, 255, 255, 0.14)",
    tileText: "#F8F5EE",
    accent: "#DDBB73",
    patternStroke: "rgba(255, 255, 255, 0.075)",
    scrimRgba: "rgba(7, 38, 29, 0.54)",
    progressTrack: "rgba(255, 255, 255, 0.22)",
    progressFill: "#F8F5EE",
  },
  {
    id: "indigo",
    label: "Indigo",
    isLight: false,
    bgSolid: "#1E2B4E",
    gradStart: "#2A3C6B",
    gradEnd: "#121B33",
    swatch: "#1E2B4E",
    textPrimary: "#F2F5FC",
    textSecondary: "rgba(242, 245, 252, 0.76)",
    textQuietest: "rgba(242, 245, 252, 0.46)",
    tileBg: "rgba(255, 255, 255, 0.14)",
    tileText: "#F2F5FC",
    accent: "#DDBB73",
    patternStroke: "rgba(255, 255, 255, 0.07)",
    scrimRgba: "rgba(13, 20, 38, 0.55)",
    progressTrack: "rgba(255, 255, 255, 0.22)",
    progressFill: "#F2F5FC",
  },
  {
    id: "parchment",
    label: "Parchment",
    isLight: true,
    bgSolid: "#F6F0E4",
    gradStart: "#FAF5EC",
    gradEnd: "#E9DEC9",
    swatch: "#F6F0E4",
    textPrimary: "#201A12",
    textSecondary: "#5E5243",
    textQuietest: "rgba(94, 82, 67, 0.65)",
    tileBg: "rgba(32, 26, 18, 0.09)",
    tileText: "#201A12",
    accent: "#855E1A",
    patternStroke: "rgba(32, 26, 18, 0.065)",
    scrimRgba: "rgba(26, 20, 14, 0.52)",
    progressTrack: "rgba(32, 26, 18, 0.18)",
    progressFill: "#201A12",
  },
];

export function getSharePalette(id: SharePaletteId): SharePalette {
  return SHARE_PALETTES.find((p) => p.id === id) ?? SHARE_PALETTES[0];
}

export function getDefaultPaletteForEra(era: "makki" | "madani"): SharePaletteId {
  return era === "madani" ? "emerald" : "indigo";
}

export function buildGeometricPatternDataUri(strokeColor: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><g fill="none" stroke="${strokeColor}" stroke-width="1"><path d="M36 4 L45 27 L68 36 L45 45 L36 68 L27 45 L4 36 L27 27 Z"/><rect x="15" y="15" width="42" height="42" transform="rotate(45 36 36)"/><circle cx="36" cy="36" r="6"/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
