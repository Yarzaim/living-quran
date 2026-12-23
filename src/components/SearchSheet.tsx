"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  BookText,
  Clock,
  Compass,
  Heart,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { SheetShell } from "./SheetShell";
import { useBookmarks } from "@/context/BookmarksContext";
import { useJournal } from "@/context/JournalContext";
import { QURAN_SURAH_INDEX, QURAN_SURAH_MAP } from "@/data/quran-index";
import momentsData from "@/data/life-moments.json";
import namazData from "@/data/namaz-refresher.json";
import { getUiStrings } from "@/lib/i18n";
import { resolveSearchQuery, stripArabicDiacritics } from "@/lib/search-aliases";
import type { ApiVerseItem, LanguageCode } from "@/types/surah";

interface CorpusVerseEntry {
  surahId: number;
  verse: ApiVerseItem;
}

let preliveCorpusCache: CorpusVerseEntry[] | null = null;
let preliveCorpusPromise: Promise<CorpusVerseEntry[]> | null = null;

async function fetchPreliveCorpus(): Promise<CorpusVerseEntry[]> {
  if (preliveCorpusCache) return preliveCorpusCache;
  if (preliveCorpusPromise) return preliveCorpusPromise;

  const urls = [
    { surahId: 1, url: "/api/surah/1?page=1&per_page=10" },
    { surahId: 2, url: "/api/surah/2?page=1&per_page=50" },
    { surahId: 2, url: "/api/surah/2?page=2&per_page=50" },
    { surahId: 2, url: "/api/surah/2?page=3&per_page=50" },
    { surahId: 2, url: "/api/surah/2?page=4&per_page=50" },
  ];

  preliveCorpusPromise = Promise.all(
    urls.map(async ({ surahId, url }) => {
      try {
        const res = await fetch(url);
        if (!res.ok) return [] as CorpusVerseEntry[];
        const json = (await res.json()) as { verses?: ApiVerseItem[] };
        return (json.verses ?? []).map((verse) => ({ surahId, verse }));
      } catch {
        return [] as CorpusVerseEntry[];
      }
    })
  )
    .then((chunks) => {
      const seen = new Set<string>();
      const merged: CorpusVerseEntry[] = [];
      for (const chunk of chunks) {
        for (const entry of chunk) {
          if (!seen.has(entry.verse.verseKey)) {
            seen.add(entry.verse.verseKey);
            merged.push(entry);
          }
        }
      }
      preliveCorpusCache = merged;
      return merged;
    })
    .finally(() => {
      preliveCorpusPromise = null;
    });

  return preliveCorpusPromise;
}

type SearchFilterTab = "all" | "verses" | "surahs" | "saved" | "topics";

interface QfSearchResult {
  verseKey: string;
  surahId: number;
  ayahNumber: number;
  arabic: string;
  snippet: string;
  highlightTokens?: string[];
}

interface SearchSheetProps {
  isOpen: boolean;
  lang: LanguageCode;
  apiEnvironment?: "production" | "prelive";
  activeSurahId: number;
  loadedVerses: ApiVerseItem[];
  onClose: () => void;
  onJumpToAyah: (surahId: number, ayahNumber: number) => void;
}

const RECENT_STORAGE_KEY = "living-quran-recent-searches-v1";
const MAX_RECENT = 6;

const QUICK_VERSES: {
  name: Record<LanguageCode, string>;
  ref: string;
  surahId: number;
  ayah: number;
}[] = [
  {
    name: { en: "Ayat ul Kursi", roman: "Ayat ul Kursi", ur: "آیۃ الکرسی" },
    ref: "2:255",
    surahId: 2,
    ayah: 255,
  },
  {
    name: { en: "Al-Baqarah", roman: "Al-Baqarah", ur: "البقرہ" },
    ref: "2:286",
    surahId: 2,
    ayah: 286,
  },
  {
    name: { en: "Al-Fatihah", roman: "Al-Fatihah", ur: "الفاتحہ" },
    ref: "1:5",
    surahId: 1,
    ayah: 5,
  },
];

