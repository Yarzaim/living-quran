export type SharePaletteId =
  | "emerald"
  | "terracotta"
  | "indigo"
  | "plum"
  | "charcoal"
  | "parchment";

export type ShareBgStyle = "solid" | "gradient" | "geometric" | "grain" | "photo";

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
    textSecondary: "rgba(248, 245, 238, 0.72)",
    textQuietest: "rgba(248, 245, 238, 0.42)",
    tileBg: "rgba(255, 255, 255, 0.14)",
    tileText: "#F8F5EE",
    accent: "#F2D492",
    patternStroke: "rgba(255, 255, 255, 0.075)",
    scrimRgba: "rgba(7, 38, 29, 0.54)",
    progressTrack: "rgba(255, 255, 255, 0.2)",
    progressFill: "#F8F5EE",
  },
  {
    id: "terracotta",
    label: "Terracotta",
    isLight: false,
    bgSolid: "#9A4A2E",
    gradStart: "#B55A3A",
    gradEnd: "#6B301B",
    swatch: "#9A4A2E",
    textPrimary: "#FBF5EC",
    textSecondary: "rgba(251, 245, 236, 0.74)",
    textQuietest: "rgba(251, 245, 236, 0.44)",
    tileBg: "rgba(255, 255, 255, 0.15)",
    tileText: "#FBF5EC",
    accent: "#F8DFB1",
    patternStroke: "rgba(255, 255, 255, 0.08)",
    scrimRgba: "rgba(56, 24, 13, 0.54)",
    progressTrack: "rgba(255, 255, 255, 0.22)",
    progressFill: "#FBF5EC",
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
    textSecondary: "rgba(242, 245, 252, 0.7)",
    textQuietest: "rgba(242, 245, 252, 0.4)",
    tileBg: "rgba(255, 255, 255, 0.14)",
    tileText: "#F2F5FC",
    accent: "#EBC882",
    patternStroke: "rgba(255, 255, 255, 0.07)",
    scrimRgba: "rgba(13, 20, 38, 0.55)",
    progressTrack: "rgba(255, 255, 255, 0.2)",
    progressFill: "#F2F5FC",
  },
  {
    id: "plum",
    label: "Plum",
    isLight: false,
    bgSolid: "#4A2545",
    gradStart: "#62325C",
    gradEnd: "#2E152B",
    swatch: "#4A2545",
    textPrimary: "#FBF3F8",
    textSecondary: "rgba(251, 243, 248, 0.72)",
    textQuietest: "rgba(251, 243, 248, 0.42)",
    tileBg: "rgba(255, 255, 255, 0.14)",
    tileText: "#FBF3F8",
    accent: "#F3D293",
    patternStroke: "rgba(255, 255, 255, 0.075)",
    scrimRgba: "rgba(38, 17, 35, 0.55)",
    progressTrack: "rgba(255, 255, 255, 0.2)",
    progressFill: "#FBF3F8",
  },
  {
    id: "charcoal",
    label: "Charcoal",
    isLight: false,
    bgSolid: "#1B1C1F",
    gradStart: "#27292E",
    gradEnd: "#111215",
    swatch: "#1B1C1F",
    textPrimary: "#F6F4EF",
    textSecondary: "rgba(246, 244, 239, 0.68)",
    textQuietest: "rgba(246, 244, 239, 0.38)",
    tileBg: "rgba(255, 255, 255, 0.1)",
    tileText: "#F2D492",
    accent: "#EBC882",
    patternStroke: "rgba(235, 200, 130, 0.075)",
    scrimRgba: "rgba(14, 15, 18, 0.56)",
    progressTrack: "rgba(255, 255, 255, 0.18)",
    progressFill: "#EBC882",
  },
  {
    id: "parchment",
    label: "Parchment",
    isLight: true,
    bgSolid: "#F3EBDC",
    gradStart: "#FAF4E8",
    gradEnd: "#E5D7BF",
    swatch: "#F3EBDC",
    textPrimary: "#231C14",
    textSecondary: "#6E5B45",
    textQuietest: "rgba(110, 91, 69, 0.56)",
    tileBg: "rgba(35, 28, 20, 0.09)",
    tileText: "#231C14",
    accent: "#7C5618",
    patternStroke: "rgba(35, 28, 20, 0.065)",
    scrimRgba: "rgba(26, 20, 14, 0.52)",
    progressTrack: "rgba(35, 28, 20, 0.16)",
    progressFill: "#231C14",
  },
];

export function getSharePalette(id: SharePaletteId): SharePalette {
  return SHARE_PALETTES.find((p) => p.id === id) ?? SHARE_PALETTES[0];
}

export function getDefaultPaletteForEra(era: "makki" | "madani"): SharePaletteId {
  return era === "madani" ? "emerald" : "terracotta";
}

/**
 * Generates an inline SVG data URI for the subtle 8-point Islamic geometric lattice overlay.
 */
export function buildGeometricPatternDataUri(strokeColor: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><g fill="none" stroke="${strokeColor}" stroke-width="1"><path d="M36 4 L45 27 L68 36 L45 45 L36 68 L27 45 L4 36 L27 27 Z"/><rect x="15" y="15" width="42" height="42" transform="rotate(45 36 36)"/><circle cx="36" cy="36" r="6"/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/**
 * Generates a fine matte film/paper grain SVG data URI (5–6% subtle opacity).
 */
export function buildGrainDataUri(isLight: boolean): string {
  const opacity = isLight ? "0.055" : "0.065";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch"/></filter><rect width="140" height="140" filter="url(#n)" opacity="${opacity}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
