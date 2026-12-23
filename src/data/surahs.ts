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

// Backwards-compatible alias
export const SEERAH_BY_ID = CURATED_SEERAH_BY_ID;

export function isValidSurahId(id: number): boolean {
  return Number.isInteger(id) && id >= 1 && id <= 114;
}

// Backwards-compatible alias
export const isSupportedSurahId = isValidSurahId;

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
 * Returns rich curated Seerah metadata for Surahs 1, 2, 93, or builds a clean,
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
  const isMadani = meta.era === "madani";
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
    headerEraSubtitle: {
      en: `${isMadani ? "Madani" : "Makki"} · ${meta.ayahCount} Ayahs`,
      roman: `${isMadani ? "Madani" : "Makki"} · ${meta.ayahCount} Ayat`,
      ur: `${isMadani ? "مدنی" : "مکی"} · ${meta.ayahCount} آیات`,
    },
    romanUrduLocal: {},
    revelationEra: {
      phase: {
        en: isMadani ? "Madinah Era" : "Makkah Era",
        roman: isMadani ? "Madani Daur" : "Makki Daur",
        ur: isMadani ? "مدنی دور" : "مکی دور",
      },
      periodLabel: {
        en: isMadani ? "Madinah · Post-Hijrah" : "Makkah · Pre-Hijrah",
        roman: isMadani ? "Madinah · Baad-az-Hijrat" : "Makkah · Qabl-az-Hijrat",
        ur: isMadani ? "مدینہ · بعد از ہجرت" : "مکہ · قبل از ہجرت",
      },
      startYearLabel: "610 CE",
      midYearLabel: "622 CE",
      endYearLabel: "632 CE",
      timelinePositionPercent: isMadani ? 72 : 28,
      historicalNote: {
        en: `${fullTitleEn} is classified as a ${isMadani ? "Madani" : "Makki"} Surah. Refer to Full Tafsir for detailed revelation context.`,
        roman: `${fullTitleEn} ${isMadani ? "Madani" : "Makki"} Surah hai. Tafseeli pas-e-manzar ke liye Mukammal Tafsir dekhein.`,
        ur: `${fullUrdu} ${isMadani ? "مدنی" : "مکی"} سورت ہے۔ تفصیلی پسِ منظر کے لیے مکمل تفسیر ملاحظہ کریں۔`,
      },
    },
    moods: [],
    bismillahPlaceholder: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
    storyCard: {
      triggerLabel: {
        en: "Chapter Context",
        roman: "Surah ka Pas-e-Manzar",
        ur: "سورت کا پسِ منظر",
      },
      contextTitle: {
        en: "Chapter Context",
        roman: "Pas-e-Manzar aur Taaruf",
        ur: "پسِ منظر اور تعارف",
      },
      eraPill: {
        en: isMadani ? "Madani" : "Makki",
        roman: isMadani ? "Madani" : "Makki",
        ur: isMadani ? "مدنی" : "مکی",
      },
      moodPill: {
        en: `${meta.ayahCount} Ayahs`,
        roman: `${meta.ayahCount} Ayat`,
        ur: `${meta.ayahCount} آیات`,
      },
      needsScholarReview: false,
      summary: {
        en: `Curated Seerah digest is not yet added for ${fullTitleEn}. Tap Read Full Tafsir below for live Quran Foundation chapter commentary.`,
        roman: `${fullTitleEn} ka mukhtasar digest abhi dastyab nahi. Live Quran Foundation tafsir ke liye neeche tap karein.`,
        ur: `${fullUrdu} کا مختصر خلاصہ ابھی دستیاب نہیں۔ لائیو قرآن فاؤنڈیشن تفسیر کے لیے نیچے کلک کریں۔`,
      },
      primaryCta: {
        en: "Read Full Tafsir",
        roman: "Mukammal Tafsir Parhein",
        ur: "مکمل تفسیر پڑھیں",
      },
      secondaryCta: {
        en: "Open Timeline",
        roman: "Timeline Kholein",
        ur: "ٹائم لائن کھولیں",
      },
    },
    tafsirFallback: {
      title: {
        en: `Full Tafsir • ${fullTitleEn}`,
        roman: `Mukammal Tafsir • ${fullTitleEn}`,
        ur: `مکمل تفسیر • ${fullUrdu}`,
      },
      setupNote: {
        en: "Live chapter overview and verse-level tafsir load directly from Quran Foundation.",
        roman: "Live tafsir aur chapter overview Quran Foundation se load hota hai.",
        ur: "مستند تفسیر اور سورت کا تعارف قرآن فاؤنڈیشن سے لائیو لوڈ ہوتا ہے۔",
      },
      sections: [],
    },
    timelinePhases: [
      {
        id: "makkah",
        positionPercent: 28,
        label: { en: "Makkah Era", roman: "Makki Daur", ur: "مکی دور" },
        spanLabel: { en: "Makki", roman: "Makki", ur: "مکی" },
        description: {
          en: "Revelations received prior to the Hijrah to Madinah.",
          roman: "Hijrat-e-Madinah se pehle nazil hone wali ayaat.",
          ur: "ہجرتِ مدینہ سے قبل نازل ہونے والی آیات۔",
        },
        isActive: !isMadani,
      },
      {
        id: "madinah",
        positionPercent: 72,
        label: { en: "Madinah Era", roman: "Madani Daur", ur: "مدنی دور" },
        spanLabel: { en: "Madani", roman: "Madani", ur: "مدنی" },
        description: {
          en: "Revelations received after the Hijrah in Madinah.",
          roman: "Hijrat ke baad Madinah mein nazil hone wali ayaat.",
          ur: "ہجرت کے بعد مدینہ منورہ میں نازل ہونے والی آیات۔",
        },
        isActive: isMadani,
      },
    ],
    ui: {
      readerTab: { en: "Reader", roman: "Reader", ur: "تلاوت" },
      ayahLabel: { en: "Ayah", roman: "Ayah", ur: "آیت" },
      closeLabel: { en: "Close", roman: "Band karein", ur: "بند کریں" },
      timelineTitle: {
        en: "23-Year Revelation Timeline",
        roman: "23 Saala Nuzool-e-Wahi Timeline",
        ur: "تئیس سالہ نزولِ وحی کی ٹائم لائن",
      },
      simulatedAudioNote: {
        en: "Simulated recitation pace",
        roman: "Simulated tilawat raftar",
        ur: "فرضی تلاوت رفتار",
      },
      creditsLabel: { en: "Credits", roman: "Credits", ur: "ماخذ" },
      providerAttribution: "Quran data provided by Quran Foundation.",
    },
  };

  genericCache.set(safeId, built);
  return built;
}
