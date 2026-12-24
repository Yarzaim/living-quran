import seerah1Json from "./seerah-1.json";
import seerah2Json from "./seerah-2.json";
import seerah93Json from "./seerah-93.json";
import { QURAN_SURAH_INDEX, QURAN_SURAH_MAP } from "./quran-index";
import type { PassageDigest, SeerahMetadata } from "@/types/surah";

export type SupportedSurahId = number;

export const DEFAULT_SURAH_ID = 1;

export const CURATED_SEERAH_BY_ID: Record<number, SeerahMetadata> = {
  1: { ...(seerah1Json as SeerahMetadata), hasCuratedSeerah: true },
  2: { ...(seerah2Json as SeerahMetadata), hasCuratedSeerah: true },
  93: { ...(seerah93Json as SeerahMetadata), hasCuratedSeerah: true },
};

export function isValidSurahId(id: number): boolean {
  return Number.isInteger(id) && id >= 1 && id <= 114;
}

export function findPassageDigest(
  surahId: number,
  ayahNumber: number
): PassageDigest | null {
  const curated = CURATED_SEERAH_BY_ID[surahId];
  if (!curated?.passageDigests || curated.passageDigests.length === 0) return null;
  return (
    curated.passageDigests.find(
      (p) => ayahNumber >= p.startAyah && ayahNumber <= p.endAyah
    ) ?? null
  );
}

const genericCache = new Map<number, SeerahMetadata>();

/**
 * Returns curated Seerah metadata for Surahs 1, 2, 93, or builds a clean,
 * honest generic SeerahMetadata object from QURAN_SURAH_INDEX for any Surah 1..114
 * (zero fabricated historical claims).
 */
export function getSeerahForSurah(surahId: number): SeerahMetadata {
  const safeId = isValidSurahId(surahId) ? surahId : DEFAULT_SURAH_ID;
  const curated = CURATED_SEERAH_BY_ID[safeId];
  if (curated) return curated;

  const cached = genericCache.get(safeId);
  if (cached) return cached;

  const meta = QURAN_SURAH_MAP[safeId] ?? QURAN_SURAH_INDEX[0];
  const fullTitleEn = `Surah ${meta.name}`;
  const fullArabic = `سورة ${meta.arabicName}`;
  const fullUrdu = meta.urduName;

  const built: SeerahMetadata = {
    id: meta.id,
    slug: meta.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    eraTheme: meta.era,
    hasCuratedSeerah: false,
    title: {
      en: fullTitleEn,
      roman: fullTitleEn,
      ur: fullUrdu,
    },
    arabicName: fullArabic,
    ayahCount: meta.ayahCount,
    romanUrduLocal: {},
    bismillahPlaceholder: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
    storyCard: {
      needsScholarReview: false,
      summary: {
        en: `A short reading note is not yet available for ${fullTitleEn}. Open Tafsir for chapter commentary.`,
        roman: `${fullTitleEn} ka mukhtasar taaruf abhi dastyab nahi. Tafseeli tafsir ke liye Tafsir tab dekhein.`,
        ur: `${fullUrdu} کا مختصر تعارف ابھی دستیاب نہیں۔ تفصیلی تفسیر کے لیے تفسیر ٹیب ملاحظہ کریں۔`,
      },
    },
    ui: {
      closeLabel: { en: "Close", roman: "Band karein", ur: "بند کریں" },
      providerAttribution: "Quran data provided by Quran Foundation.",
    },
  };

  genericCache.set(safeId, built);
  return built;
}