const EXPLORE_TOPICS: {
  label: Record<LanguageCode, string>;
  query: Record<LanguageCode, string>;
}[] = [
  {
    label: { en: "Mercy", roman: "Rehmat", ur: "رحمت" },
    query: { en: "mercy", roman: "rehmat", ur: "رحمت" },
  },
  {
    label: { en: "Patience", roman: "Sabr", ur: "صبر" },
    query: { en: "patience", roman: "sabr", ur: "صبر" },
  },
  {
    label: { en: "Forgiveness", roman: "Maghfirat", ur: "مغفرت" },
    query: { en: "forgiveness", roman: "maghfirat", ur: "مغفرت" },
  },
  {
    label: { en: "Guidance", roman: "Hidayat", ur: "ہدایت" },
    query: { en: "guidance", roman: "hidayat", ur: "ہدایت" },
  },
  {
    label: { en: "Gratitude", roman: "Shukr", ur: "شکر" },
    query: { en: "gratitude", roman: "shukr", ur: "شکر" },
  },
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Renders safe React <mark> highlights with zero raw HTML injection.
 */
function renderHighlightedSnippet(
  snippet: string,
  tokens: string[],
  fallbackQuery: string
) {
  const effectiveTokens = (
    tokens.length > 0 ? tokens : fallbackQuery.split(/\s+/).filter((t) => t.length >= 2)
  ).slice(0, 6);

  if (!snippet || effectiveTokens.length === 0) return snippet;

  const pattern = new RegExp(`(${effectiveTokens.map(escapeRegExp).join("|")})`, "gi");
  const parts = snippet.split(pattern);

  return parts.map((part, idx) => {
    const isMatch = effectiveTokens.some(
      (tok) => tok.toLowerCase() === part.toLowerCase()
    );
    if (isMatch) {
      return (
        <mark
          key={idx}
          className="rounded bg-[var(--tab-active-bg)] px-0.5 text-[#F5EFE2] font-medium"
        >
          {part}
        </mark>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

export function SearchSheet({
  isOpen,
  lang,
  apiEnvironment = "prelive",
  activeSurahId,
  loadedVerses,
  onClose,
  onJumpToAyah,
}: SearchSheetProps) {
  const { bookmarks, isBookmarked, toggleBookmark } = useBookmarks();
  const { entries: journalEntries } = useJournal();
  const t = getUiStrings(lang);
  const isUrdu = lang === "ur";
  const isPrelive = apiEnvironment !== "production";

  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [query, setQuery] = useState("");
  const [filterTab, setFilterTab] = useState<SearchFilterTab>("all");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [qfResults, setQfResults] = useState<QfSearchResult[]>([]);
  const [page, setPage] = useState(1);
  const [totalResults, setTotalResults] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [isSearchingApi, setIsSearchingApi] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [apiNotice, setApiNotice] = useState<string | null>(null);
  const [preliveCorpus, setPreliveCorpus] = useState<CorpusVerseEntry[]>(
    () => preliveCorpusCache ?? []
  );

  // Load recent searches once
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setRecentSearches(
            parsed.filter((s): s is string => typeof s === "string").slice(0, MAX_RECENT)
          );
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const saveRecentSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((i) => i.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        MAX_RECENT
      );
      try {
        window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      window.localStorage.removeItem(RECENT_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  // Focus input on open; clean up on close
  useEffect(() => {
    if (isOpen) {
      const raf = window.requestAnimationFrame(() => inputRef.current?.focus());
      return () => window.cancelAnimationFrame(raf);
    }
    abortRef.current?.abort();
    setQuery("");
    setFilterTab("all");
    setQfResults([]);
    setPage(1);
    setTotalResults(0);
    setTotalPages(0);
    setApiNotice(null);
    setIsSearchingApi(false);
    setIsLoadingMore(false);
  }, [isOpen]);

  const trimmed = query.trim();
  const aliasResolution = useMemo(() => resolveSearchQuery(trimmed), [trimmed]);
  const effectiveQuery = aliasResolution.expandedQuery;
  const lower = effectiveQuery.toLowerCase();
  const rawLower = trimmed.toLowerCase();

  // Client-side Surah matches
  const surahMatches = useMemo(() => {
    if (trimmed.length < 2) return [];
    const list = QURAN_SURAH_INDEX.filter(
      (s) =>
        s.id === aliasResolution.directSurahId ||
        s.name.toLowerCase().includes(rawLower) ||
        s.arabicName.includes(trimmed) ||
        s.urduName.includes(trimmed) ||
        String(s.id) === trimmed
    );
    return list.slice(0, 8);
  }, [aliasResolution.directSurahId, rawLower, trimmed]);

  // Personal Bookmarks + Notes + Private Journal matches
  const personalMatches = useMemo(() => {
    if (trimmed.length < 2) return { bookmarks: [], journal: [] };
    return {
      bookmarks: bookmarks
        .filter(
          (b) =>
            b.ayahKey.includes(trimmed) ||
            b.surahName.toLowerCase().includes(rawLower) ||
            (b.note?.toLowerCase().includes(rawLower) ?? false) ||
            (b.note?.toLowerCase().includes(lower) ?? false) ||
            (b.translationSnippet?.toLowerCase().includes(lower) ?? false)
        )
        .slice(0, 6),
      journal: journalEntries
        .filter(
          (j) =>
            j.ayahKey.includes(trimmed) ||
            j.surahName.toLowerCase().includes(rawLower) ||
            j.text.toLowerCase().includes(rawLower) ||
            j.text.toLowerCase().includes(lower)
        )
        .slice(0, 6),
    };
  }, [bookmarks, journalEntries, lower, rawLower, trimmed]);

  // Curated Moments & Namaz matches
  const curatedMatches = useMemo(() => {
    if (trimmed.length < 2) return { moments: [], namaz: [] };
    const matchedMoments = momentsData.moments
      .filter(
        (m) =>
          m.title.en.toLowerCase().includes(lower) ||
          m.title.en.toLowerCase().includes(rawLower) ||
          m.title.roman.toLowerCase().includes(rawLower) ||
          m.title.ur.includes(trimmed) ||
          m.subtitle.en.toLowerCase().includes(lower)
      )
      .slice(0, 4);
    const matchedNamaz = namazData.phrases
      .filter(
        (p) =>
          p.title.en.toLowerCase().includes(lower) ||
          p.title.en.toLowerCase().includes(rawLower) ||
          p.title.roman.toLowerCase().includes(rawLower) ||
          p.title.ur.includes(trimmed)
      )
      .slice(0, 4);
    return { moments: matchedMoments, namaz: matchedNamaz };
  }, [lower, rawLower, trimmed]);

  // Local multi-token fallback across loaded + live-fetched Prelive Surah 1–2 verses
  const localLoadedVerseHits: QfSearchResult[] = useMemo(() => {
    if (trimmed.length < 2) return [];

    // Merge currently loaded Surah verses with cached live Prelive Surah 1–2 corpus
    const combined: CorpusVerseEntry[] = [];
    const seenKeys = new Set<string>();
    for (const v of loadedVerses) {
      if (!seenKeys.has(v.verseKey)) {
        seenKeys.add(v.verseKey);
        combined.push({ surahId: activeSurahId, verse: v });
      }
    }
    for (const entry of preliveCorpus) {
      if (!seenKeys.has(entry.verse.verseKey)) {
        seenKeys.add(entry.verse.verseKey);
        combined.push(entry);
      }
    }
    if (combined.length === 0) return [];

    const rawTokens = Array.from(
      new Set(
        [
          ...aliasResolution.matchTokens,
          effectiveQuery,
          trimmed,
        ]
          .map((tok) => tok.trim())
          .filter((tok) => tok.length >= 2)
      )
    );
    const normalizedTokens = rawTokens.map((tok) => ({
      raw: tok,
      lower: tok.toLowerCase(),
      stripped: stripArabicDiacritics(tok),
    }));

    const hits: QfSearchResult[] = [];
    for (const { surahId, verse } of combined) {
      const enLower = verse.translations.en.toLowerCase();
      const urText = verse.translations.ur;
      const urStripped = stripArabicDiacritics(urText);
      const arStripped = stripArabicDiacritics(verse.textUthmani);

      const matchedTokens: string[] = [];
      for (const tok of normalizedTokens) {
        const isAscii = /^[a-z0-9\s'-]+$/i.test(tok.raw);
        if (isAscii) {
          if (enLower.includes(tok.lower)) {
            matchedTokens.push(tok.raw);
          }
        } else if (
          urText.includes(tok.raw) ||
          urStripped.includes(tok.stripped) ||
          arStripped.includes(tok.stripped)
        ) {
          matchedTokens.push(tok.raw);
        }
      }

      if (matchedTokens.length > 0) {
        hits.push({
          verseKey: verse.verseKey,
          surahId,
          ayahNumber: verse.number,
          arabic: verse.textUthmani,
          snippet: isUrdu ? verse.translations.ur : verse.translations.en,
          highlightTokens: matchedTokens,
        });
        if (hits.length >= 16) break;
      }
    }
    return hits;
  }, [
    activeSurahId,
    aliasResolution.matchTokens,
    effectiveQuery,
    isUrdu,
    loadedVerses,
    preliveCorpus,
    trimmed,
  ]);

  // Debounced live QF /api/search with AbortController
  useEffect(() => {
    if (!isOpen || effectiveQuery.length < 2 || aliasResolution.directRef) {
      abortRef.current?.abort();
      setQfResults([]);
      setPage(1);
      setTotalResults(0);
      setTotalPages(0);
      setApiNotice(null);
      setIsSearchingApi(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;

    const timer = window.setTimeout(async () => {
      setIsSearchingApi(true);
      setApiNotice(null);
      try {
        const searchLang = lang === "ur" ? "ur" : "en";
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(effectiveQuery)}&lang=${searchLang}&page=1&size=12`,
          { signal: controller.signal }
        );
        const json = (await res.json()) as {
          results?: QfSearchResult[];
          page?: number;
          totalResults?: number;
          totalPages?: number;
          restrictedByPrelive?: boolean;
          error?: string;
          preliveNote?: string;
        };
        if (controller.signal.aborted) return;
        const results = json.results ?? [];
        setQfResults(results);
        setPage(json.page ?? 1);
        setTotalResults(json.totalResults ?? results.length);
        setTotalPages(json.totalPages ?? 1);
        if (json.restrictedByPrelive || isPrelive) {
          setApiNotice(t.preliveSearchNotice);
        } else {
          setApiNotice(json.error ?? json.preliveNote ?? null);
        }
        // When QF Prelive /search returns 0 hits (e.g. HTTP 404), hydrate live Surah 1–2 corpus once
        if (results.length === 0 && (json.restrictedByPrelive || isPrelive)) {
          const corpus = await fetchPreliveCorpus();
          if (!controller.signal.aborted) {
            setPreliveCorpus(corpus);
          }
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setQfResults([]);
        setApiNotice(
          isPrelive
            ? t.preliveSearchNotice
            : "Unable to reach Quran Foundation search right now."
        );
        if (isPrelive) {
          const corpus = await fetchPreliveCorpus();
          if (!controller.signal.aborted) {
            setPreliveCorpus(corpus);
          }
        }
      } finally {
        if (!controller.signal.aborted) setIsSearchingApi(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [aliasResolution.directRef, effectiveQuery, isOpen, isPrelive, lang, t.preliveSearchNotice]);

  const handleLoadMoreResults = async () => {
    if (isLoadingMore || page >= totalPages) return;
    const nextPage = page + 1;
    setIsLoadingMore(true);
    try {
      const searchLang = lang === "ur" ? "ur" : "en";
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(effectiveQuery)}&lang=${searchLang}&page=${nextPage}&size=12`
      );
      const json = (await res.json()) as {
        results?: QfSearchResult[];
        page?: number;
        totalResults?: number;
        totalPages?: number;
      };
      const fresh = json.results ?? [];
      setQfResults((prev) => {
        const seen = new Set(prev.map((r) => r.verseKey));
        return [...prev, ...fresh.filter((r) => !seen.has(r.verseKey))];
      });
      setPage(json.page ?? nextPage);
      if (typeof json.totalResults === "number") setTotalResults(json.totalResults);
      if (typeof json.totalPages === "number") setTotalPages(json.totalPages);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleJump = (surahId: number, ayahNumber: number) => {
    if (trimmed.length >= 2) saveRecentSearch(trimmed);
    onClose();
    onJumpToAyah(surahId, ayahNumber);
  };

  const handleKeyDownInput = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    if (aliasResolution.directRef) {
      const { surahId, startAyah } = aliasResolution.directRef;
      if (!(isPrelive && surahId > 2)) {
        e.preventDefault();
        handleJump(surahId, startAyah);
      }
      return;
    }
    const firstSurah = surahMatches.find((s) => !(isPrelive && !s.preliveAvailable));
    if (firstSurah) {
      e.preventDefault();
      handleJump(firstSurah.id, 1);
    }
  };

  const displayedVerses =
    qfResults.length > 0 ? qfResults : !isSearchingApi ? localLoadedVerseHits : [];
  const savedCount = personalMatches.bookmarks.length + personalMatches.journal.length;
  const topicsCount = curatedMatches.moments.length + curatedMatches.namaz.length;
  const allCount = displayedVerses.length + surahMatches.length + savedCount + topicsCount;

  const showVerses = filterTab === "all" || filterTab === "verses";
  const showSurahs = filterTab === "all" || filterTab === "surahs";
  const showSaved = filterTab === "all" || filterTab === "saved";
  const showTopics = filterTab === "all" || filterTab === "topics";

  return (
    <SheetShell
      isOpen={isOpen}
      onClose={onClose}
      title={t.searchTitle}
      subtitle={t.searchSubtitle}
      dir={isUrdu ? "rtl" : "ltr"}
      fullHeight
      doneLabel={t.close}
    >
      <div dir="ltr" className="space-y-4">
        {/* Search Input (Auto-Focused + Clear + Enter Jump) */}
        <div className="relative">
          <Search
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 w-4 h-4 text-gold-300/80 ${
              isUrdu ? "right-3.5" : "left-3.5"
            }`}
          />
          <input
            ref={inputRef}
            type="text"
            dir={isUrdu ? "rtl" : "ltr"}
            inputMode="search"
            enterKeyHint="search"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="none"
            autoComplete="off"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setFilterTab("all");
            }}
            onKeyDown={handleKeyDownInput}
            placeholder={t.searchInputPlaceholder}
            className={`w-full min-h-[46px] rounded-2xl border border-gold-300/35 bg-white/[0.05] pl-10 pr-10 text-[#F5EFE2] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-gold-300/70 ${
              isUrdu ? "font-urdu text-[13px] leading-[1.9] py-1" : "text-[13.5px]"
            }`}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className={`absolute top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full text-white/50 hover:text-white ${
                isUrdu ? "left-2.5" : "right-2.5"
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* RICH EMPTY STATE (Recent Searches + Quick Verses + Explore Topics) */}
        {trimmed.length < 2 && (
          <div className="space-y-5 pt-1">
            {recentSearches.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/85">
                    <Clock className="w-3 h-3" />
                    <span>{t.recentSearches}</span>
                  </span>
                  <button
                    type="button"
                    onClick={clearRecentSearches}
                    className="text-[11px] text-white/48 hover:text-gold-200 transition-colors"
                  >
                    {t.clearLabel}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recentSearches.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => setQuery(term)}
                      className="rounded-full border border-[var(--hairline)] bg-white/[0.04] px-3 py-1.5 text-[12px] text-[#F5EFE2] hover:border-gold-300/45 hover:text-gold-200 transition-colors"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-2" dir={isUrdu ? "rtl" : "ltr"}>
              <h3
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[12px] font-semibold text-gold-300/85"
                    : "text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/85"
                }
              >
                {t.quickVerses}
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_VERSES.map((item) => (
                  <button
                    key={item.ref}
                    type="button"
                    onClick={() => handleJump(item.surahId, item.ayah)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-white/[0.04] px-3 py-1.5 text-[#F5EFE2] hover:border-gold-300/45 hover:text-gold-200 transition-colors"
                  >
                    <span
                      className={
                        isUrdu
                          ? "font-urdu text-[12.5px] leading-[1.7] font-medium"
                          : "text-[12px] font-medium"
                      }
                    >
                      {item.name[lang]}
                    </span>
                    <span className="opacity-50 text-[11px]">·</span>
                    <bdi dir="ltr" className="font-sans text-[11.5px] tabular-nums text-gold-300">
                      {item.ref}
                    </bdi>
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-2" dir={isUrdu ? "rtl" : "ltr"}>
              <h3
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[12px] font-semibold text-gold-300/85"
                    : "text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/85"
                }
              >
                {t.exploreTopics}
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {EXPLORE_TOPICS.map((topic) => (
                  <button
                    key={topic.query.en}
                    type="button"
                    onClick={() => setQuery(topic.query[lang])}
                    className={`rounded-full border border-[var(--hairline)] bg-white/[0.04] px-3 py-1.5 text-white/75 hover:border-gold-300/45 hover:text-gold-200 transition-colors ${
                      isUrdu ? "font-urdu text-[12.5px] leading-[1.7]" : "text-[12px]"
                    }`}
                  >
                    {topic.label[lang]}
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* FILTER PILLS (once query >= 2 chars) */}
        {trimmed.length >= 2 && (
          <div
            className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5 pr-3"
            style={{
              WebkitMaskImage:
                "linear-gradient(to right, #000 0%, #000 92%, transparent 100%)",
              maskImage:
                "linear-gradient(to right, #000 0%, #000 92%, transparent 100%)",
            }}
          >
            {(
              [
                { id: "all" as SearchFilterTab, label: t.filterAll, count: allCount },
                { id: "verses" as SearchFilterTab, label: t.filterVerses, count: displayedVerses.length },
                { id: "surahs" as SearchFilterTab, label: t.filterSurahs, count: surahMatches.length },
                { id: "saved" as SearchFilterTab, label: t.filterSaved, count: savedCount },
                { id: "topics" as SearchFilterTab, label: t.filterTopics, count: topicsCount },
              ] as const
            ).map((pill) => {
              const active = filterTab === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilterTab(pill.id)}
                  className={`shrink-0 inline-flex min-h-[30px] items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition-colors ${
                    active
                      ? "bg-[var(--tab-active-bg)] border-[var(--tab-active-border)] text-gold-100"
                      : "bg-white/[0.04] border-[var(--hairline)] text-white/58 hover:text-white"
                  }`}
                >
                  <span className={isUrdu ? "font-urdu text-[12px] leading-[1.35]" : ""}>
                    {pill.label}
                  </span>
                  <span className="text-[10px] opacity-70 tabular-nums">{pill.count}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Transparent Alias Expansion Hint */}
        {aliasResolution.wasExpanded && aliasResolution.aliasLabel && (
          <p className="text-[11.5px] text-white/55">
            {t.showingResultsFor}{" "}
            <span className="font-medium text-gold-200">
              &ldquo;{aliasResolution.aliasLabel}&rdquo;
            </span>
          </p>
        )}

        {/* 1. DIRECT VERSE REFERENCE JUMP (supports 2:255, 2.255, 2 255, 2:285-286, kursi) */}
        {aliasResolution.directRef && (
          <button
            type="button"
            disabled={isPrelive && aliasResolution.directRef.surahId > 2}
            onClick={() =>
              handleJump(aliasResolution.directRef!.surahId, aliasResolution.directRef!.startAyah)
            }
            className="gold-cta w-full flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left disabled:opacity-45"
          >
            <div className="min-w-0">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] opacity-75">
                {t.directVerseJump}
              </p>
              <p className="text-[14px] font-semibold truncate">
                {t.jumpTo} {QURAN_SURAH_MAP[aliasResolution.directRef.surahId]?.name}{" "}
                {aliasResolution.directRef.surahId}:{aliasResolution.directRef.startAyah}
                {aliasResolution.directRef.endAyah
                  ? `–${aliasResolution.directRef.endAyah}`
                  : ""}
              </p>
              {isPrelive && aliasResolution.directRef.surahId > 2 && (
                <p className="text-[11px] opacity-80">{t.availableOnProduction}</p>
              )}
            </div>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        )}

        {/* 2. SURAH MATCHES */}
        {showSurahs && surahMatches.length > 0 && (
          <section className="space-y-1.5">
            <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/85">
              {t.surahs}
            </h3>
            <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
              {surahMatches.map((s) => {
                const locked = isPrelive && !s.preliveAvailable;
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={locked}
                    onClick={() => handleJump(s.id, 1)}
                    className={`w-full flex items-center justify-between gap-3 py-2.5 text-left ${
                      locked ? "opacity-45 cursor-not-allowed" : "hover:opacity-90"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[#F5EFE2]">
                        {s.id}. {s.name}
                      </p>
                      <p className="text-[11px] text-white/45">
                        {s.ayahCount} {t.ayahs} {locked ? `· ${t.productionOnly}` : ""}
                      </p>
                    </div>
                    <span dir="rtl" lang="ar" className="font-arabic text-[16px] text-gold-200">
                      {s.arabicName}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 3. PERSONAL BOOKMARKS, NOTES & PRIVATE JOURNAL */}
        {showSaved && savedCount > 0 && (
          <section className="space-y-1.5">
            <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/85">
              {t.yourBookmarksAndJournal}
            </h3>
            <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
              {personalMatches.bookmarks.map((b) => (
                <button
                  key={`bm-${b.ayahKey}`}
                  type="button"
                  onClick={() => handleJump(b.surahId, b.ayahNumber)}
                  className="w-full py-2.5 text-left space-y-0.5 hover:opacity-90"
                >
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#F5EFE2]">
                      <Bookmark className="w-3.5 h-3.5 text-gold-300" />
                      <span>{b.surahName}</span>
                    </span>
                    <span className="tabular-nums text-gold-300">{b.ayahKey}</span>
                  </div>
                  {b.note && (
                    <p className="text-[11.5px] italic text-white/62 line-clamp-1">
                      {renderHighlightedSnippet(b.note, [], trimmed)}
                    </p>
                  )}
                </button>
              ))}
              {personalMatches.journal.map((j) => (
                <button
                  key={`jr-${j.ayahKey}`}
                  type="button"
                  onClick={() => handleJump(j.surahId, j.ayahNumber)}
                  className="w-full py-2.5 text-left space-y-0.5 hover:opacity-90"
                >
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#F5EFE2]">
                      <BookText className="w-3.5 h-3.5 text-gold-300" />
                      <span>
                        {t.journal} · {j.surahName}
                      </span>
                    </span>
                    <span className="tabular-nums text-gold-300">{j.ayahKey}</span>
                  </div>
                  <p className="text-[11.5px] text-white/68 line-clamp-2">
                    {renderHighlightedSnippet(j.text, [], trimmed)}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 4. CURATED MOMENTS & NAMAZ */}
        {showTopics && topicsCount > 0 && (
          <section className="space-y-1.5">
            <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/85">
              {t.momentsAndNamaz}
            </h3>
            <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
              {curatedMatches.moments.map((m) => {
                const locked = isPrelive && !m.preliveAvailable;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={locked}
                    onClick={() => handleJump(m.surahId, m.ayahNumber)}
                    className={`w-full py-2.5 flex items-center justify-between gap-2 text-left ${
                      locked ? "opacity-45" : ""
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 text-[13px] text-[#F5EFE2]">
                      <Heart className="w-3.5 h-3.5 text-gold-300/80" />
                      <span>{m.title[lang]}</span>
                    </span>
                    <span className="text-[11.5px] tabular-nums text-gold-300">{m.verseKey}</span>
                  </button>
                );
              })}
              {curatedMatches.namaz.map((p) => (
                <div
                  key={p.id}
                  className="py-2.5 flex items-center gap-2 text-[13px] text-white/75"
                >
                  <Compass className="w-3.5 h-3.5 text-gold-300/75" />
                  <span>{p.title[lang]}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 5. LIVE QURAN VERSES (with Calm Skeleton + Bookmark Toggle + Load More) */}
        {showVerses && trimmed.length >= 2 && !aliasResolution.directRef && (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/85">
                {t.quranVerses}
              </h3>
              {isSearchingApi && <Loader2 className="w-3.5 h-3.5 animate-spin text-gold-300" />}
            </div>

            {apiNotice && (
              <p
                dir={isUrdu ? "rtl" : "ltr"}
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[11.5px] text-[var(--ink-muted)] text-right"
                    : "text-[11px] leading-relaxed text-[var(--ink-muted)]"
                }
              >
                {apiNotice}
              </p>
            )}

            {/* Calm Inline Skeleton while Fetching */}
            {isSearchingApi && qfResults.length === 0 && (
              <div className="space-y-3 py-2">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="space-y-2 border-t border-[var(--hairline)] pt-3 animate-pulse"
                  >
                    <div className="h-3 w-32 rounded bg-white/[0.08]" />
                    <div className="ml-auto h-4 w-4/5 rounded bg-white/[0.06]" />
                    <div className="h-3 w-full rounded bg-white/[0.05]" />
                  </div>
                ))}
              </div>
            )}

            {!isSearchingApi && displayedVerses.length === 0 && !apiNotice && (
              <p className="text-[12px] text-white/48 py-2">{t.noMatchingVerses}</p>
            )}

            {displayedVerses.length > 0 && (
              <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
                {displayedVerses.map((r) => {
                  const locked = isPrelive && r.surahId > 2;
                  const meta = QURAN_SURAH_MAP[r.surahId];
                  const saved = isBookmarked(r.verseKey);
                  return (
                    <div
                      key={r.verseKey}
                      className={`py-3 space-y-1.5 ${locked ? "opacity-50" : ""}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => handleJump(r.surahId, r.ayahNumber)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-semibold text-[#F5EFE2] hover:border-gold-300/45 disabled:cursor-not-allowed"
                        >
                          <span>{meta?.name ?? `Surah ${r.surahId}`}</span>
                          <span className="text-gold-300 tabular-nums">· {r.verseKey}</span>
                          {locked && <span className="text-white/45">· {t.productionShort}</span>}
                        </button>

                        {!locked && (
                          <button
                            type="button"
                            onClick={() =>
                              toggleBookmark({
                                ayahKey: r.verseKey,
                                surahId: r.surahId,
                                ayahNumber: r.ayahNumber,
                                surahName: meta ? `Surah ${meta.name}` : `Surah ${r.surahId}`,
                                arabicSnippet: r.arabic,
                                translationSnippet: r.snippet,
                              })
                            }
                            aria-label={saved ? `Remove bookmark ${r.verseKey}` : `Bookmark ${r.verseKey}`}
                            className={`flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/[0.06] transition-colors ${
                              saved ? "text-[#E3C27A]" : "text-white/45 hover:text-gold-200"
                            }`}
                          >
                            <Bookmark className={`w-3.5 h-3.5 ${saved ? "fill-current" : ""}`} />
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={locked}
                        onClick={() => handleJump(r.surahId, r.ayahNumber)}
                        className="w-full text-left space-y-1 disabled:cursor-not-allowed"
                      >
                        {r.arabic && (
                          <p
                            dir="rtl"
                            lang="ar"
                            className="font-arabic text-right text-[18px] leading-[2] text-[#F7EFE0]/92 line-clamp-2"
                          >
                            {r.arabic}
                          </p>
                        )}
                        {r.snippet && (
                          <p className="text-[12px] leading-relaxed text-white/65 line-clamp-2">
                            {renderHighlightedSnippet(
                              r.snippet,
                              r.highlightTokens ?? [],
                              effectiveQuery
                            )}
                          </p>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Load More Results Pagination */}
            {qfResults.length > 0 && totalPages > page && (
              <div className="pt-2 flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  disabled={isLoadingMore}
                  onClick={() => void handleLoadMoreResults()}
                  className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-[var(--hairline)] bg-white/[0.04] px-4 text-[12px] font-medium text-gold-200 hover:bg-white/[0.08] disabled:opacity-50"
                >
                  {isLoadingMore ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : null}
                  <span>{t.loadMoreResults}</span>
                </button>
                <span className="text-[10.5px] text-white/45 tabular-nums">
                  {t.showingLabel} {qfResults.length} {t.ofWord} {totalResults}
                </span>
              </div>
            )}
          </section>
        )}
      </div>
    </SheetShell>
  );
}
