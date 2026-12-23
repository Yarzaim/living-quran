"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export interface ReadingProgressState {
  visitedAyahKeys: string[];
  openedSurahIds: number[];
  activeDates: string[]; // YYYY-MM-DD local dates for calm 7-day weekly rhythm
}

const PROGRESS_STORAGE_KEY = "living-quran-progress-v1";

const EMPTY_PROGRESS: ReadingProgressState = {
  visitedAyahKeys: [],
  openedSurahIds: [],
  activeDates: [],
};

function todayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseProgress(raw: unknown): ReadingProgressState {
  if (!raw || typeof raw !== "object") return EMPTY_PROGRESS;
  const obj = raw as Partial<ReadingProgressState>;
  return {
    visitedAyahKeys: Array.isArray(obj.visitedAyahKeys)
      ? Array.from(
          new Set(obj.visitedAyahKeys.filter((v): v is string => typeof v === "string"))
        ).slice(-6500)
      : [],
    openedSurahIds: Array.isArray(obj.openedSurahIds)
      ? Array.from(
          new Set(
            obj.openedSurahIds.filter(
              (v): v is number => typeof v === "number" && v >= 1 && v <= 114
            )
          )
        )
      : [],
    activeDates: Array.isArray(obj.activeDates)
      ? Array.from(
          new Set(obj.activeDates.filter((v): v is string => typeof v === "string"))
        ).slice(-90)
      : [],
  };
}

interface ProgressContextValue {
  progress: ReadingProgressState;
  hydrated: boolean;
  recordSurahOpen: (surahId: number) => void;
  recordAyahVisit: (surahId: number, ayahKey: string) => void;
  replaceProgress: (next: ReadingProgressState) => void;
  clearProgress: () => void;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<ReadingProgressState>(EMPTY_PROGRESS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
      let loaded = raw ? parseProgress(JSON.parse(raw)) : { ...EMPTY_PROGRESS };

      // Graceful backfill from existing Last Read & Bookmarks so returning users
      // never see "0 days visited / 0 Ayahs" when they already have saved history.
      const visitedSet = new Set(loaded.visitedAyahKeys);
      const surahSet = new Set(loaded.openedSurahIds);
      const dateSet = new Set(loaded.activeDates);

      const dateKeyFromMs = (ms: number) => {
        const d = new Date(ms);
        if (Number.isNaN(d.getTime())) return todayDateKey();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
          d.getDate()
        ).padStart(2, "0")}`;
      };

      const rawLastRead = window.localStorage.getItem("living-quran-last-read-v1");
      if (rawLastRead) {
        const lr = JSON.parse(rawLastRead) as {
          ayahKey?: string;
          surahId?: number;
          updatedAt?: number;
        };
        if (typeof lr?.ayahKey === "string") visitedSet.add(lr.ayahKey);
        if (typeof lr?.surahId === "number" && lr.surahId >= 1 && lr.surahId <= 114) {
          surahSet.add(lr.surahId);
        }
        if (typeof lr?.updatedAt === "number") {
          dateSet.add(dateKeyFromMs(lr.updatedAt));
        }
      }

      const rawBookmarks = window.localStorage.getItem("living-quran-bookmarks-v1");
      if (rawBookmarks) {
        const bms = JSON.parse(rawBookmarks) as {
          ayahKey?: string;
          surahId?: number;
          createdAt?: number;
        }[];
        if (Array.isArray(bms)) {
          for (const bm of bms) {
            if (typeof bm?.ayahKey === "string") visitedSet.add(bm.ayahKey);
            if (typeof bm?.surahId === "number" && bm.surahId >= 1 && bm.surahId <= 114) {
              surahSet.add(bm.surahId);
            }
            if (typeof bm?.createdAt === "number") {
              dateSet.add(dateKeyFromMs(bm.createdAt));
            }
          }
        }
      }

      loaded = {
        visitedAyahKeys: Array.from(visitedSet).slice(-6500),
        openedSurahIds: Array.from(surahSet),
        activeDates: Array.from(dateSet).slice(-90),
      };
      setProgress(loaded);
    } catch {
      // Ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage errors
    }
  }, [progress, hydrated]);

  const recordSurahOpen = useCallback((surahId: number) => {
    const today = todayDateKey();
    setProgress((prev) => {
      const hasSurah = prev.openedSurahIds.includes(surahId);
      const hasDate = prev.activeDates.includes(today);
      if (hasSurah && hasDate) return prev;
      return {
        ...prev,
        openedSurahIds: hasSurah ? prev.openedSurahIds : [...prev.openedSurahIds, surahId],
        activeDates: hasDate ? prev.activeDates : [...prev.activeDates.slice(-89), today],
      };
    });
  }, []);

  const recordAyahVisit = useCallback((surahId: number, ayahKey: string) => {
    const today = todayDateKey();
    setProgress((prev) => {
      const hasAyah = prev.visitedAyahKeys.includes(ayahKey);
      const hasSurah = prev.openedSurahIds.includes(surahId);
      const hasDate = prev.activeDates.includes(today);
      if (hasAyah && hasSurah && hasDate) return prev;
      return {
        visitedAyahKeys: hasAyah
          ? prev.visitedAyahKeys
          : [...prev.visitedAyahKeys, ayahKey],
        openedSurahIds: hasSurah ? prev.openedSurahIds : [...prev.openedSurahIds, surahId],
        activeDates: hasDate ? prev.activeDates : [...prev.activeDates.slice(-89), today],
      };
    });
  }, []);

  const replaceProgress = useCallback((next: ReadingProgressState) => {
    setProgress(parseProgress(next));
  }, []);

  const clearProgress = useCallback(() => {
    setProgress(EMPTY_PROGRESS);
  }, []);

  return (
    <ProgressContext.Provider
      value={{
        progress,
        hydrated,
        recordSurahOpen,
        recordAyahVisit,
        replaceProgress,
        clearProgress,
      }}
    >
      {children}
    </ProgressContext.Provider>
  );
}

export function useProgress() {
  const ctx = useContext(ProgressContext);
  if (!ctx) {
    throw new Error("useProgress must be used within a ProgressProvider");
  }
  return ctx;
}
