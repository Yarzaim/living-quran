"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import {
  DEFAULT_SURAH_ID,
  getSeerahForSurah,
  isValidSurahId,
} from "@/data/surahs";
import { useSettings } from "@/context/SettingsContext";
import { useBookmarks } from "@/context/BookmarksContext";
import { useJournal } from "@/context/JournalContext";
import { useProgress } from "@/context/ProgressContext";
import { useAudioRecitation } from "@/hooks/useAudioRecitation";
import type {
  ApiVerseItem,
  DataProvider,
  RomanSourceType,
  SurahApiResponse,
} from "@/types/surah";
import { HomeView } from "./HomeView";
import { PwaManager } from "./PwaManager";
import { SearchSheet } from "./SearchSheet";
import { WordTooltip } from "./WordTooltip";
import { GlanceHeader } from "./GlanceHeader";
import { MoodReader } from "./MoodReader";
import { AudioCapsule } from "./AudioCapsule";
import { ExpandedPlayerTimelineSheet } from "./ExpandedPlayerTimelineSheet";
import { BookmarksSheet } from "./BookmarksSheet";
import { SurahPickerSheet } from "./SurahPickerSheet";
import { StoryCardSheet } from "./StoryCardSheet";
import { TafsirDrawer } from "./TafsirDrawer";
import { SettingsSheet, type ResourceOption, type ResourcesCatalog } from "./SettingsSheet";
import { CreditsModal } from "./CreditsModal";

const ShareCardSheet = dynamic(
  () => import("./ShareCardSheet").then((m) => m.ShareCardSheet),
  { ssr: false }
);

const STORAGE_SURAH_KEY = "living_quran_active_surah";
const LEGACY_MODE_KEY = "living_quran_reader_mode";
const legacyAyahKey = (surahId: number) => `living_quran_active_ayah_${surahId}`;

const EMPTY_CATALOG: ResourcesCatalog = {
  englishTranslations: [],
  urduTranslations: [],
  englishTafsirs: [],
  urduTafsirs: [],
  reciters: [],
};

function buildFallbackVerses(chapterId: number, count: number): ApiVerseItem[] {
  const previewCount = Math.min(count, 11);
  return Array.from({ length: previewCount }, (_, idx) => {
    const num = idx + 1;
    return {
      number: num,
      verseKey: `${chapterId}:${num}`,
      textUthmani: `آية ${num} — [بانتظار الاتصال بواجهة Quran Foundation API]`,
      textIndopakNastaleeq: "",
      pronunciation: "",
      translations: {
        en: `[Ayah ${num} — Live verified English translation loads from /api/surah/${chapterId}]`,
        roman: "",
        ur: `[آیت ${num} — تصدیق شدہ اردو ترجمہ قرآن فاؤنڈیشن اے پی آئی سے لوڈ ہوگا]`,
      },
      tafsirs: { en: [], ur: [] },
    };
  });
}

