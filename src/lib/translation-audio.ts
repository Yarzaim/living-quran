/**
 * Verified English & Urdu Spoken Translation Audio Catalog.
 * Every voice below was live-verified with HTTP 200 + Content-Type: audio/mpeg + non-zero bytes
 * on Surahs 1:1 (001001.mp3), 2:255 (002255.mp3), and 114:6 (114006.mp3).
 */

export type AudioPlaybackMode =
  | "arabic"
  | "arabic-en"
  | "arabic-ur"
  | "en"
  | "ur";

export interface TranslationAudioVoice {
  id: string;
  lang: "en" | "ur";
  label: string;
  narrator: string;
  sourceName: string;
  attributionNote: string;
  urlPatternSummary: string;
  bitrate: string;
  getAyahAudioUrl: (surahId: number, ayahNumber: number) => string;
}

export const ALLOWED_TRANSLATION_AUDIO_HOSTS = ["everyayah.com"] as const;

function pad3(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(3, "0");
}

function buildEveryAyahUrl(subfolder: string, surahId: number, ayahNumber: number): string {
  return `https://everyayah.com/data/${subfolder}/${pad3(surahId)}${pad3(ayahNumber)}.mp3`;
}

export const TRANSLATION_AUDIO_VOICES: TranslationAudioVoice[] = [
  {
    id: "en-ibrahim-walk",
    lang: "en",
    label: "Sahih International · Ibrahim Walk",
    narrator: "Ibrahim Walk",
    sourceName: "EveryAyah.com",
    attributionNote:
      "English translation audio (Sahih International, narrated by Ibrahim Walk) streamed via EveryAyah.com (public verse-by-verse archive).",
    urlPatternSummary:
      "https://everyayah.com/data/English/Sahih_Intnl_Ibrahim_Walk_192kbps/{SSS}{AAA}.mp3",
    bitrate: "192kbps",
    getAyahAudioUrl: (surahId, ayahNumber) =>
      buildEveryAyahUrl("English/Sahih_Intnl_Ibrahim_Walk_192kbps", surahId, ayahNumber),
  },
  {
    id: "ur-shamshad-khan",
    lang: "ur",
    label: "Shamshad Ali Khan (Urdu)",
    narrator: "Shamshad Ali Khan",
    sourceName: "EveryAyah.com",
    attributionNote:
      "Urdu translation audio (narrated by Shamshad Ali Khan) streamed via EveryAyah.com (public verse-by-verse archive).",
    urlPatternSummary:
      "https://everyayah.com/data/translations/urdu_shamshad_ali_khan_46kbps/{SSS}{AAA}.mp3",
    bitrate: "46kbps",
    getAyahAudioUrl: (surahId, ayahNumber) =>
      buildEveryAyahUrl("translations/urdu_shamshad_ali_khan_46kbps", surahId, ayahNumber),
  },
  {
    id: "ur-farhat-hashmi",
    lang: "ur",
    label: "Dr. Farhat Hashmi (Urdu Word-for-Word)",
    narrator: "Dr. Farhat Hashmi",
    sourceName: "EveryAyah.com",
    attributionNote:
      "Urdu word-for-word translation audio (Dr. Farhat Hashmi) streamed via EveryAyah.com (public verse-by-verse archive).",
    urlPatternSummary:
      "https://everyayah.com/data/translations/urdu_farhat_hashmi/{SSS}{AAA}.mp3",
    bitrate: "32kbps",
    getAyahAudioUrl: (surahId, ayahNumber) =>
      buildEveryAyahUrl("translations/urdu_farhat_hashmi", surahId, ayahNumber),
  },
];

export const DEFAULT_EN_VOICE_ID = "en-ibrahim-walk";
export const DEFAULT_UR_VOICE_ID = "ur-shamshad-khan";

export function getVoicesForLang(lang: "en" | "ur"): TranslationAudioVoice[] {
  return TRANSLATION_AUDIO_VOICES.filter((v) => v.lang === lang);
}

export function getTranslationVoiceById(
  lang: "en" | "ur",
  id?: string | null
): TranslationAudioVoice {
  const list = getVoicesForLang(lang);
  if (id) {
    const found = list.find((v) => v.id === id);
    if (found) return found;
  }
  return list[0];
}
