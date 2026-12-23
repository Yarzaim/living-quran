if (typeof window !== "undefined") {
  throw new Error("src/lib/alquran-cloud-fallback.ts must only be imported on the server.");
}

import type { SurahApiResponse } from "@/types/surah";

interface AlQuranCloudAyah {
  numberInSurah: number;
  text: string;
}

interface AlQuranCloudEdition {
  edition: {
    identifier: string;
    englishName: string;
    name: string;
  };
  ayahs: AlQuranCloudAyah[];
}

interface AlQuranCloudResponse {
  code: number;
  status: string;
  data: AlQuranCloudEdition[];
}

const EDITIONS = "quran-uthmani,en.sahih,ur.jalandhry,en.transliteration";

/**
 * Explicit opt-in keyless dev preview fallback via AlQuran Cloud.
 * Only invoked when QF credentials are missing AND DATA_FALLBACK_MODE=alquran_cloud.
 * Never uses Quran Foundation attribution and never mixes with QF data.
 */
export async function fetchAlQuranCloudSurah(chapterId: number): Promise<SurahApiResponse> {
  const url = `https://api.alquran.cloud/v1/surah/${chapterId}/editions/${EDITIONS}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: 60 * 60 * 24 },
  });

  if (!res.ok) {
    throw new Error(`AlQuran Cloud fallback request failed (HTTP ${res.status}).`);
  }

  const payload = (await res.json()) as AlQuranCloudResponse;
  const editions = payload.data ?? [];

  const arabicEd = editions.find((e) => e.edition.identifier === "quran-uthmani");
  const enEd = editions.find((e) => e.edition.identifier === "en.sahih");
  const urEd = editions.find((e) => e.edition.identifier === "ur.jalandhry");
  const translitEd = editions.find((e) => e.edition.identifier === "en.transliteration");

  if (!arabicEd || arabicEd.ayahs.length === 0) {
    throw new Error("AlQuran Cloud fallback returned no verses.");
  }

  const verses = arabicEd.ayahs.map((ayah, idx) => ({
    number: ayah.numberInSurah,
    verseKey: `${chapterId}:${ayah.numberInSurah}`,
    textUthmani: ayah.text,
    textIndopakNastaleeq: "",
    pronunciation: translitEd?.ayahs[idx]?.text ?? "",
    translations: {
      en: enEd?.ayahs[idx]?.text ?? "",
      ur: urEd?.ayahs[idx]?.text ?? "",
      roman: "",
    },
    tafsirs: {
      en: [],
      ur: [],
    },
  }));

  return {
    configured: true,
    provider: "alquran-cloud",
    isFallbackPreview: true,
    fallbackNotice: "Preview via AlQuran Cloud — pre-2021 Tanzil text, no chapter_info/tafsir",
    romanSource: "unavailable",
    chapterId,
    cachedAt: new Date().toISOString(),
    pagination: {
      currentPage: 1,
      nextPage: null,
      totalPages: 1,
      totalRecords: verses.length,
      perPage: verses.length,
    },
    verses,
    chapterInfo: null,
    audio: {
      audioUrl: `https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/${chapterId}.mp3`,
      reciterId: 0,
      reciterName: "Mishary Rashid Alafasy (AlQuran Cloud CDN)",
      durationMs: 0,
      timestamps: [],
    },
    credits: {
      provider: "Preview via AlQuran Cloud — pre-2021 Tanzil text, no chapter_info/tafsir",
      translations: {
        en: enEd?.edition.englishName ?? "Saheeh International (AlQuran Cloud)",
        ur: urEd?.edition.englishName ?? "Fateh Muhammad Jalandhry (AlQuran Cloud)",
        roman: null,
        pronunciation: translitEd?.edition.englishName ?? null,
      },
      reciter: "Mishary Rashid Alafasy (AlQuran Cloud CDN)",
      tafsir: {
        en: null,
        ur: null,
        chapterInfoSource: null,
      },
    },
  };
}
