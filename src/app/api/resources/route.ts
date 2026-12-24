import { NextResponse } from "next/server";
import { getActiveTranslationAudioSources } from "@/config/translation-audio-sources";
import { buildCorsHeaders, handleCorsPreflight } from "@/lib/cors";
import {
  buildQfCacheHeaders,
  getQfConfig,
  QfApiError,
  QfConfigError,
  qfFetchJson,
} from "@/lib/quran-foundation";

interface QfTranslationResource {
  id: number;
  name: string;
  author_name?: string;
  slug?: string;
  language_name?: string;
}

interface QfTafsirResource {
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
  slug?: string;
  style?: string | null;
}

function mapTranslationResource(t: QfTranslationResource) {
  return {
    id: t.id,
    name: t.name,
    author_name: t.author_name ?? "",
    language_name: t.language_name ?? "",
    slug: t.slug ?? "",
  };
}

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  const cors = buildCorsHeaders(request);
  const { env, isConfigured } = getQfConfig();

  if (!isConfigured) {
    return NextResponse.json(
      {
        configured: false,
        error: "Content resources are temporarily unavailable.",
      },
      { status: 503, headers: { ...cors, "Cache-Control": "no-store" } }
    );
  }

  try {
    const [translationsRes, tafsirsRes, recitersRes] = await Promise.all([
      qfFetchJson<{ translations: QfTranslationResource[] }>("/resources/translations"),
      qfFetchJson<{ tafsirs: QfTafsirResource[] }>("/resources/tafsirs").catch(() => ({
        data: { tafsirs: [] as QfTafsirResource[] },
        cachedAt: new Date().toISOString(),
        fetchedAtMs: Date.now(),
        fromCache: false,
      })),
      qfFetchJson<{ reciters: QfChapterReciter[] }>("/resources/chapter_reciters").catch(() => ({
        data: { reciters: [] as QfChapterReciter[] },
        cachedAt: new Date().toISOString(),
        fetchedAtMs: Date.now(),
        fromCache: false,
      })),
    ]);

    const allTranslations = translationsRes.data.translations ?? [];

    const english = allTranslations.filter(
      (t) =>
        t.language_name?.toLowerCase() === "english" &&
        !t.name.toLowerCase().includes("transliteration") &&
        !(t.slug?.toLowerCase().includes("transliteration") ?? false)
    );
    const urdu = allTranslations.filter(
      (t) =>
        t.language_name?.toLowerCase() === "urdu" &&
        !t.name.toLowerCase().includes("roman") &&
        !(t.slug?.toLowerCase().includes("roman") ?? false)
    );
    const romanUrdu = allTranslations.filter((t) => {
      const lang = t.language_name?.toLowerCase() ?? "";
      const name = t.name.toLowerCase();
      const slug = t.slug?.toLowerCase() ?? "";
      const isTranslit =
        name.includes("transliteration") || slug.includes("transliteration");
      if (isTranslit) return false;
      return (
        name.includes("roman urdu") ||
        (lang === "urdu" && (name.includes("roman") || slug.includes("roman")))
      );
    });
    const transliteration = allTranslations.filter((t) => {
      const name = t.name.toLowerCase();
      const slug = t.slug?.toLowerCase() ?? "";
      return name.includes("transliteration") || slug.includes("transliteration");
    });

    console.info("[QF /api/resources] Filtered Translation IDs:", {
      environment: env,
      english: english.map((t) => ({ id: t.id, name: t.name, author_name: t.author_name })),
      urdu: urdu.map((t) => ({ id: t.id, name: t.name, author_name: t.author_name })),
      romanUrdu: romanUrdu.map((t) => ({ id: t.id, name: t.name, author_name: t.author_name })),
      transliteration: transliteration.map((t) => ({
        id: t.id,
        name: t.name,
        author_name: t.author_name,
      })),
    });

    return NextResponse.json(
      {
        configured: true,
        environment: env,
        attribution: "Quran data provided by Quran Foundation.",
        cachedAt: translationsRes.cachedAt,
        translations: {
          total: allTranslations.length,
          english: english.map(mapTranslationResource),
          urdu: urdu.map(mapTranslationResource),
          romanUrdu: romanUrdu.map(mapTranslationResource),
          transliteration: transliteration.map(mapTranslationResource),
        },
        tafsirs: (tafsirsRes.data.tafsirs ?? []).map((t) => ({
          id: t.id,
          name: t.name,
          author_name: t.author_name ?? "",
          language_name: t.language_name ?? "",
          slug: t.slug ?? "",
        })),
        reciters: (recitersRes.data.reciters ?? []).map((r) => ({
          id: r.id,
          name: r.name,
          arabic_name: r.arabic_name ?? "",
          slug: r.slug ?? "",
          style: r.style ?? null,
        })),
        translationAudioSources: getActiveTranslationAudioSources(),
      },
      {
        headers: {
          ...cors,
          ...buildQfCacheHeaders(
            Math.min(translationsRes.fetchedAtMs, tafsirsRes.fetchedAtMs, recitersRes.fetchedAtMs)
          ),
        },
      }
    );
  } catch (err) {
    if (err instanceof QfConfigError) {
      return NextResponse.json(
        { configured: false, error: "Content resources are temporarily unavailable." },
        { status: 503, headers: { ...cors, "Cache-Control": "no-store" } }
      );
    }
    if (err instanceof QfApiError) {
      const httpStatus = err.status === 429 ? 429 : 502;
      return NextResponse.json(
        {
          configured: true,
          error: "Unable to load content resources right now. Please try again.",
        },
        { status: httpStatus, headers: { ...cors, "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(
      { error: "Unable to load content resources right now. Please try again." },
      { status: 500, headers: { ...cors, "Cache-Control": "no-store" } }
    );
  }
}
