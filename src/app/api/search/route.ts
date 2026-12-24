import { NextResponse } from "next/server";
import { buildCorsHeaders, handleCorsPreflight } from "@/lib/cors";
import {
  buildQfCacheHeaders,
  getQfConfig,
  QfApiError,
  QfConfigError,
  qfFetchJson,
} from "@/lib/quran-foundation";
import { resolveSearchQuery } from "@/lib/search-aliases";

interface QfSearchTranslation {
  text?: string;
  resource_id?: number;
  name?: string;
}

interface QfSearchResultItem {
  verse_key?: string;
  key?: string;
  verse_id?: number;
  text?: string;
  verse_text?: string;
  text_uthmani?: string;
  name?: string;
  result_type?: string;
  highlighted?: string | null;
  translations?: QfSearchTranslation[];
}

interface QfVerseByKeyResponse {
  verse?: {
    verse_key: string;
    text_uthmani?: string;
    translations?: { resource_id: number; text: string }[];
  };
}

interface QfSearchResponse {
  search?: {
    query?: string;
    total_results?: number;
    current_page?: number;
    total_pages?: number;
    results?: QfSearchResultItem[];
  };
  result?: {
    verses?: QfSearchResultItem[];
    navigation?: QfSearchResultItem[];
  };
  pagination?: {
    total_records?: number;
    current_page?: number;
    total_pages?: number;
  };
}

function sanitizeArabic(raw: string): string {
  return raw.replace(/[\uE000-\uF8FF\u06DD]/g, "").replace(/\s+/g, " ").trim();
}