export function LivingQuranApp() {
  const { settings, hydrated: settingsHydrated, updateSetting } = useSettings();
  const { bookmarks, lastRead, updateLastRead, clearLastRead } = useBookmarks();
  const { entries: journalEntries } = useJournal();
  const { recordSurahOpen, recordAyahVisit, clearProgress } = useProgress();

  const [activeScreen, setActiveScreen] = useState<"home" | "reader">("home");
  const [activeSurahId, setActiveSurahId] = useState<number>(DEFAULT_SURAH_ID);
  const [activeAyah, setActiveAyah] = useState<number>(1);
  const [selectedWordContext, setSelectedWordContext] = useState<{
    ayahNumber: number;
    wordIndex: number;
  } | null>(null);
  const [savedAyahBySurah, setSavedAyahBySurah] = useState<Record<number, number>>({});
  const [isReaderScrolled, setIsReaderScrolled] = useState(false);
  const [isOpenerVisible, setIsOpenerVisible] = useState(true);
  const [scrollToAyahRequest, setScrollToAyahRequest] = useState<{
    ayah: number;
    nonce: number;
  } | null>(null);
  const [pendingAutoPlay, setPendingAutoPlay] = useState<{
    surahId: number;
    ayah: number;
  } | null>(null);
  const pendingJumpRef = useRef<{
    surahId: number;
    ayah: number;
    openShareAfter?: boolean;
  } | null>(null);

  // Sheets
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSurahSheetOpen, setIsSurahSheetOpen] = useState(false);
  const [isBookmarksOpen, setIsBookmarksOpen] = useState(false);
  const [isPlayerTimelineOpen, setIsPlayerTimelineOpen] = useState(false);
  const [isStoryOpen, setIsStoryOpen] = useState(false);
  const [isTafsirOpen, setIsTafsirOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCreditsOpen, setIsCreditsOpen] = useState(false);
  const [isShareCardOpen, setIsShareCardOpen] = useState(false);
  const [surahHydrated, setSurahHydrated] = useState(false);

  // Live QF API state
  const [apiData, setApiData] = useState<SurahApiResponse | null>(null);
  const [loadedVerses, setLoadedVerses] = useState<ApiVerseItem[]>([]);
  const [catalog, setCatalog] = useState<ResourcesCatalog>(EMPTY_CATALOG);
  const [isLoadingApi, setIsLoadingApi] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const seerah = useMemo(() => getSeerahForSurah(activeSurahId), [activeSurahId]);
  const lang = settings.lang;
  const hydrated = settingsHydrated && surahHydrated;

  const fallbackVerses = useMemo(
    () => buildFallbackVerses(seerah.id, seerah.ayahCount),
    [seerah.id, seerah.ayahCount]
  );

  // Restore last active Surah (with one-time migration read of legacy per-surah keys)
  useEffect(() => {
    try {
      window.localStorage.removeItem(LEGACY_MODE_KEY);

      const savedMap: Record<number, number> = {};
      for (const id of [1, 2, 93]) {
        const raw = window.localStorage.getItem(legacyAyahKey(id));
        if (raw) {
          const parsed = Number.parseInt(raw, 10);
          if (parsed >= 1 && parsed <= getSeerahForSurah(id).ayahCount) {
            savedMap[id] = parsed;
          }
        }
      }
      if (lastRead && isValidSurahId(lastRead.surahId)) {
        savedMap[lastRead.surahId] = lastRead.ayahNumber;
      }
      setSavedAyahBySurah(savedMap);

      const savedSurahRaw = window.localStorage.getItem(STORAGE_SURAH_KEY);
      let resolvedSurah = DEFAULT_SURAH_ID;
      if (savedSurahRaw) {
        const parsedSurah = Number.parseInt(savedSurahRaw, 10);
        if (isValidSurahId(parsedSurah)) {
          resolvedSurah = parsedSurah;
        }
      } else if (lastRead && isValidSurahId(lastRead.surahId)) {
        resolvedSurah = lastRead.surahId;
      }
      setActiveSurahId(resolvedSurah);
      setActiveAyah(savedMap[resolvedSurah] ?? 1);
    } catch {
      // Ignore storage errors
    } finally {
      setSurahHydrated(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Record gentle Surah visit when user enters Reader screen
  useEffect(() => {
    if (!hydrated || activeScreen !== "reader") return;
    recordSurahOpen(activeSurahId);
  }, [activeScreen, activeSurahId, hydrated, recordSurahOpen]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_SURAH_KEY, String(activeSurahId));
    } catch {
      // Ignore
    }
  }, [activeSurahId, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    setSavedAyahBySurah((prev) => ({ ...prev, [activeSurahId]: activeAyah }));
  }, [activeSurahId, activeAyah, hydrated]);

  // Load live Quran Foundation resource catalog once for Settings & Share Audio Clips
  useEffect(() => {
    let cancelled = false;
    fetch("/api/resources")
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          json: {
            translations?: { english?: ResourceOption[]; urdu?: ResourceOption[] };
            tafsirs?: ResourceOption[];
            reciters?: ResourceOption[];
          } | null
        ) => {
          if (cancelled || !json) return;
          const allTafsirs = json.tafsirs ?? [];
          setCatalog({
            englishTranslations: json.translations?.english ?? [],
            urduTranslations: json.translations?.urdu ?? [],
            englishTafsirs: allTafsirs.filter(
              (t) => t.language_name?.toLowerCase() === "english"
            ),
            urduTafsirs: allTafsirs.filter((t) => t.language_name?.toLowerCase() === "urdu"),
            reciters: json.reciters ?? [],
          });
        }
      )
      .catch(() => {
        // Keep empty catalog if offline
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const buildSurahQuery = useCallback(
    (page: number) => {
      const params = new URLSearchParams({
        page: String(page),
        per_page: "50",
        word_lang: settings.lang === "ur" ? "ur" : "en",
      });
      if (settings.enTranslationId) params.set("en_tr_id", String(settings.enTranslationId));
      if (settings.urTranslationId) params.set("ur_tr_id", String(settings.urTranslationId));
      if (settings.enTafsirId) params.set("en_tafsir_id", String(settings.enTafsirId));
      if (settings.urTafsirId) params.set("ur_tafsir_id", String(settings.urTafsirId));
      if (settings.reciterId) params.set("reciter_id", String(settings.reciterId));
      return params.toString();
    },
    [
      settings.lang,
      settings.enTranslationId,
      settings.urTranslationId,
      settings.enTafsirId,
      settings.urTafsirId,
      settings.reciterId,
    ]
  );

  // Fetch Page 1 for active Surah & selected editions
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    setIsLoadingApi(true);
    setLoadedVerses([]);
    setIsReaderScrolled(false);

    async function loadSurahPage1() {
      try {
        const res = await fetch(`/api/surah/${activeSurahId}?${buildSurahQuery(1)}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as SurahApiResponse;
        if (cancelled) return;

        setApiData(json);
        if (json.configured && json.verses && json.verses.length > 0) {
          setLoadedVerses(json.verses);
        } else {
          setActiveAyah(1);
        }
      } catch {
        if (!cancelled) {
          setApiData({
            configured: false,
            provider: "unconfigured",
            error: `Network error contacting /api/surah/${activeSurahId}.`,
          });
          setActiveAyah(1);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingApi(false);
        }
      }
    }

    void loadSurahPage1();
    return () => {
      cancelled = true;
    };
  }, [activeSurahId, hydrated, reloadNonce, buildSurahQuery]);

  // Pagination: load up to targetPage (or next single page) while strictly preserving page 1's chapterInfo, audio (286 timestamps), and credits
  const loadPagesUpTo = useCallback(
    async (surahId: number, startPage: number, targetPage: number) => {
      if (startPage > targetPage) return;
      setIsLoadingMore(true);
      try {
        for (let page = startPage; page <= targetPage; page++) {
          const res = await fetch(`/api/surah/${surahId}?${buildSurahQuery(page)}`, {
            cache: "no-store",
          });
          const json = (await res.json()) as SurahApiResponse;
          if (!json.configured || !json.verses || json.verses.length === 0) break;

          setLoadedVerses((prev) => {
            const seen = new Set(prev.map((v) => v.number));
            const fresh = json.verses!.filter((v) => !seen.has(v.number));
            return [...prev, ...fresh];
          });
          setApiData((prev) =>
            prev
              ? {
                  ...prev,
                  pagination: json.pagination ?? prev.pagination,
                  chapterInfo: prev.chapterInfo,
                  audio: prev.audio,
                  credits: prev.credits,
                }
              : json
          );
          if (!json.pagination?.nextPage) break;
        }
      } finally {
        setIsLoadingMore(false);
      }
    },
    [buildSurahQuery]
  );

  const handleLoadMore = useCallback(async () => {
    const nextPage = apiData?.pagination?.nextPage;
    if (!nextPage || isLoadingMore) return;
    await loadPagesUpTo(activeSurahId, nextPage, nextPage);
  }, [activeSurahId, apiData?.pagination?.nextPage, isLoadingMore, loadPagesUpTo]);

  // Execute any queued cross-Surah or paginated jump (e.g. jumping to 2:60 from Bookmarks or Last Read)
  useEffect(() => {
    const pending = pendingJumpRef.current;
    if (!pending || isLoadingApi || pending.surahId !== activeSurahId) return;
    if (!apiData?.configured || loadedVerses.length === 0) return;

    const targetAyah = Math.min(seerah.ayahCount, Math.max(1, pending.ayah));
    const maxLoadedAyah = loadedVerses[loadedVerses.length - 1]?.number ?? 0;

    if (targetAyah > maxLoadedAyah && apiData.pagination?.nextPage && !isLoadingMore) {
      const targetPage = Math.ceil(targetAyah / 50);
      void loadPagesUpTo(activeSurahId, apiData.pagination.nextPage, targetPage);
      return;
    }

    if (targetAyah <= maxLoadedAyah || !apiData.pagination?.nextPage) {
      pendingJumpRef.current = null;
      setActiveAyah(targetAyah);
      updateLastRead({
        ayahKey: `${activeSurahId}:${targetAyah}`,
        surahId: activeSurahId,
        ayahNumber: targetAyah,
        surahName: seerah.title.en,
      });
      setScrollToAyahRequest({ ayah: targetAyah, nonce: Date.now() });
      if (pending.openShareAfter) {
        setIsShareCardOpen(true);
      }
    }
  }, [
    activeSurahId,
    apiData,
    isLoadingApi,
    isLoadingMore,
    loadedVerses,
    loadPagesUpTo,
    seerah.ayahCount,
    seerah.title.en,
    updateLastRead,
  ]);

  const handleRetryApi = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  const handleClearProgressAndCache = useCallback(() => {
    try {
      window.localStorage.removeItem(STORAGE_SURAH_KEY);
      window.localStorage.removeItem(legacyAyahKey(1));
      window.localStorage.removeItem(legacyAyahKey(2));
      window.localStorage.removeItem(legacyAyahKey(93));
    } catch {
      // Ignore
    }
    clearLastRead();
    clearProgress();
    setSavedAyahBySurah({});
    setActiveSurahId(DEFAULT_SURAH_ID);
    setActiveAyah(1);
    setReloadNonce((n) => n + 1);
  }, [clearLastRead, clearProgress]);

  const closeAllSheets = useCallback(() => {
    setIsSearchOpen(false);
    setIsSurahSheetOpen(false);
    setIsBookmarksOpen(false);
    setIsPlayerTimelineOpen(false);
    setIsStoryOpen(false);
    setIsTafsirOpen(false);
    setIsSettingsOpen(false);
    setIsCreditsOpen(false);
    setIsShareCardOpen(false);
    setSelectedWordContext(null);
  }, []);

  const handleSelectSurah = useCallback(
    (nextId: number) => {
      if (!isValidSurahId(nextId)) return;
      closeAllSheets();
      setActiveScreen("reader");
      recordSurahOpen(nextId);
      if (nextId === activeSurahId) return;
      setScrollToAyahRequest(null);
      setActiveSurahId(nextId);
      setActiveAyah(savedAyahBySurah[nextId] ?? 1);
    },
    [activeSurahId, closeAllSheets, recordSurahOpen, savedAyahBySurah]
  );

  const handleSelectAyah = useCallback(
    (ayahNumber: number) => {
      setActiveAyah(ayahNumber);
      const ayahKey = `${activeSurahId}:${ayahNumber}`;
      recordAyahVisit(activeSurahId, ayahKey);
      updateLastRead({
        ayahKey,
        surahId: activeSurahId,
        ayahNumber,
        surahName: seerah.title.en,
      });
    },
    [activeSurahId, recordAyahVisit, seerah.title.en, updateLastRead]
  );

  const handleJumpToAyah = useCallback(
    (targetSurahId: number, ayahNumber: number, openShareAfter = false) => {
      if (!isValidSurahId(targetSurahId)) return;
      const targetMeta = getSeerahForSurah(targetSurahId);
      const safeAyah = Math.min(targetMeta.ayahCount, Math.max(1, ayahNumber));
      closeAllSheets();
      setActiveScreen("reader");
      recordSurahOpen(targetSurahId);
      recordAyahVisit(targetSurahId, `${targetSurahId}:${safeAyah}`);
      pendingJumpRef.current = {
        surahId: targetSurahId,
        ayah: safeAyah,
        openShareAfter,
      };
      if (targetSurahId !== activeSurahId) {
        setActiveSurahId(targetSurahId);
        setActiveAyah(safeAyah);
      } else {
        const maxLoaded = loadedVerses[loadedVerses.length - 1]?.number ?? 0;
        if (safeAyah <= maxLoaded) {
          pendingJumpRef.current = null;
          setActiveAyah(safeAyah);
          updateLastRead({
            ayahKey: `${targetSurahId}:${safeAyah}`,
            surahId: targetSurahId,
            ayahNumber: safeAyah,
            surahName: targetMeta.title.en,
          });
          setScrollToAyahRequest({ ayah: safeAyah, nonce: Date.now() });
          if (openShareAfter) {
            setIsShareCardOpen(true);
          }
        } else if (apiData?.pagination?.nextPage && !isLoadingMore) {
          const targetPage = Math.ceil(safeAyah / 50);
          void loadPagesUpTo(targetSurahId, apiData.pagination.nextPage, targetPage);
        }
      }
    },
    [
      activeSurahId,
      apiData?.pagination?.nextPage,
      closeAllSheets,
      isLoadingMore,
      loadedVerses,
      loadPagesUpTo,
      recordAyahVisit,
      recordSurahOpen,
      updateLastRead,
    ]
  );

  const hasLiveVerses = Boolean(apiData?.configured && loadedVerses.length > 0);
  const verses = hasLiveVerses ? loadedVerses : fallbackVerses;
  const totalVerses = apiData?.pagination?.totalRecords ?? seerah.ayahCount;
  const hasMorePages = Boolean(apiData?.pagination?.nextPage);

  // On-demand live audio playback (no permanent bottom dock) + Lock-Screen Media Session
  const audio = useAudioRecitation({
    surahId: activeSurahId,
    surahTitle: seerah.title.en,
    reciterName: apiData?.audio?.reciterName ?? "",
    audioUrl: apiData?.audio?.audioUrl ?? "",
    timestamps: apiData?.audio?.timestamps ?? [],
    totalAyahs: totalVerses,
    activeAyah,
    playbackSpeed: settings.playbackSpeed,
    autoAdvance: settings.autoAdvance,
    repeatMode: settings.repeatMode,
    onAyahChange: handleSelectAyah,
  });

  // Start on-demand recitation after quick-listen jump from Home Hero card
  useEffect(() => {
    if (!pendingAutoPlay) return;
    if (
      activeScreen !== "reader" ||
      activeSurahId !== pendingAutoPlay.surahId ||
      isLoadingApi ||
      loadedVerses.length === 0
    ) {
      return;
    }
    const target = pendingAutoPlay.ayah;
    setPendingAutoPlay(null);
    audio.playFromAyah(target);
  }, [activeScreen, activeSurahId, audio, isLoadingApi, loadedVerses.length, pendingAutoPlay]);

  // Auto-load missing pages of Surah 2 smoothly if audio recitation approaches or jumps past loaded verses
  useEffect(() => {
    const nextPage = apiData?.pagination?.nextPage;
    if (!audio.isSessionActive || !nextPage || isLoadingMore) return;
    const maxLoaded = loadedVerses[loadedVerses.length - 1]?.number ?? 0;
    if (maxLoaded > 0 && activeAyah >= maxLoaded - 2) {
      const targetPage = Math.max(nextPage, Math.ceil((activeAyah + 2) / 50));
      void loadPagesUpTo(activeSurahId, nextPage, targetPage);
    }
  }, [
    activeAyah,
    activeSurahId,
    apiData?.pagination?.nextPage,
    audio.isSessionActive,
    isLoadingMore,
    loadedVerses,
    loadPagesUpTo,
  ]);

  const isApiConfigured = Boolean(apiData?.configured);
  const provider: DataProvider =
    apiData?.provider ?? (isApiConfigured ? "quran-foundation" : "unconfigured");
  const isFallbackPreview = Boolean(apiData?.isFallbackPreview);
  const hasLocalRoman = Object.keys(seerah.romanUrduLocal ?? {}).length > 0;
  const romanSource: RomanSourceType = hasLocalRoman
    ? "local-seerah"
    : apiData?.romanSource ?? "unavailable";
  const surfacedError = apiData?.error ? apiData.error : undefined;

  const activeVerse = verses.find((v) => v.number === activeAyah);
  const selectedWordVerse = selectedWordContext
    ? verses.find((v) => v.number === selectedWordContext.ayahNumber) ?? null
    : null;
  const selectedWordList = selectedWordVerse?.words ?? [];
  const selectedWord =
    selectedWordContext && selectedWordList[selectedWordContext.wordIndex]
      ? selectedWordList[selectedWordContext.wordIndex]
      : null;

  const isAnySheetOpen =
    isSearchOpen ||
    isSurahSheetOpen ||
    isBookmarksOpen ||
    isPlayerTimelineOpen ||
    isStoryOpen ||
    isTafsirOpen ||
    isSettingsOpen ||
    isCreditsOpen ||
    isShareCardOpen;

  const useIndoPak =
    settings.arabicScript === "indopak" ||
    (settings.arabicScript === "auto" && lang === "ur");

  const dataTheme = (() => {
    if (settings.theme === "parchment") return "parchment";
    if (settings.theme === "madani") return "madani";
    if (settings.theme === "auto" && seerah.eraTheme === "madani") return "madani";
    return "dark";
  })();

  const atmosphereClass = (() => {
    if (dataTheme === "parchment") return "theme-parchment parchment-atmosphere";
    if (dataTheme === "madani") return "theme-madani madani-atmosphere";
    return "theme-dark obsidian-atmosphere";
  })();

  return (
    <main
      data-theme={dataTheme}
      className="desktop-stage min-h-[100dvh] w-full flex items-center justify-center sm:p-6"
    >
      {/* Pure Full-Screen Book / Mushaf Mobile Frame */}
      <div
        data-theme={dataTheme}
        className={`${atmosphereClass} relative flex h-[100dvh] w-full flex-col overflow-hidden transition-[background] duration-300 sm:h-[852px] sm:max-h-[92dvh] sm:max-w-[430px] sm:rounded-[44px] sm:border sm:border-[var(--hairline)]`}
      >
        <PwaManager />
        {activeScreen === "home" ? (
          <HomeView
            apiEnvironment={apiData?.environment}
            onOpenSurahAyah={(surahId, ayahNum) => handleJumpToAyah(surahId, ayahNum, false)}
            onListenSurahAyah={(surahId, ayahNum) => {
              handleJumpToAyah(surahId, ayahNum, false);
              setPendingAutoPlay({ surahId, ayah: ayahNum });
            }}
            onShareSurahAyah={(surahId, ayahNum) => {
              audio.pause();
              handleJumpToAyah(surahId, ayahNum, true);
            }}
            onOpenSurahPicker={() => {
              closeAllSheets();
              setIsSurahSheetOpen(true);
            }}
            onOpenSearch={() => {
              closeAllSheets();
              setIsSearchOpen(true);
            }}
            onOpenBookmarks={() => {
              closeAllSheets();
              setIsBookmarksOpen(true);
            }}
            onOpenSettings={() => {
              closeAllSheets();
              setIsSettingsOpen(true);
            }}
          />
        ) : (
          <>
            {/* Scroll-Reactive Top Header (`Home` + Scroll-In `<Surah Name> ⌄` | `Translation` + `Search` + `Bookmark` + `Settings`) */}
            <GlanceHeader
              seerah={seerah}
              lang={lang}
              activeAyah={activeAyah}
              totalAyahs={totalVerses}
              showTranslation={settings.showTranslation}
              isScrolled={isReaderScrolled}
              showTitleInHeader={!isOpenerVisible}
              hasBookmarks={bookmarks.length > 0 || journalEntries.length > 0}
              isSearchOpen={isSearchOpen}
              isBookmarksOpen={isBookmarksOpen}
              isSettingsOpen={isSettingsOpen}
              reducedMotion={settings.reducedMotion}
              onGoHome={() => {
                closeAllSheets();
                setActiveScreen("home");
              }}
              onOpenSurahs={() => {
                closeAllSheets();
                setIsSurahSheetOpen(true);
              }}
              onOpenSearch={() => {
                closeAllSheets();
                setIsSearchOpen(true);
              }}
              onOpenBookmarks={() => {
                closeAllSheets();
                setIsBookmarksOpen(true);
              }}
              onOpenSettings={() => {
                closeAllSheets();
                setIsSettingsOpen(true);
              }}
              onSelectTranslationMode={(mode) => {
                if (mode === "off") {
                  updateSetting("showTranslation", false);
                } else {
                  updateSetting("lang", mode);
                  updateSetting("showTranslation", true);
                }
              }}
            />

            {/* Full-Height Book / Mushaf Reader (100% Dock-Free) */}
            <AnimatePresence mode="wait">
              <motion.div
                key={`book-${activeSurahId}`}
                initial={settings.reducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: settings.reducedMotion ? 0 : 0.2, ease: "easeOut" }}
                className="flex flex-1 min-h-0 flex-col"
              >
                <MoodReader
                  seerah={seerah}
                  verses={verses}
                  totalVerses={totalVerses}
                  hasMorePages={hasMorePages}
                  isLoadingMore={isLoadingMore}
                  isLoading={isLoadingApi}
                  isApiConfigured={isApiConfigured}
                  isFallbackPreview={isFallbackPreview}
                  fallbackNotice={apiData?.fallbackNotice}
                  romanSource={romanSource}
                  apiError={surfacedError}
                  diagnostic={apiData?.diagnostic}
                  isBlurred={isAnySheetOpen}
                  playingAyah={audio.isSessionActive ? activeAyah : null}
                  activeWordSelection={selectedWordContext}
                  isAudioPlaying={audio.isPlaying}
                  isAudioCapsuleVisible={audio.isSessionActive && !selectedWord}
                  scrollToAyahRequest={scrollToAyahRequest}
                  onSelectAyah={handleSelectAyah}
                  onSelectWord={(ayahNumber, wordIndex) =>
                    setSelectedWordContext({ ayahNumber, wordIndex })
                  }
                  onOpenSurahs={() => {
                    closeAllSheets();
                    setIsSurahSheetOpen(true);
                  }}
                  onOpenerVisibilityChange={setIsOpenerVisible}
                  onToggleListen={() => {
                    const startAyah =
                      lastRead && lastRead.surahId === activeSurahId
                        ? lastRead.ayahNumber
                        : activeAyah;
                    audio.togglePlay(startAyah);
                  }}
                  onPlayFromAyah={(ayahNum) => audio.playFromAyah(ayahNum)}
                  onOpenStory={() => {
                    closeAllSheets();
                    setIsStoryOpen(true);
                  }}
                  onOpenShare={() => {
                    audio.pause();
                    closeAllSheets();
                    setIsShareCardOpen(true);
                  }}
                  onRetry={handleRetryApi}
                  onLoadMore={handleLoadMore}
                  onScrollChange={setIsReaderScrolled}
                />
              </motion.div>
            </AnimatePresence>

            {/* On-Demand Slim Floating Audio Capsule (shown ONLY while playing or paused mid-session) */}
            <AudioCapsule
              isVisible={audio.isSessionActive && !isAnySheetOpen && !selectedWord}
              surahId={activeSurahId}
              activeAyah={activeAyah}
              totalAyahs={totalVerses}
              reciterName={apiData?.audio?.reciterName ?? ""}
              lang={lang}
              isPlaying={audio.isPlaying}
              progress={audio.progress}
              sleepTimerMode={audio.sleepTimerMode}
              sleepRemainingSec={audio.sleepRemainingSec}
              loopMode={audio.loopMode}
              loopCurrentPass={audio.loopCurrentPass}
              loopTargetCount={audio.loopTargetCount}
              reducedMotion={settings.reducedMotion}
              onTogglePlay={() => audio.togglePlay()}
              onPrev={audio.prevAyah}
              onNext={audio.nextAyah}
              onExpand={() => {
                closeAllSheets();
                setIsPlayerTimelineOpen(true);
              }}
              onDismiss={audio.dismiss}
            />
          </>
        )}

        {/* Tap-a-Word Root Tooltip (Compact + Word-by-Word Stepping) */}
        <WordTooltip
          word={selectedWord}
          currentSurahId={activeSurahId}
          currentAyahNumber={selectedWordContext?.ayahNumber ?? activeAyah}
          wordIndex={selectedWordContext?.wordIndex ?? 0}
          totalWords={selectedWordList.length}
          useIndoPak={useIndoPak}
          lang={lang}
          apiEnvironment={apiData?.environment}
          reducedMotion={settings.reducedMotion}
          onClose={() => setSelectedWordContext(null)}
          onPrevWord={() =>
            setSelectedWordContext((prev) =>
              prev && prev.wordIndex > 0
                ? { ...prev, wordIndex: prev.wordIndex - 1 }
                : prev
            )
          }
          onNextWord={() =>
            setSelectedWordContext((prev) =>
              prev && prev.wordIndex < selectedWordList.length - 1
                ? { ...prev, wordIndex: prev.wordIndex + 1 }
                : prev
            )
          }
          onJumpToAyah={(surahId, ayahNum) => handleJumpToAyah(surahId, ayahNum, false)}
        />

        {/* Sheets */}
        <SearchSheet
          isOpen={isSearchOpen}
          lang={lang}
          apiEnvironment={apiData?.environment}
          activeSurahId={activeSurahId}
          loadedVerses={loadedVerses}
          onClose={() => setIsSearchOpen(false)}
          onJumpToAyah={(surahId, ayahNum) => handleJumpToAyah(surahId, ayahNum, false)}
        />

        <SurahPickerSheet
          isOpen={isSurahSheetOpen}
          activeSurahId={activeSurahId}
          savedAyahBySurah={savedAyahBySurah}
          apiEnvironment={apiData?.environment}
          lang={lang}
          onSelectSurah={handleSelectSurah}
          onClose={() => setIsSurahSheetOpen(false)}
        />

        <BookmarksSheet
          isOpen={isBookmarksOpen}
          lang={lang}
          onClose={() => setIsBookmarksOpen(false)}
          onJumpToAyah={(surahId, ayahNum) => handleJumpToAyah(surahId, ayahNum, false)}
          onShareBookmark={(surahId, ayahNum) => {
            audio.pause();
            handleJumpToAyah(surahId, ayahNum, true);
          }}
        />

        <ExpandedPlayerTimelineSheet
          isOpen={isPlayerTimelineOpen}
          onClose={() => setIsPlayerTimelineOpen(false)}
          seerah={seerah}
          lang={lang}
          activeAyah={activeAyah}
          totalAyahs={totalVerses}
          isPlaying={audio.isPlaying}
          isSimulated={audio.isSimulated}
          progress={audio.progress}
          ayahElapsedMs={audio.ayahElapsedMs}
          ayahDurationMs={audio.ayahDurationMs}
          reciterName={apiData?.audio?.reciterName ?? ""}
          reciters={catalog.reciters}
          sleepTimerMode={audio.sleepTimerMode}
          sleepRemainingSec={audio.sleepRemainingSec}
          onSetSleepTimer={audio.setSleepTimer}
          loopMode={audio.loopMode}
          loopFrom={audio.loopFrom}
          loopTo={audio.loopTo}
          loopTargetCount={audio.loopTargetCount}
          loopCurrentPass={audio.loopCurrentPass}
          onConfigureLoop={audio.configureLoop}
          onTogglePlay={() => audio.togglePlay()}
          onPrev={audio.prevAyah}
          onNext={audio.nextAyah}
          onSeekWithinAyah={audio.seekWithinAyah}
        />

        <StoryCardSheet
          isOpen={isStoryOpen}
          seerah={seerah}
          activeAyah={activeAyah}
          chapterInfo={apiData?.chapterInfo ?? null}
          lang={lang}
          onClose={() => setIsStoryOpen(false)}
          onOpenTafsir={() => {
            setIsStoryOpen(false);
            setIsTafsirOpen(true);
          }}
          onOpenTimeline={() => {
            setIsStoryOpen(false);
            setIsPlayerTimelineOpen(true);
          }}
          onOpenShare={() => {
            audio.pause();
            setIsStoryOpen(false);
            setIsShareCardOpen(true);
          }}
        />

        <TafsirDrawer
          isOpen={isTafsirOpen}
          seerah={seerah}
          lang={lang}
          activeAyah={activeAyah}
          provider={provider}
          hasLiveData={hasLiveVerses}
          isFallbackPreview={isFallbackPreview}
          chapterInfo={apiData?.chapterInfo ?? null}
          activeVerse={activeVerse}
          credits={apiData?.credits ?? null}
          isApiConfigured={isApiConfigured}
          onClose={() => setIsTafsirOpen(false)}
        />

        <SettingsSheet
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          onOpenCredits={() => {
            setIsSettingsOpen(false);
            setIsCreditsOpen(true);
          }}
          onClearProgressAndCache={handleClearProgressAndCache}
          catalog={catalog}
          sampleVerse={
            verses.find(
              (v) =>
                v.textUthmani.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\s]/g, "")
                  .length >= 14
            ) ??
            verses[1] ??
            verses[0]
          }
          provider={provider}
          environment={apiData?.environment}
          isFallbackPreview={isFallbackPreview}
        />

        <CreditsModal
          isOpen={isCreditsOpen}
          seerah={seerah}
          lang={lang}
          provider={provider}
          hasLiveData={hasLiveVerses}
          isFallbackPreview={isFallbackPreview}
          credits={apiData?.credits ?? null}
          environment={apiData?.environment}
          onClose={() => setIsCreditsOpen(false)}
        />

        {isShareCardOpen && (
          <ShareCardSheet
            isOpen={isShareCardOpen}
            onClose={() => setIsShareCardOpen(false)}
            seerah={seerah}
            verses={verses}
            activeAyah={activeAyah}
            audioData={apiData?.audio ?? null}
            lang={lang}
            romanSource={romanSource}
            provider={provider}
            hasLiveData={hasLiveVerses}
            credits={apiData?.credits ?? null}
          />
        )}
      </div>
    </main>
  );
}
