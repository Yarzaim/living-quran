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
import { apiUrl } from "@/lib/api-url";
import { getNativePlugin } from "@/lib/native-bridge";
import { readOfflineSurah } from "@/lib/offline-sync-db";
import { getUiStrings } from "@/lib/i18n";
import type { PublicTranslationAudioSource } from "@/lib/translation-audio";
import type {
  ApiVerseItem,
  DataProvider,
  RomanSourceType,
  SurahApiResponse,
} from "@/types/surah";
import { HomeView } from "./HomeView";
import { PwaManager } from "./PwaManager";
import { SearchSheet } from "./SearchSheet";
import { WordTooltip, type WordAnchorRect } from "./WordTooltip";
import { GlanceHeader } from "./GlanceHeader";
import { MoodReader } from "./MoodReader";
import { ReaderBottomBar } from "./ReaderBottomBar";
import { ReadingDisplaySheet } from "./ReadingDisplaySheet";
import { AudioSheet } from "./AudioSheet";
import { UnderstandSheet } from "./UnderstandSheet";
import { BookmarksSheet } from "./BookmarksSheet";
import { SurahPickerSheet } from "./SurahPickerSheet";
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

interface LivingQuranAppProps {
  initialTranslationAudioSources?: PublicTranslationAudioSource[];
}