function stripTags(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Safely extracts matched highlight tokens from QF's <em>...</em> markup
 * without ever passing raw HTML to the client.
 */
function extractHighlightTokens(rawHtml: string): string[] {
  const tokens: string[] = [];
  const regex = /<em[^>]*>([\s\S]*?)<\/em>/gi;
  let match: RegExpExecArray | null = regex.exec(rawHtml);
  while (match !== null) {
    const clean = stripTags(match[1]);
    if (clean.length >= 2) {
      tokens.push(clean);
    }
    match = regex.exec(rawHtml);
  }
  return Array.from(new Set(tokens)).slice(0, 8);
}

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  const cors = buildCorsHeaders(request);
  const url = new URL(request.url);
  const rawQ = (url.searchParams.get("q") ?? "").trim();
  const rawLang = (url.searchParams.get("lang") ?? "en").toLowerCase();
  const language = rawLang === "ur" ? "ur" : "en";
  const page = Math.min(
    10,
    Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1)
  );
  const size = Math.min(
    20,
    Math.max(1, Number.parseInt(url.searchParams.get("size") ?? "12", 10) || 12)
  );

  const { env, isConfigured, searchBaseUrl } = getQfConfig();

  // Gently return empty payload for empty or 1-character queries (no harsh 400 flash)
  if (rawQ.length < 2) {
    return NextResponse.json({
      configured: isConfigured,
      environment: env,
      queryUsed: rawQ,
      page,
      totalResults: 0,
      totalPages: 0,
      source: "quran-foundation",
      restrictedByPrelive: env === "prelive",
      results: [],
    });
  }

  if (rawQ.length > 120) {
    return NextResponse.json(
      {
        configured: isConfigured,
        environment: env,
        queryUsed: rawQ.slice(0, 120),
        page: 1,
        totalResults: 0,
        totalPages: 0,
        source: "quran-foundation",
        restrictedByPrelive: env === "prelive",
        results: [],
        error: "Search query is too long (maximum 120 characters).",
      },
      { status: 400 }
    );
  }

  if (!isConfigured) {
    return NextResponse.json(
      {
        configured: false,
        environment: env,
        queryUsed: rawQ,
        page: 1,
        totalResults: 0,
        totalPages: 0,
        source: "unconfigured",
        restrictedByPrelive: env === "prelive",
        results: [],
        error: "Search is temporarily unavailable.",
      },
      { status: 503, headers: { ...cors, "Cache-Control": "no-store" } }
    );
  }

  try {
    // Expand known Roman Urdu aliases (e.g., "sabr" -> "patience") cleanly server-side too
    const alias = resolveSearchQuery(rawQ);
    const effectiveQ = alias.expandedQuery || rawQ;

    // Official Quran Foundation Search API v1 (/search/v1/search)
    const endpoint = `/search/v1/search?query=${encodeURIComponent(effectiveQ)}&mode=advanced&size=${size}&page=${page}&language=${language}`;
    const { data, fetchedAtMs } = await qfFetchJson<QfSearchResponse>(endpoint, {
      ttlMs: 5 * 60 * 1000,
      baseUrl: searchBaseUrl,
    });

    const rawResults = data.result?.verses ?? data.search?.results ?? [];
    const baseResults = rawResults
      .map((item) => {
        const keyStr = item.verse_key ?? item.key ?? "";
        const [sStr, aStr] = keyStr.split(":");
        const surahId = Number.parseInt(sStr ?? "0", 10);
        const ayahNumber = Number.parseInt(aStr ?? "0", 10);
        const rawArabic = item.text_uthmani ?? item.verse_text ?? item.text ?? "";
        const rawSnippetHtml =
          item.translations?.[0]?.text ?? item.highlighted ?? item.name ?? "";
        const highlightTokens = extractHighlightTokens(rawSnippetHtml);
        return {
          verseKey: keyStr,
          surahId,
          ayahNumber,
          arabic: sanitizeArabic(rawArabic),
          snippet: stripTags(rawSnippetHtml),
          highlightTokens,
        };
      })
      .filter((r) => r.surahId >= 1 && r.ayahNumber >= 1);

    // If Search v1 returned lean verse keys without Arabic/snippet text, hydrate from Content API (7-day cached)
    const trId = language === "ur" ? 234 : 85;
    const results = await Promise.all(
      baseResults.map(async (item) => {
        if (item.arabic && item.snippet) return item;
        try {
          const { data: vData } = await qfFetchJson<QfVerseByKeyResponse>(
            `/verses/by_key/${encodeURIComponent(item.verseKey)}?translations=${trId}&fields=text_uthmani`
          );
          const v = vData.verse;
          const hydratedArabic = item.arabic || sanitizeArabic(v?.text_uthmani ?? "");
          const hydratedSnippet =
            item.snippet || stripTags(v?.translations?.[0]?.text ?? "");
          return {
            ...item,
            arabic: hydratedArabic,
            snippet: hydratedSnippet,
            highlightTokens:
              item.highlightTokens.length > 0 ? item.highlightTokens : [effectiveQ],
          };
        } catch {
          return item;
        }
      })
    );

    const totalResults =
      data.pagination?.total_records ?? data.search?.total_results ?? results.length;
    const totalPages =
      data.pagination?.total_pages ??
      data.search?.total_pages ??
      (results.length > 0 ? page : 0);

    return NextResponse.json(
      {
        configured: true,
        environment: env,
        queryUsed: effectiveQ,
        page: data.pagination?.current_page ?? data.search?.current_page ?? page,
        totalResults,
        totalPages,
        source: "quran-foundation",
        restrictedByPrelive: env === "prelive",
        results,
        ...(env === "prelive"
          ? {
              preliveNote:
                "Prelive search scope is limited to Surahs 1–2 — full 114-Surah search activates with Production keys.",
            }
          : {}),
      },
      {
        headers: {
          ...cors,
          ...buildQfCacheHeaders(fetchedAtMs, 5 * 60 * 1000),
        },
      }
    );
  } catch (err) {
    if (err instanceof QfConfigError) {
      return NextResponse.json(
        {
          configured: false,
          environment: env,
          queryUsed: rawQ,
          page,
          totalResults: 0,
          totalPages: 0,
          source: "unconfigured",
          restrictedByPrelive: env === "prelive",
          results: [],
          error: "Search is temporarily unavailable.",
        },
        { status: 503, headers: { ...cors, "Cache-Control": "no-store" } }
      );
    }
    if (err instanceof QfApiError) {
      const status = err.status === 404 || err.status === 429 ? err.status : 502;
      return NextResponse.json(
        {
          configured: true,
          environment: env,
          queryUsed: rawQ,
          page,
          totalResults: 0,
          totalPages: 0,
          source: "quran-foundation",
          restrictedByPrelive: env === "prelive",
          results: [],
          error: "Unable to complete search right now. Please try again.",
        },
        { status, headers: { ...cors, "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(
      {
        configured: true,
        environment: env,
        queryUsed: rawQ,
        page,
        totalResults: 0,
        totalPages: 0,
        source: "quran-foundation",
        restrictedByPrelive: env === "prelive",
        results: [],
        error: "Unable to complete search right now. Please try again.",
      },
      { status: 500, headers: { ...cors, "Cache-Control": "no-store" } }
    );
  }
}
