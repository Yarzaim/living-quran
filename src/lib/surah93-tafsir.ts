import type { ApiVerseItem } from "@/types/surah";

export interface VerbatimTafsirSection {
  id: string;
  heading: string;
  paragraphs: string[];
  unavailableNote?: string;
}

/**
 * Verbatim section headings present in Quran Foundation's Tafsir Ibn Kathir (Abridged)
 * (resource ID 169) for Surah Ad-Duha (93:1–11).
 * Never invented, rewritten, or edited — matched directly against the source text.
 */
const IBN_KATHIR_93_HEADINGS = [
  "The Reason for the Revelation of Surat Ad-Duha",
  "The Hereafter is Better Than This First Life",
  "The Numerous Bounties of the Hereafter are waiting for the Messenger of Allah",
  "A Mention of some of Allah's Favors upon the Messenger",
  "How should this Bounty be responded to",
];

/**
 * Groups Tafsir Ibn Kathir (Abridged) paragraphs for Surah 93 at the source's own
 * headings without editing, summarising, or dropping a single paragraph.
 */
export function buildSurah93EnglishSections(
  verses: ApiVerseItem[]
): { intro: string[]; sections: VerbatimTafsirSection[] } {
  const raw = verses.find((v) => v.tafsirs?.en && v.tafsirs.en.length > 0)?.tafsirs?.en ?? [];
  if (raw.length === 0) {
    return { intro: [], sections: [] };
  }

  const headingIndices: { index: number; heading: string }[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const p = raw[i];
    const matched = IBN_KATHIR_93_HEADINGS.find((h) => p.startsWith(h));
    if (matched) {
      headingIndices.push({ index: i, heading: p });
    }
  }

  if (headingIndices.length === 0) {
    return {
      intro: [],
      sections: [
        {
          id: "ik-93-full",
          heading: raw[0] || "Tafsir Ibn Kathir (Abridged)",
          paragraphs: raw,
        },
      ],
    };
  }

  const intro = raw.slice(0, headingIndices[0].index);
  const sections: VerbatimTafsirSection[] = headingIndices.map((h, idx) => {
    const nextStart =
      idx + 1 < headingIndices.length ? headingIndices[idx + 1].index : raw.length;
    return {
      id: `ik-93-${idx}`,
      heading: h.heading,
      paragraphs: raw.slice(h.index + 1, nextStart),
    };
  });

  return { intro, sections };
}

/**
 * Detects the upstream Quran Foundation indexing error on Bayan ul Quran (ID 159)
 * for 93:1, which mistakenly contains Surah 92 (Al-Layl) Ayah 21.
 */
export function isMisindexedBayan93Verse1(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return (
    trimmed.includes("آیت 21") ||
    trimmed.includes("آیت ۲۱") ||
    trimmed.includes("وَلَسَوْفَ یَرْضٰی")
  );
}

/**
 * Extracts the source's own opening heading from a Bayan ul Quran paragraph
 * (e.g. "آیت 2{ وَالَّیْلِ اِذَا سَجٰی۔ }") without altering the body text.
 */
function extractBayanOwnHeading(text: string, ayahNumber: number): string {
  const match = text.match(/^([^\n{}]{1,24}\{[^}]{1,120}\})/);
  if (match && match[1]) {
    return match[1].trim();
  }
  return `93:${ayahNumber}`;
}

/**
 * Builds Surah 93 Urdu (Bayan ul Quran, ID 159) sections verbatim from the source,
 * guarding 93:1 so the misindexed 92:21 entry is never displayed.
 */
export function buildSurah93UrduSections(verses: ApiVerseItem[]): VerbatimTafsirSection[] {
  const sorted = [...verses].sort((a, b) => a.number - b.number);
  return sorted.map((v) => {
    const rawParas = v.tafsirs?.ur ?? [];
    const combined = rawParas.join(" ");

    if (v.number === 1 && (rawParas.length === 0 || isMisindexedBayan93Verse1(combined))) {
      return {
        id: `ur-93-1`,
        heading: "93:1",
        paragraphs: [],
        unavailableNote:
          "اس آیت (93:1) کے لیے تفسیر بیان القرآن کا درست اندراج ماخذ میں دستیاب نہیں۔",
      };
    }

    if (rawParas.length === 0) {
      return {
        id: `ur-93-${v.number}`,
        heading: `93:${v.number}`,
        paragraphs: [],
        unavailableNote: `اس آیت (93:${v.number}) کا اندراج ماخذ میں دستیاب نہیں۔`,
      };
    }

    return {
      id: `ur-93-${v.number}`,
      heading: extractBayanOwnHeading(rawParas[0], v.number),
      paragraphs: rawParas,
    };
  });
}
