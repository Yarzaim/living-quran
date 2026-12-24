import type { PublicTranslationAudioSource } from "@/config/translation-audio-sources";

export type { PublicTranslationAudioSource };

export type AudioPlaybackMode =
  | "arabic"
  | "arabic-en"
  | "arabic-ur"
  | "en"
  | "ur";

export const DEFAULT_EN_VOICE_ID = "en-ibrahim-walk";
export const DEFAULT_UR_VOICE_ID = "ur-shamshad-khan";

function pad3(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(3, "0");
}

export function buildTranslationAyahAudioUrl(
  source: PublicTranslationAudioSource,
  surahId: number,
  ayahNumber: number
): string {
  return `https://${source.sourceHost}/data/${source.subfolder}/${pad3(surahId)}${pad3(ayahNumber)}.mp3`;
}

export function getVoicesForLang(
  sources: PublicTranslationAudioSource[],
  lang: "en" | "ur"
): PublicTranslationAudioSource[] {
  return sources.filter((s) => s.language === lang);
}

export function findActiveVoiceById(
  sources: PublicTranslationAudioSource[],
  lang: "en" | "ur",
  id?: string | null
): PublicTranslationAudioSource | null {
  const list = getVoicesForLang(sources, lang);
  if (list.length === 0) return null;
  if (id) {
    return list.find((v) => v.id === id) ?? null;
  }
  return list[0];
}

export function getShareAllowedVoiceForLang(
  sources: PublicTranslationAudioSource[],
  lang: "en" | "ur",
  preferredId?: string | null
): PublicTranslationAudioSource | null {
  const allowed = sources.filter((s) => s.language === lang && s.allowInShare);
  if (allowed.length === 0) return null;
  if (preferredId) {
    const exact = allowed.find((v) => v.id === preferredId);
    if (exact) return exact;
  }
  return allowed[0];
}
