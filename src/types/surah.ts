export type LanguageCode = "en" | "roman" | "ur";

export type EraTheme = "makki" | "madani";

export type DataProvider = "quran-foundation" | "alquran-cloud" | "unconfigured";

export type RomanSourceType =
  | "quran-foundation"
  | "transliteration-preview"
  | "local-seerah"
  | "unavailable";

export interface LocalizedText {
  en: string;
  roman: string;
  ur: string;
}

export interface PassageDigest {
  id: string;
  startAyah: number;
  endAyah: number;
  title: LocalizedText;
  moodSetting: LocalizedText;
  coreMessage: LocalizedText;
  reflectToday: LocalizedText;
  needsScholarReview: boolean;
}

export interface SeerahMetadata {
  id: number;
  slug: string;
  eraTheme: EraTheme;
  title: LocalizedText;
  arabicName: string;
  ayahCount: number;
  romanUrduLocal: Record<string, string>;
  passageDigests?: PassageDigest[];
  bismillahPlaceholder: string;
  storyCard: {
    needsScholarReview?: boolean;
    summary: LocalizedText;
  };
  hasCuratedSeerah?: boolean;
  ui: {
    closeLabel: LocalizedText;
    providerAttribution: string;
  };
}

export interface AyahTimestamp {
  verseKey: string;
  ayahNumber: number;
  timestampFrom: number;
  timestampTo: number;
  segments: number[][];
}

export interface ApiWordItem {
  id: number;
  position: number;
  textUthmani: string;
  textIndopak: string;
  transliteration: string;
  translation: string;
  translationLanguage?: string;
}

export interface ApiVerseItem {
  number: number;
  verseKey: string;
  textUthmani: string;
  textIndopakNastaleeq: string;
  pronunciation: string;
  words?: ApiWordItem[];
  translations: {
    en: string;
    ur: string;
    roman: string;
  };
  tafsirs: {
    en: string[];
    ur: string[];
  };
}

export interface ApiChapterInfo {
  shortText: string;
  paragraphs: string[];
  source: string;
  languageName: string;
}

export interface ApiAudioData {
  audioUrl: string;
  reciterId: number;
  reciterName: string;
  durationMs: number;
  timestamps: AyahTimestamp[];
}

export interface ApiCredits {
  provider: string;
  translations: {
    en: string | null;
    ur: string | null;
    roman: string | null;
    pronunciation: string | null;
  };
  reciter: string | null;
  tafsir: {
    en: string | null;
    ur: string | null;
    chapterInfoSource: string | null;
  };
}

export interface ApiPagination {
  currentPage: number;
  nextPage: number | null;
  totalPages: number;
  totalRecords: number;
  perPage: number;
}

export interface ApiErrorDiagnostic {
  step: "oauth2_token" | "content_api";
  status: number;
  errorCode?: string;
  scopeHint?: string;
  environment?: "production" | "prelive";
  endpoint?: string;
}

export interface SurahApiResponse {
  configured: boolean;
  provider?: DataProvider;
  isFallbackPreview?: boolean;
  fallbackNotice?: string;
  romanSource?: RomanSourceType;
  chapterId?: number;
  environment?: "production" | "prelive";
  cachedAt?: string;
  pagination?: ApiPagination;
  verses?: ApiVerseItem[];
  chapterInfo?: ApiChapterInfo | null;
  audio?: ApiAudioData | null;
  credits?: ApiCredits;
  error?: string;
  hint?: string;
  diagnostic?: ApiErrorDiagnostic;
}
