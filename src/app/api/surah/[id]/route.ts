import { NextResponse } from "next/server";
import { buildCorsHeaders, handleCorsPreflight } from "@/lib/cors";
import {
  buildQfCacheHeaders,
  getQfConfig,
  QfApiError,
  QfConfigError,
  qfFetchJson,
} from "@/lib/quran-foundation";
import { fetchAlQuranCloudSurah } from "@/lib/alquran-cloud-fallback";
import type { RomanSourceType } from "@/types/surah";

interface QfTranslationItem {
  id: number;
  resource_id: number;
  text: string;
}

interface QfTafsirItem {
  id: number;
  resource_id: number;
  text: string;
}

interface QfWordItem {
  id: number;
  position: number;
  char_type_name?: string;
  text?: string;
  text_uthmani?: string;
  text_indopak_nastaleeq?: string;
  text_indopak?: string;
  translation?: { text?: string | null; language_name?: string | null };
  transliteration?: { text?: string | null };
}

interface QfVerse {
  id: number;
  verse_number: number;
  verse_key: string;
  text_uthmani?: string;
  text_indopak_nastaleeq?: string;
  words?: QfWordItem[];
  translations?: QfTranslationItem[];
  tafsirs?: QfTafsirItem[];
}

interface QfPagination {
  per_page: number;
  current_page: number;
  next_page: number | null;
  total_pages: number;
  total_records: number;
}

interface QfChapterInfoResponse {
  chapter_info?: {
    id: number;
    chapter_id: number;
    language_name?: string;
    short_text?: string;
    source?: string;
    text?: string;
  };
}

interface QfChapterAudioTimestamp {
  verse_key: string;
  timestamp_from: number;
  timestamp_to: number;
  duration?: number;
  segments?: number[][];
}

interface QfChapterRecitationResponse {
  audio_file?: {
    id: number;
    chapter_id: number;
    audio_url: string;
    duration?: number;
    timestamps?: QfChapterAudioTimestamp[];
  };
}

interface QfTranslationResource {
  id: number;
  name: string;
  author_name?: string;
  slug?: string;
  language_name?: string;
}

interface QfChapterReciter {
  id: number;
  name: string;
  arabic_name?: string;
}

interface QfTafsirResource {
  id: number;
  name: string;
  author_name?: string;
  language_name?: string;
}

