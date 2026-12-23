import { QURAN_SURAH_MAP } from "@/data/quran-index";

export interface ParsedVerseReference {
  surahId: number;
  startAyah: number;
  endAyah?: number;
}

export interface SearchAliasResolution {
  directRef: ParsedVerseReference | null;
  directSurahId: number | null;
  expandedQuery: string;
  wasExpanded: boolean;
  aliasLabel?: string;
  /** Multilingual synonyms & root stems for local fallback matching (EN, UR, AR). */
  matchTokens: string[];
}

interface AliasEntry {
  terms: string[];
  directRef?: ParsedVerseReference;
  directSurahId?: number;
  expandedQuery?: string;
  matchTokens?: string[];
}

/**
 * Strips Arabic diacritics/harakaat and normalizes alef/ya/ta-marbuta forms
 * so local Arabic & Urdu substring matching works reliably without vocalization.
 */
export function stripArabicDiacritics(raw: string): string {
  return raw
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه");
}

const SEARCH_ALIASES: AliasEntry[] = [
  {
    terms: ["ayatul kursi", "ayat ul kursi", "ayat-ul-kursi", "kursi"],
    directRef: { surahId: 2, startAyah: 255 },
  },
  {
    terms: ["aakhri 2", "aakhiri 2", "last 2", "last 2 ayahs", "khawatim baqarah"],
    directRef: { surahId: 2, startAyah: 285, endAyah: 286 },
  },
  {
    terms: ["fatiha", "fatihah", "alhamd", "surah fatiha"],
    directSurahId: 1,
  },
  {
    terms: ["baqara", "baqarah", "surah baqarah"],
    directSurahId: 2,
  },
  {
    terms: ["yaseen", "yasin", "surah yaseen", "surah yasin"],
    directSurahId: 36,
  },
  {
    terms: ["mulk", "surah mulk"],
    directSurahId: 67,
  },
  {
    terms: ["kahf", "surah kahf"],
    directSurahId: 18,
  },
  {
    terms: ["duha", "ad-duha", "zuha"],
    directSurahId: 93,
  },
  {
    terms: ["sabr", "sabar", "patience", "patient", "steadfast", "صبر"],
    expandedQuery: "patience",
    matchTokens: [
      "patience",
      "patient",
      "steadfast",
      "steadfastness",
      "persever",
      "endurance",
      "صبر",
      "صابر",
      "اصبر",
      "اصطبر",
    ],
  },
  {
    terms: ["shukr", "shukar", "shukriya", "gratitude", "grateful", "thankful", "شکر"],
    expandedQuery: "gratitude",
    matchTokens: [
      "gratitude",
      "grateful",
      "thankful",
      "thanks",
      "شکر",
      "شكر",
      "شاكر",
      "اشكر",
    ],
  },
  {
    terms: [
      "tawbah",
      "tauba",
      "taubah",
      "maafi",
      "maghfirat",
      "istighfar",
      "forgiveness",
      "forgive",
      "توبہ",
      "مغفرت",
    ],
    expandedQuery: "forgiveness",
    matchTokens: [
      "forgiveness",
      "forgive",
      "forgiving",
      "repent",
      "pardon",
      "مغفرت",
      "بخش",
      "توبہ",
      "توبه",
      "غفور",
      "تواب",
      "غفر",
    ],
  },
  {
    terms: ["rahmah", "rehmat", "rehm", "raham", "mercy", "merciful", "رحمت"],
    expandedQuery: "mercy",
    matchTokens: [
      "mercy",
      "merciful",
      "compassion",
      "رحمت",
      "رحمه",
      "رحیم",
      "رحيم",
      "رحمان",
      "رحمن",
    ],
  },
  {
    terms: ["hidayat", "hidayah", "seedha rasta", "guidance", "guide", "ہدایت"],
    expandedQuery: "guidance",
    matchTokens: [
      "guidance",
      "guide",
      "guided",
      "straight path",
      "ہدایت",
      "ہدی",
      "هدي",
      "اهدنا",
      "صراط",
    ],
  },
  {
    terms: ["rizq", "rozi", "provision", "sustenance", "رزق"],
    expandedQuery: "provision",
    matchTokens: ["provision", "provide", "provided", "sustenance", "رزق", "روزی"],
  },
  {
    terms: ["khawf", "khauf", "dar", "fear", "خوف"],
    expandedQuery: "fear",
    matchTokens: ["fear", "afraid", "grief", "خوف", "ڈر"],
  },
  {
    terms: ["dua", "namaz", "salah", "salat", "prayer", "pray", "نماز", "دعا"],
    expandedQuery: "prayer",
    matchTokens: ["prayer", "pray", "call upon", "نماز", "دعا", "صلو", "صلا"],
  },
  {
    terms: ["bechaini", "anxiety", "sukoon", "itminan", "peace", "سکون"],
    expandedQuery: "peace",
    matchTokens: ["peace", "calm", "tranquil", "secure", "سکون", "اطمینان", "سلام"],
  },
];

/**
 * Parses flexible verse references:
 * - "2:255", "2.255", "2 255"
 * - ranges like "2:285-286" or "2:285–286"
 */
export function parseVerseReference(raw: string): ParsedVerseReference | null {
  const cleaned = raw.trim();
  const match = cleaned.match(/^(\d{1,3})\s*[:.\s]\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?$/);
  if (!match) return null;

  const surahId = Number.parseInt(match[1], 10);
  const startAyah = Number.parseInt(match[2], 10);
  const endAyahRaw = match[3] ? Number.parseInt(match[3], 10) : undefined;

  const meta = QURAN_SURAH_MAP[surahId];
  if (!meta) return null;
  if (startAyah < 1 || startAyah > meta.ayahCount) return null;

  const endAyah =
    endAyahRaw && endAyahRaw >= startAyah && endAyahRaw <= meta.ayahCount
      ? endAyahRaw
      : undefined;

  return { surahId, startAyah, endAyah };
}

export function resolveSearchQuery(raw: string): SearchAliasResolution {
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();

  const parsedRef = parseVerseReference(trimmed);
  if (parsedRef) {
    return {
      directRef: parsedRef,
      directSurahId: null,
      expandedQuery: trimmed,
      wasExpanded: false,
      matchTokens: [],
    };
  }

  for (const entry of SEARCH_ALIASES) {
    if (entry.terms.some((term) => lower === term)) {
      if (entry.directRef) {
        return {
          directRef: entry.directRef,
          directSurahId: null,
          expandedQuery: trimmed,
          wasExpanded: false,
          matchTokens: [],
        };
      }
      if (entry.directSurahId) {
        return {
          directRef: null,
          directSurahId: entry.directSurahId,
          expandedQuery: trimmed,
          wasExpanded: false,
          matchTokens: [],
        };
      }
      if (entry.expandedQuery) {
        const wasExpanded = lower !== entry.expandedQuery.toLowerCase();
        return {
          directRef: null,
          directSurahId: null,
          expandedQuery: entry.expandedQuery,
          wasExpanded,
          aliasLabel: wasExpanded ? entry.expandedQuery : undefined,
          matchTokens: entry.matchTokens ?? [entry.expandedQuery],
        };
      }
    }
  }

  return {
    directRef: null,
    directSurahId: null,
    expandedQuery: trimmed,
    wasExpanded: false,
    matchTokens: trimmed.length >= 2 ? [trimmed] : [],
  };
}