export function LivingQuranApp({
  initialTranslationAudioSources = [],
}: LivingQuranAppProps) {
  const { settings, updateSetting, hydrated: settingsHydrated } = useSettings();
  const { bookmarks, lastRead, isBookmarked, toggleBookmark, updateLastRead, clearLastRead } =
    useBookmarks();
  const { entries: journalEntries } = useJournal();
  const { recordSurahOpen, recordAyahVisit, clearProgress } = useProgress();

  const [activeScreen, setActiveScreen] = useState<"home" | "reader">("home");
  const [activeSurahId, setActiveSurahId] = useState<number>(DEFAULT_SURAH_ID);
  const [activeAyah, setActiveAyah] = useState<number>(1);
  const [selectedActionAyah, setSelectedActionAyah] = useState<number | null>(null);
  const [selectedWordContext, setSelectedWordContext] = useState<{
    ayahNumber: number;
    wordIndex: number;
    anchorRect: WordAnchorRect | null;
  } | null>(null);
  const [isReaderScrolled, setIsReaderScrolled] = useState(false);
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
  const [isDisplayOpen, setIsDisplayOpen] = useState(false);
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
  const [translationAudioSources, setTranslationAudioSources] = useState<
    PublicTranslationAudioSource[]
  >(initialTranslationAudioSources);
  const [translationSourcesLoaded, setTranslationSourcesLoaded] = useState<boolean>(
    initialTranslationAudioSources.length > 0
  );
  const [audioFallbackNotice, setAudioFallbackNotice] = useState<string | null>(null);

  const seerah = useMemo(() => getSeerahForSurah(activeSurahId), [activeSurahId]);
  const lang = settings.lang;
  const t = getUiStrings(lang);
  const hydrated = settingsHydrated && surahHydrated;

  // If the user's selected translation audio source was disabled or declined,
  // fall back cleanly to Arabic-only audio and show a short localized notice.
  // IMPORTANT: wait until live sources have loaded so Capacitor startup never wipes audioMode.
  useEffect(() => {
    if (!hydrated || !translationSourcesLoaded) return;
    const mode = settings.audioMode;
    const usesEn = mode === "arabic-en" || mode === "en";
    const usesUr = mode === "arabic-ur" || mode === "ur";
    if (!usesEn && !usesUr) return;

    const selectedId = usesEn ? settings.enAudioVoiceId : settings.urAudioVoiceId;
    const targetLang = usesEn ? "en" : "ur";
    const stillActive = translationAudioSources.some(
      (s) => s.language === targetLang && s.id === selectedId
    );
    if (!stillActive) {
      updateSetting("audioMode", "arabic");
      setAudioFallbackNotice(t.translationAudioFallbackNotice);
    }
  }, [
    hydrated,
    settings.audioMode,
    settings.enAudioVoiceId,
    settings.urAudioVoiceId,
    translationAudioSources,
    t.translationAudioFallbackNotice,
    translationSourcesLoaded,
    updateSetting,
  ]);

  useEffect(() => {
    if (!audioFallbackNotice) return;
    const id = window.setTimeout(() => setAudioFallbackNotice(null), 6000);
    return () => window.clearTimeout(id);
  }, [audioFallbackNotice]);

  // Single source of truth for Surah picker's "Last read" indicator
  const savedAyahBySurah = useMemo<Record<number, number>>(
    () => (lastRead ? { [lastRead.surahId]: lastRead.ayahNumber } : {}),
    [lastRead]
  );

  // Restore last active Surah from unified lastRead (with legacy fallback)
  useEffect(() => {
    try {
      window.localStorage.removeItem(LEGACY_MODE_KEY);

      const savedSurahRaw = window.localStorage.getItem(STORAGE_SURAH_KEY);
      let resolvedSurah = DEFAULT_SURAH_ID;
      if (lastRead && isValidSurahId(lastRead.surahId)) {
        resolvedSurah = lastRead.surahId;
      } else if (savedSurahRaw) {
        const parsedSurah = Number.parseInt(savedSurahRaw, 10);
        if (isValidSurahId(parsedSurah)) {
          resolvedSurah = parsedSurah;
        }
      }
      setActiveSurahId(resolvedSurah);
      setActiveAyah(
        lastRead && lastRead.surahId === resolvedSurah ? lastRead.ayahNumber : 1
      );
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

  // Fetch live server-served translation audio source registry (no-store, never bundled in APK)
  useEffect(() => {
    let cancelled = false;
    fetch(apiUrl("/api/translation-audio-sources"), { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { sources?: PublicTranslationAudioSource[] } | null) => {
        if (cancelled || !json || !Array.isArray(json.sources)) return;
        setTranslationAudioSources(json.sources);
        setTranslationSourcesLoaded(true);
      })
      .catch(() => {
        // Keep current list if offline
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load live Quran Foundation resource catalog once for Settings & Share Audio Clips
  useEffect(() => {
    let cancelled = false;
    fetch(apiUrl("/api/resources"))
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          json: {
            translations?: { english?: ResourceOption[]; urdu?: ResourceOption[] };
            tafsirs?: ResourceOption[];
            reciters?: {
              id: number;
              name: string;
              style?: string | { name?: string | null } | null;
            }[];
            translationAudioSources?: PublicTranslationAudioSource[];
          } | null
        ) => {
          if (cancelled || !json) return;
          if (Array.isArray(json.translationAudioSources)) {
            setTranslationAudioSources(json.translationAudioSources);
            setTranslationSourcesLoaded(true);
          }
          const allTafsirs = json.tafsirs ?? [];
          const normalizedReciters: ResourceOption[] = (json.reciters ?? []).map((r) => ({
            id: r.id,
            name: r.name,
            style:
              typeof r.style === "string"
                ? r.style
                : r.style && typeof r.style === "object" && typeof r.style.name === "string"
                ? r.style.name
                : undefined,
          }));
          setCatalog({
            englishTranslations: json.translations?.english ?? [],
            urduTranslations: json.translations?.urdu ?? [],
            englishTafsirs: allTafsirs.filter(
              (t) => t.language_name?.toLowerCase() === "english"
            ),
            urduTafsirs: allTafsirs.filter((t) => t.language_name?.toLowerCase() === "urdu"),
            reciters: normalizedReciters,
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
      const wordLang: "en" | "ur" = settings.lang === "ur" ? "ur" : "en";
      const tryOfflineFallback = async () => {
        const offlineJson = await readOfflineSurah(activeSurahId, {
          page: 1,
          perPage: 50,
          wordLang,
        });
        if (cancelled) return true;
        if (offlineJson && offlineJson.verses && offlineJson.verses.length > 0) {
          setApiData(offlineJson);
          setLoadedVerses(offlineJson.verses);
          return true;
        }
        return false;
      };

      try {
        // When offline, read immediately from the verified Content Sync store
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          const servedOffline = await tryOfflineFallback();
          if (servedOffline) return;
        }

        const res = await fetch(
          apiUrl(`/api/surah/${activeSurahId}?${buildSurahQuery(1)}`),
          {
            cache: "no-store",
          }
        );
        const json = (await res.json()) as SurahApiResponse;
        if (cancelled) return;

        if (json.configured && json.verses && json.verses.length > 0) {
          setApiData(json);
          setLoadedVerses(json.verses);
        } else {
          const servedOffline = await tryOfflineFallback();
          if (!servedOffline && !cancelled) {
            setApiData(json);
            setActiveAyah(1);
          }
        }
      } catch {
        if (cancelled) return;
        const servedOffline = await tryOfflineFallback();
        if (!servedOffline && !cancelled) {
          setApiData({
            configured: false,
            provider: "unconfigured",
            error: "load_failed",
          });
          setLoadedVerses([]);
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
        const wordLang: "en" | "ur" = settings.lang === "ur" ? "ur" : "en";
        for (let page = startPage; page <= targetPage; page++) {
          let json: SurahApiResponse | null = null;
          if (typeof navigator !== "undefined" && !navigator.onLine) {
            json = await readOfflineSurah(surahId, { page, perPage: 50, wordLang });
          } else {
            try {
              const res = await fetch(apiUrl(`/api/surah/${surahId}?${buildSurahQuery(page)}`), {
                cache: "no-store",
              });
              json = (await res.json()) as SurahApiResponse;
            } catch {
              json = await readOfflineSurah(surahId, { page, perPage: 50, wordLang });
            }
          }
          if (!json || !json.configured || !json.verses || json.verses.length === 0) break;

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
    if (
      !apiData?.configured ||
      loadedVerses.length === 0 ||
      !loadedVerses[0].verseKey.startsWith(`${activeSurahId}:`)
    ) {
      return;
    }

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
    setActiveSurahId(DEFAULT_SURAH_ID);
    setActiveAyah(1);
    setSelectedActionAyah(null);
    setReloadNonce((n) => n + 1);
  }, [clearLastRead, clearProgress]);

  const closeAllSheets = useCallback(() => {
    setIsDisplayOpen(false);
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
      setSelectedActionAyah(null);
      recordSurahOpen(nextId);
      const targetAyah = lastRead && lastRead.surahId === nextId ? lastRead.ayahNumber : 1;
      if (nextId === activeSurahId) {
        setScrollToAyahRequest({ ayah: targetAyah, nonce: Date.now() });
        return;
      }
      setScrollToAyahRequest(
        targetAyah > 1 ? { ayah: targetAyah, nonce: Date.now() } : null
      );
      setActiveSurahId(nextId);
      setActiveAyah(targetAyah);
    },
    [activeSurahId, closeAllSheets, lastRead, recordSurahOpen]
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

  const audioPlayingRef = useRef<boolean>(false);

  const handleVisibleAyahChange = useCallback(
    (ayahNumber: number) => {
      // Never let Reader scroll-tracking overwrite the active ayah while audio is playing
      if (audioPlayingRef.current) return;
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
  const verses = hasLiveVerses ? loadedVerses : [];
  const totalVerses = apiData?.pagination?.totalRecords ?? seerah.ayahCount;
  const hasMorePages = Boolean(hasLiveVerses && apiData?.pagination?.nextPage);

  // On-demand live audio playback (Arabic + Bilingual EN/UR + Lock-Screen Media Session)
  const audio = useAudioRecitation({
    surahId: activeSurahId,
    reciterId: settings.reciterId || 6,
    surahTitle: seerah.title.en,
    reciterName: apiData?.audio?.reciterName ?? "",
    audioUrl: apiData?.audio?.audioUrl ?? "",
    timestamps: apiData?.audio?.timestamps ?? [],
    totalAyahs: totalVerses,
    activeAyah,
    audioMode: settings.audioMode,
    enAudioVoiceId: settings.enAudioVoiceId,
    urAudioVoiceId: settings.urAudioVoiceId,
    translationAudioSources,
    playbackSpeed: settings.playbackSpeed,
    autoAdvance: settings.autoAdvance,
    repeatMode: settings.repeatMode,
    onAyahChange: handleSelectAyah,
  });

  useEffect(() => {
    audioPlayingRef.current = audio.isPlaying;
  }, [audio.isPlaying]);

  // Start on-demand recitation after quick-listen jump from Home Hero card
  useEffect(() => {
    if (!pendingAutoPlay) return;
    if (
      activeScreen !== "reader" ||
      activeSurahId !== pendingAutoPlay.surahId ||
      isLoadingApi ||
      pendingJumpRef.current !== null ||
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
    isDisplayOpen ||
    isSearchOpen ||
    isSurahSheetOpen ||
    isBookmarksOpen ||
    isPlayerTimelineOpen ||
    isStoryOpen ||
    isTafsirOpen ||
    isSettingsOpen ||
    isCreditsOpen ||
    isShareCardOpen;

  const selectedActionVerse =
    selectedActionAyah !== null
      ? verses.find((v) => v.number === selectedActionAyah) ?? null
      : null;
  // Dismiss any active audio / share / selected ayah when a Surah fails to load
  useEffect(() => {
    if (!isLoadingApi && !hasLiveVerses) {
      audio.dismiss();
      setSelectedActionAyah(null);
      setIsShareCardOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoadingApi, hasLiveVerses]);

  // Android hardware/gesture Back button navigation:
  // 1. Close word popover or any open sheet first
  // 2. Dismiss selected ayah action bar
  // 3. Navigate back from Reader to Home
  // 4. Exit app ONLY when already on Home with nothing open
  const backStateRef = useRef({
    selectedWordContext,
    isAnySheetOpen,
    selectedActionAyah,
    activeScreen,
    closeAllSheets,
  });
  backStateRef.current = {
    selectedWordContext,
    isAnySheetOpen,
    selectedActionAyah,
    activeScreen,
    closeAllSheets,
  };

  useEffect(() => {
    const native = getNativePlugin();
    if (!native) return;
    let handle: { remove: () => Promise<void> } | null = null;
    void native
      .addListener("backButton", () => {
        const cur = backStateRef.current;
        if (cur.selectedWordContext !== null) {
          setSelectedWordContext(null);
          return;
        }
        if (cur.isAnySheetOpen) {
          cur.closeAllSheets();
          return;
        }
        if (cur.selectedActionAyah !== null) {
          setSelectedActionAyah(null);
          return;
        }
        if (cur.activeScreen === "reader") {
          setActiveScreen("home");
          return;
        }
        void native.exitApp();
      })
      .then((h) => {
        handle = h;
      })
      .catch(() => {});

    return () => {
      void handle?.remove();
    };
  }, []);

  const isBottomBarVisible =
    hasLiveVerses && !isAnySheetOpen && (audio.isSessionActive || Boolean(selectedActionVerse));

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
        {audioFallbackNotice && (
          <div
            role="status"
            dir={lang === "ur" ? "rtl" : "ltr"}
            className="absolute inset-x-4 top-14 z-40 flex items-center justify-between gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-[12.5px] text-[var(--text)] shadow-lg"
          >
            <span className={lang === "ur" ? "urdu-nastaliq leading-[1.9]" : ""}>
              {audioFallbackNotice}
            </span>
            <button
              type="button"
              onClick={() => setAudioFallbackNotice(null)}
              aria-label={t.close}
              className="shrink-0 text-[12px] font-medium text-[var(--accent)] px-1.5 py-0.5"
            >
              ×
            </button>
          </div>
        )}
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
            {/* Phase 3 Reader Header: Back, Surah Name (Picker), "Aa" */}
            <GlanceHeader
              seerah={seerah}
              lang={lang}
              isScrolled={isReaderScrolled}
              isDisplayOpen={isDisplayOpen}
              onGoHome={() => {
                closeAllSheets();
                setSelectedActionAyah(null);
                setActiveScreen("home");
              }}
              onOpenSurahs={() => {
                closeAllSheets();
                setIsSurahSheetOpen(true);
              }}
              onOpenDisplay={() => {
                closeAllSheets();
                setIsDisplayOpen(true);
              }}
            />

            {/* Full-Height Book / Mushaf Reader */}
            <AnimatePresence mode="wait">
              <motion.div
                key={`book-${activeSurahId}`}
                initial={settings.reducedMotion ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0 }}
                transition={{ duration: settings.reducedMotion ? 0 : 0.16, ease: "easeOut" }}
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
                  romanSource={romanSource}
                  apiError={surfacedError}
                  diagnostic={apiData?.diagnostic}
                  isBlurred={isAnySheetOpen}
                  selectedActionAyah={selectedActionAyah}
                  playingAyah={audio.isSessionActive ? activeAyah : null}
                  activeWordSelection={
                    selectedWordContext
                      ? {
                          ayahNumber: selectedWordContext.ayahNumber,
                          wordIndex: selectedWordContext.wordIndex,
                        }
                      : null
                  }
                  isAudioPlaying={audio.isPlaying}
                  isBottomBarVisible={isBottomBarVisible}
                  scrollToAyahRequest={scrollToAyahRequest}
                  onSelectAyah={(ayahNum) => {
                    setSelectedActionAyah(ayahNum);
                    if (ayahNum !== null) {
                      handleSelectAyah(ayahNum);
                    }
                  }}
                  onVisibleAyahChange={handleVisibleAyahChange}
                  onSelectWord={(ayahNumber, wordIndex, anchorRect) =>
                    setSelectedWordContext({ ayahNumber, wordIndex, anchorRect })
                  }
                  onOpenSurahs={() => {
                    closeAllSheets();
                    setIsSurahSheetOpen(true);
                  }}
                  onOpenSurah93Tafsir={() => {
                    setSelectedActionAyah(null);
                    setSelectedWordContext(null);
                    setIsTafsirOpen(true);
                  }}
                  onToggleListen={() => {
                    const startAyah =
                      lastRead && lastRead.surahId === activeSurahId
                        ? lastRead.ayahNumber
                        : activeAyah;
                    audio.togglePlay(startAyah);
                  }}
                  onRetry={handleRetryApi}
                  onLoadMore={handleLoadMore}
                  onScrollChange={setIsReaderScrolled}
                />
              </motion.div>
            </AnimatePresence>

            {/* Single Unified Bottom Container (hidden on load failure) */}
            {hasLiveVerses && !isAnySheetOpen && !selectedWord && (
              <ReaderBottomBar
                isAudioActive={audio.isSessionActive}
                isPlaying={audio.isPlaying}
                playingSurahId={activeSurahId}
                playingAyah={activeAyah}
                reciterName={apiData?.audio?.reciterName ?? ""}
                audioMode={settings.audioMode}
                activeStep={audio.activeStep}
                progress={audio.progress}
                selectedVerse={selectedActionVerse}
                isSelectedBookmarked={
                  selectedActionVerse ? isBookmarked(selectedActionVerse.verseKey) : false
                }
                lang={lang}
                reducedMotion={settings.reducedMotion}
                onTogglePlay={() => audio.togglePlay()}
                onPrevAyah={audio.prevAyah}
                onNextAyah={audio.nextAyah}
                onExpandAudioSheet={() => {
                  closeAllSheets();
                  setIsPlayerTimelineOpen(true);
                }}
                onDismissAudio={audio.dismiss}
                onPlayFromSelected={(ayahNum) => {
                  setSelectedActionAyah(null);
                  audio.playFromAyah(ayahNum);
                }}
                onToggleBookmarkSelected={(verse) => {
                  toggleBookmark({
                    ayahKey: verse.verseKey,
                    surahId: seerah.id,
                    ayahNumber: verse.number,
                    surahName: seerah.title.en,
                  });
                }}
                onOpenUnderstand={() => {
                  if (selectedActionAyah !== null) {
                    setActiveAyah(selectedActionAyah);
                  }
                  setSelectedActionAyah(null);
                  closeAllSheets();
                  setIsStoryOpen(true);
                }}
                onOpenShare={() => {
                  if (selectedActionAyah !== null) {
                    setActiveAyah(selectedActionAyah);
                  }
                  audio.pause();
                  setSelectedActionAyah(null);
                  closeAllSheets();
                  setIsShareCardOpen(true);
                }}
                onDismissSelected={() => setSelectedActionAyah(null)}
              />
            )}
          </>
        )}

        {/* Non-Obscuring Word Popover */}
        <WordTooltip
          word={selectedWord}
          anchorRect={selectedWordContext?.anchorRect ?? null}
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
        <ReadingDisplaySheet
          isOpen={isDisplayOpen}
          onClose={() => setIsDisplayOpen(false)}
        />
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
          onJumpToAyah={(surahId, ayahNum) => handleJumpToAyah(surahId, ayahNum, false)}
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

        <AudioSheet
          isOpen={isPlayerTimelineOpen}
          onClose={() => setIsPlayerTimelineOpen(false)}
          seerah={seerah}
          lang={lang}
          activeAyah={activeAyah}
          totalAyahs={totalVerses}
          isPlaying={audio.isPlaying}
          progress={audio.progress}
          ayahElapsedMs={audio.ayahElapsedMs}
          ayahDurationMs={audio.ayahDurationMs}
          arabicAudioUrl={apiData?.audio?.audioUrl ?? ""}
          reciterName={apiData?.audio?.reciterName ?? ""}
          reciters={catalog.reciters}
          translationAudioSources={translationAudioSources}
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

        <UnderstandSheet
          isOpen={isStoryOpen || isTafsirOpen}
          seerah={seerah}
          activeAyah={activeAyah}
          lang={lang}
          provider={provider}
          hasLiveData={hasLiveVerses}
          chapterInfo={apiData?.chapterInfo ?? null}
          activeVerse={activeVerse}
          verses={verses}
          credits={apiData?.credits ?? null}
          onClose={() => {
            setIsStoryOpen(false);
            setIsTafsirOpen(false);
          }}
        />

        <SettingsSheet
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          translationAudioSources={translationAudioSources}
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
          translationAudioSources={translationAudioSources}
          environment={apiData?.environment}
          onClose={() => setIsCreditsOpen(false)}
        />

        {hasLiveVerses && isShareCardOpen && (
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
            translationAudioSources={translationAudioSources}
          />
        )}
      </div>
    </main>
  );
}