function stripTranslationHtml(raw: string): string {
  return raw
    .replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Strips proprietary Private Use Area (U+E000–U+F8FF, e.g. QF IndoPak U+F500–U+F61E)
 * and embedded U+06DD ayah-end markers that render as □ tofu in standard web fonts,
 * while preserving all genuine Quranic waqf/tajweed marks (U+0615, U+06D6–U+06ED).
 */
function sanitizeArabicScript(raw: string): string {
  return raw
    .replace(/[\uE000-\uF8FF\u06DD]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function htmlToParagraphs(rawHtml: string): string[] {
  return rawHtml
    .replace(/<\/(p|div|h[1-6]|li)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function parseOptionalInt(...values: (string | undefined)[]): number | null {
  for (const value of values) {
    if (!value) continue;
    const parsed = Number.parseInt(value.trim(), 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const cors = buildCorsHeaders(request);
  const { id: rawId } = await context.params;
  const chapterId = Number.parseInt(rawId, 10);

  if (!Number.isFinite(chapterId) || chapterId < 1 || chapterId > 114) {
    return NextResponse.json(
      { error: "Invalid Surah ID. Expected a number between 1 and 114." },
      { status: 400 }
    );
  }

  const url = new URL(request.url);
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const perPage = Math.min(
    50,
    Math.max(1, Number.parseInt(url.searchParams.get("per_page") ?? "50", 10) || 50)
  );
  const queryEnTrId = parseOptionalInt(url.searchParams.get("en_tr_id") ?? undefined);
  const queryUrTrId = parseOptionalInt(url.searchParams.get("ur_tr_id") ?? undefined);
  const queryEnTafsirId = parseOptionalInt(url.searchParams.get("en_tafsir_id") ?? undefined);
  const queryUrTafsirId = parseOptionalInt(url.searchParams.get("ur_tafsir_id") ?? undefined);
  const queryReciterId = parseOptionalInt(url.searchParams.get("reciter_id") ?? undefined);
  const rawWordLang = (url.searchParams.get("word_lang") ?? "en").toLowerCase();
  const wordLang = rawWordLang === "ur" ? "ur" : "en";

  const { env, isConfigured, hasPartialCredentials, fallbackMode } = getQfConfig();

  if (!isConfigured) {
    if (!hasPartialCredentials && fallbackMode === "alquran_cloud") {
      try {
        const previewData = await fetchAlQuranCloudSurah(chapterId);
        return NextResponse.json(previewData, {
          headers: {
            "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=600",
          },
        });
      } catch (err) {
        return NextResponse.json(
          {
            configured: false,
            provider: "alquran-cloud",
            isFallbackPreview: true,
            error:
              err instanceof Error
                ? err.message
                : "AlQuran Cloud fallback preview request failed.",
          },
          { status: 502 }
        );
      }
    }

    return NextResponse.json(
      {
        configured: false,
        provider: "unconfigured",
        error: hasPartialCredentials
          ? "Incomplete Quran Foundation credentials: both QF_CLIENT_ID and QF_CLIENT_SECRET are required."
          : "Quran Foundation API credentials not configured.",
        hint: "Set QF_CLIENT_ID, QF_CLIENT_SECRET, and QF_ENV in .env.local.",
      },
      { status: 503 }
    );
  }

  try {
    // 1. Resolve translation, tafsir, and reciter IDs from live Quran Foundation catalogs
    //    Preferring verified Prelive resources (EN 85, UR 234, Tafsir EN 169, Tafsir UR 159, Reciter 6)
    //    while honoring .env.local overrides.
    const [translationsCatalog, recitersCatalog, tafsirsCatalog] = await Promise.all([
      qfFetchJson<{ translations: QfTranslationResource[] }>("/resources/translations"),
      qfFetchJson<{ reciters: QfChapterReciter[] }>("/resources/chapter_reciters").catch(() => ({
        data: { reciters: [] as QfChapterReciter[] },
        cachedAt: "",
        fromCache: false,
      })),
      qfFetchJson<{ tafsirs: QfTafsirResource[] }>("/resources/tafsirs").catch(() => ({
        data: { tafsirs: [] as QfTafsirResource[] },
        cachedAt: "",
        fromCache: false,
      })),
    ]);

    const allTranslations = translationsCatalog.data.translations ?? [];
    const allReciters = recitersCatalog.data.reciters ?? [];
    const allTafsirs = tafsirsCatalog.data.tafsirs ?? [];

    const envEnId = parseOptionalInt(process.env.QF_TR_EN_ID, process.env.QF_EN_TRANSLATION_ID);
    const envUrId = parseOptionalInt(process.env.QF_TR_UR_ID, process.env.QF_UR_TRANSLATION_ID);
    const envRomanId = parseOptionalInt(
      process.env.QF_TR_ROMAN_ID,
      process.env.QF_ROMAN_TRANSLATION_ID
    );
    const envTafsirEnId = parseOptionalInt(process.env.QF_TAFSIR_EN_ID, process.env.QF_TAFSIR_ID);
    const envTafsirUrId = parseOptionalInt(process.env.QF_TAFSIR_UR_ID);
    const envReciterId = parseOptionalInt(process.env.QF_RECITER_ID);

    const isTranslitResource = (t: QfTranslationResource) =>
      t.name.toLowerCase().includes("transliteration") ||
      (t.slug?.toLowerCase().includes("transliteration") ?? false);

    // Validate optional query params strictly against the live QF resource catalogs
    const validQueryEn = queryEnTrId
      ? allTranslations.find((t) => t.id === queryEnTrId && !isTranslitResource(t))
      : undefined;
    const validQueryUr = queryUrTrId
      ? allTranslations.find((t) => t.id === queryUrTrId && !isTranslitResource(t))
      : undefined;
    const validQueryTafsirEn = queryEnTafsirId
      ? allTafsirs.find((t) => t.id === queryEnTafsirId)
      : undefined;
    const validQueryTafsirUr = queryUrTafsirId
      ? allTafsirs.find((t) => t.id === queryUrTafsirId)
      : undefined;
    const validQueryReciter = queryReciterId
      ? allReciters.find((r) => r.id === queryReciterId)
      : undefined;

    const pickedEn =
      validQueryEn ??
      (envEnId ? allTranslations.find((t) => t.id === envEnId) : undefined) ??
      allTranslations.find((t) => t.id === 85) ??
      allTranslations.find(
        (t) =>
          t.language_name?.toLowerCase() === "english" &&
          !isTranslitResource(t) &&
          (t.name.toLowerCase().includes("abdel haleem") ||
            t.name.toLowerCase().includes("clear quran") ||
            t.name.toLowerCase().includes("saheeh"))
      ) ??
      allTranslations.find(
        (t) => t.language_name?.toLowerCase() === "english" && !isTranslitResource(t)
      );

    const pickedUr =
      validQueryUr ??
      (envUrId ? allTranslations.find((t) => t.id === envUrId) : undefined) ??
      allTranslations.find((t) => t.id === 234) ??
      allTranslations.find(
        (t) =>
          t.language_name?.toLowerCase() === "urdu" &&
          !t.name.toLowerCase().includes("roman") &&
          (t.name.toLowerCase().includes("jalandh") ||
            t.name.toLowerCase().includes("junagarhi") ||
            t.name.toLowerCase().includes("maududi"))
      ) ??
      allTranslations.find(
        (t) =>
          t.language_name?.toLowerCase() === "urdu" &&
          !t.name.toLowerCase().includes("roman")
      );

    // Strictly exclude transliteration (ID 57) from Roman Urdu
    const pickedRoman =
      (envRomanId ? allTranslations.find((t) => t.id === envRomanId) : undefined) ??
      allTranslations.find((t) => {
        if (isTranslitResource(t)) return false;
        const lang = t.language_name?.toLowerCase() ?? "";
        const name = t.name.toLowerCase();
        const slug = t.slug?.toLowerCase() ?? "";
        return (
          name.includes("roman urdu") ||
          (lang === "urdu" && (name.includes("roman") || slug.includes("roman")))
        );
      });

    // Transliteration kept strictly in its own separate pronunciation field
    const pickedPronunciation =
      allTranslations.find((t) => t.id === 57) ??
      allTranslations.find((t) => isTranslitResource(t));

    const enId = validQueryEn?.id ?? envEnId ?? pickedEn?.id ?? null;
    const urId = validQueryUr?.id ?? envUrId ?? pickedUr?.id ?? null;
    const romanId = envRomanId ?? pickedRoman?.id ?? null;
    const pronunciationId = pickedPronunciation?.id ?? null;
    const romanSource: RomanSourceType = romanId ? "quran-foundation" : "unavailable";

    const translationIds = Array.from(
      new Set(
        [enId, urId, romanId, pronunciationId].filter((id): id is number => id !== null)
      )
    );

    const pickedTafsirEn =
      validQueryTafsirEn ??
      (envTafsirEnId ? allTafsirs.find((t) => t.id === envTafsirEnId) : undefined) ??
      allTafsirs.find((t) => t.id === 169) ??
      allTafsirs.find(
        (t) =>
          t.language_name?.toLowerCase() === "english" &&
          t.name.toLowerCase().includes("ibn kathir")
      ) ??
      allTafsirs.find((t) => t.language_name?.toLowerCase() === "english");

    const pickedTafsirUr =
      validQueryTafsirUr ??
      (envTafsirUrId ? allTafsirs.find((t) => t.id === envTafsirUrId) : undefined) ??
      allTafsirs.find((t) => t.id === 159) ??
      allTafsirs.find(
        (t) =>
          t.language_name?.toLowerCase() === "urdu" &&
          t.name.toLowerCase().includes("bayan")
      ) ??
      allTafsirs.find((t) => t.language_name?.toLowerCase() === "urdu");

    const tafsirEnId = validQueryTafsirEn?.id ?? envTafsirEnId ?? pickedTafsirEn?.id ?? null;
    const tafsirUrId = validQueryTafsirUr?.id ?? envTafsirUrId ?? pickedTafsirUr?.id ?? null;
    const tafsirIds = Array.from(
      new Set([tafsirEnId, tafsirUrId].filter((id): id is number => id !== null))
    );

    const pickedReciter =
      validQueryReciter ??
      (envReciterId ? allReciters.find((r) => r.id === envReciterId) : undefined) ??
      allReciters.find((r) => r.id === 6) ??
      allReciters.find((r) => r.name.toLowerCase().includes("husary")) ??
      allReciters[0];
    const reciterId = validQueryReciter?.id ?? envReciterId ?? pickedReciter?.id ?? null;

    if (page === 1) {
      console.info("[QF /api/surah] Chosen resource IDs:", {
        chapterId,
        environment: env,
        enId,
        urId,
        romanId,
        pronunciationId,
        tafsirEnId,
        tafsirUrId,
        reciterId,
      });
    }

    // 2. Fetch paginated Verses (+ Chapter Info & Audio on page 1)
    const translationsQuery =
      translationIds.length > 0 ? `&translations=${translationIds.join(",")}` : "";
    const tafsirsQuery =
      tafsirIds.length > 0 ? `&tafsirs=${tafsirIds.join(",")}` : "";

    const versesPath =
      `/verses/by_chapter/${chapterId}` +
      `?language=${wordLang}` +
      `&fields=text_uthmani,text_indopak_nastaleeq` +
      `&words=true&word_fields=text_uthmani,text_indopak_nastaleeq,text_indopak` +
      translationsQuery +
      tafsirsQuery +
      `&per_page=${perPage}&page=${page}`;

    const versesPromise = qfFetchJson<{ verses: QfVerse[]; pagination?: QfPagination }>(
      versesPath
    ).catch(async (err) => {
      if (err instanceof QfApiError && (err.status === 400 || err.status === 403)) {
        const fallbackPath =
          `/verses/by_chapter/${chapterId}` +
          `?fields=text_uthmani,text_indopak_nastaleeq` +
          translationsQuery +
          `&per_page=${perPage}&page=${page}`;
        return qfFetchJson<{ verses: QfVerse[]; pagination?: QfPagination }>(fallbackPath);
      }
      throw err;
    });

    const chapterInfoPromise =
      page === 1
        ? qfFetchJson<QfChapterInfoResponse>(
            `/chapters/${chapterId}/info?include_resources=true&language=en`
          ).catch(() => ({
            data: {} as QfChapterInfoResponse,
            cachedAt: new Date().toISOString(),
            fromCache: false,
          }))
        : Promise.resolve(null);

    const audioPromise =
      page === 1 && reciterId
        ? qfFetchJson<QfChapterRecitationResponse>(
            `/chapter_recitations/${reciterId}/${chapterId}?segments=true`
          ).catch(() => ({
            data: {} as QfChapterRecitationResponse,
            cachedAt: new Date().toISOString(),
            fromCache: false,
          }))
        : Promise.resolve(null);

    const [versesRes, chapterInfoRes, audioRes] = await Promise.all([
      versesPromise,
      chapterInfoPromise,
      audioPromise,
    ]);

    const verses = (versesRes.data.verses ?? []).map((v) => {
      const enRaw = enId
        ? v.translations?.find((t) => t.resource_id === enId)?.text ?? ""
        : "";
      const urRaw = urId
        ? v.translations?.find((t) => t.resource_id === urId)?.text ?? ""
        : "";
      const romanRaw = romanId
        ? v.translations?.find((t) => t.resource_id === romanId)?.text ?? ""
        : "";
      const pronRaw = pronunciationId
        ? v.translations?.find((t) => t.resource_id === pronunciationId)?.text ?? ""
        : "";

      const enTafsirRaw = tafsirEnId
        ? v.tafsirs?.find((t) => t.resource_id === tafsirEnId)?.text ?? ""
        : "";
      const urTafsirRaw = tafsirUrId
        ? v.tafsirs?.find((t) => t.resource_id === tafsirUrId)?.text ?? ""
        : "";

      const words = (v.words ?? [])
        .filter((w) => w.char_type_name !== "end")
        .map((w) => ({
          id: w.id,
          position: w.position,
          textUthmani: sanitizeArabicScript(w.text_uthmani ?? w.text ?? ""),
          textIndopak: sanitizeArabicScript(
            w.text_indopak_nastaleeq ?? w.text_indopak ?? w.text_uthmani ?? w.text ?? ""
          ),
          transliteration: (w.transliteration?.text ?? "").trim(),
          translation: (w.translation?.text ?? "").trim(),
          translationLanguage: (w.translation?.language_name ?? "english").toLowerCase(),
        }))
        .filter((w) => w.textUthmani.length > 0 || w.textIndopak.length > 0);

      return {
        number: v.verse_number,
        verseKey: v.verse_key,
        textUthmani: sanitizeArabicScript(v.text_uthmani ?? ""),
        textIndopakNastaleeq: sanitizeArabicScript(v.text_indopak_nastaleeq ?? ""),
        pronunciation: pronRaw ? stripTranslationHtml(pronRaw) : "",
        ...(words.length > 0 ? { words } : {}),
        translations: {
          en: stripTranslationHtml(enRaw),
          ur: stripTranslationHtml(urRaw),
          roman: romanRaw ? stripTranslationHtml(romanRaw) : "",
        },
        tafsirs: {
          en: enTafsirRaw ? htmlToParagraphs(enTafsirRaw) : [],
          ur: urTafsirRaw ? htmlToParagraphs(urTafsirRaw) : [],
        },
      };
    });

    const p = versesRes.data.pagination;
    const pagination = p
      ? {
          currentPage: p.current_page,
          nextPage: p.next_page,
          totalPages: p.total_pages,
          totalRecords: p.total_records,
          perPage: p.per_page,
        }
      : {
          currentPage: page,
          nextPage: null,
          totalPages: page,
          totalRecords: verses.length,
          perPage,
        };

    const info = chapterInfoRes?.data.chapter_info;
    const chapterInfo = info
      ? {
          shortText: info.short_text ?? "",
          paragraphs: htmlToParagraphs(info.text ?? ""),
          source: info.source ?? "",
          languageName: info.language_name ?? "english",
        }
      : null;

    const audioFile = audioRes?.data.audio_file;
    const audio = audioFile
      ? {
          audioUrl: audioFile.audio_url ?? "",
          reciterId: reciterId ?? 0,
          reciterName: pickedReciter?.name ?? (reciterId ? `Reciter #${reciterId}` : ""),
          durationMs: audioFile.duration ?? 0,
          timestamps: (audioFile.timestamps ?? []).map((ts) => {
            const parts = ts.verse_key.split(":");
            const ayahNumber = Number.parseInt(parts[1] ?? "0", 10);
            return {
              verseKey: ts.verse_key,
              ayahNumber,
              timestampFrom: ts.timestamp_from,
              timestampTo: ts.timestamp_to,
              segments: ts.segments ?? [],
            };
          }),
        }
      : null;

    return NextResponse.json(
      {
        configured: true,
        provider: "quran-foundation",
        isFallbackPreview: false,
        romanSource,
        chapterId,
        environment: env,
        cachedAt: versesRes.cachedAt,
        pagination,
        verses,
        ...(page === 1 ? { chapterInfo, audio } : {}),
        credits: {
          provider: "Quran data provided by Quran Foundation.",
          translations: {
            en: pickedEn?.name ?? (enId ? `Translation #${enId}` : null),
            ur: pickedUr?.name ?? (urId ? `Translation #${urId}` : null),
            roman: pickedRoman?.name ?? (romanId ? `Translation #${romanId}` : null),
            pronunciation: pickedPronunciation?.name ?? null,
          },
          reciter: pickedReciter?.name ?? (reciterId ? `Reciter #${reciterId}` : null),
          tafsir: {
            en: pickedTafsirEn?.name ?? (tafsirEnId ? `Tafsir #${tafsirEnId}` : null),
            ur: pickedTafsirUr?.name ?? (tafsirUrId ? `Tafsir #${tafsirUrId}` : null),
            chapterInfoSource: chapterInfo?.source ?? null,
          },
        },
      },
      {
        headers: {
          ...cors,
          ...buildQfCacheHeaders(versesRes.fetchedAtMs),
        },
      }
    );
  } catch (err) {
    if (err instanceof QfConfigError) {
      return NextResponse.json(
        { configured: false, provider: "unconfigured", error: err.message },
        { status: 503 }
      );
    }
    if (err instanceof QfApiError) {
      const httpStatus = err.status >= 400 && err.status < 600 ? err.status : 502;
      const diagnostic = err.toSafePayload();
      const isPreliveMissingChapter =
        env === "prelive" && err.status === 404 && chapterId > 2;
      const friendlyMessage = isPreliveMissingChapter
        ? `Surah ${chapterId} isn't available in QF Prelive (chapters 1–2 only). Switch to Production credentials or enable AlQuran Cloud preview.`
        : err.message;
      return NextResponse.json(
        {
          configured: true,
          provider: "quran-foundation",
          error: friendlyMessage,
          diagnostic: {
            ...diagnostic,
            ...(isPreliveMissingChapter
              ? {
                  scopeHint:
                    "QF Prelive only seeds chapters 1–2. Switch to Surah 1 or 2, or configure Production credentials.",
                }
              : {}),
          },
        },
        { status: httpStatus }
      );
    }
    return NextResponse.json(
      {
        configured: true,
        provider: "quran-foundation",
        error: "Unexpected error fetching Surah data from Quran Foundation.",
      },
      { status: 500 }
    );
  }
}
