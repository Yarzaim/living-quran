"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export interface BookmarkRecord {
  ayahKey: string;
  surahId: number;
  ayahNumber: number;
  surahName: string;
  arabicSnippet: string;
  translationSnippet?: string;
  createdAt: number;
  note?: string;
}

export interface LastReadRecord {
  ayahKey: string;
  surahId: number;
  ayahNumber: number;
  surahName: string;
  updatedAt: number;
}

const BOOKMARKS_STORAGE_KEY = "living-quran-bookmarks-v1";
const LAST_READ_STORAGE_KEY = "living-quran-last-read-v1";

function sanitizeArabicSnippet(raw: string): string {
  const cleaned = raw.replace(/[\uE000-\uF8FF\u06DD]/g, "").replace(/\s+/g, " ").trim();
  return cleaned.length > 140 ? `${cleaned.slice(0, 140).trim()}…` : cleaned;
}

function parseBookmarks(raw: unknown): BookmarkRecord[] {
  if (!Array.isArray(raw)) return [];
  const valid: BookmarkRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Partial<BookmarkRecord>;
    if (
      typeof obj.ayahKey === "string" &&
      typeof obj.surahId === "number" &&
      typeof obj.ayahNumber === "number" &&
      typeof obj.surahName === "string" &&
      typeof obj.arabicSnippet === "string" &&
      typeof obj.createdAt === "number"
    ) {
      valid.push({
        ayahKey: obj.ayahKey,
        surahId: obj.surahId,
        ayahNumber: obj.ayahNumber,
        surahName: obj.surahName,
        arabicSnippet: sanitizeArabicSnippet(obj.arabicSnippet),
        translationSnippet:
          typeof obj.translationSnippet === "string" ? obj.translationSnippet : undefined,
        createdAt: obj.createdAt,
        note: typeof obj.note === "string" ? obj.note : undefined,
      });
    }
  }
  return valid;
}

function parseLastRead(raw: unknown): LastReadRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Partial<LastReadRecord>;
  if (
    typeof obj.ayahKey === "string" &&
    typeof obj.surahId === "number" &&
    typeof obj.ayahNumber === "number" &&
    typeof obj.surahName === "string" &&
    typeof obj.updatedAt === "number"
  ) {
    return {
      ayahKey: obj.ayahKey,
      surahId: obj.surahId,
      ayahNumber: obj.ayahNumber,
      surahName: obj.surahName,
      updatedAt: obj.updatedAt,
    };
  }
  return null;
}

interface BookmarksContextValue {
  bookmarks: BookmarkRecord[];
  lastRead: LastReadRecord | null;
  hydrated: boolean;
  isBookmarked: (ayahKey: string) => boolean;
  toggleBookmark: (
    entry: Omit<BookmarkRecord, "createdAt">
  ) => { saved: boolean; record: BookmarkRecord };
  removeBookmark: (ayahKey: string) => BookmarkRecord | null;
  restoreBookmark: (record: BookmarkRecord) => void;
  updateBookmarkNote: (ayahKey: string, note: string) => void;
  replaceAllBookmarks: (next: BookmarkRecord[]) => void;
  replaceLastRead: (next: unknown) => boolean;
  updateLastRead: (entry: Omit<LastReadRecord, "updatedAt">) => void;
  clearLastRead: () => void;
}

const BookmarksContext = createContext<BookmarksContextValue | null>(null);

export function BookmarksProvider({ children }: { children: ReactNode }) {
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [lastRead, setLastRead] = useState<LastReadRecord | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const rawBookmarks = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
      if (rawBookmarks) {
        setBookmarks(parseBookmarks(JSON.parse(rawBookmarks)));
      }
      const rawLastRead = window.localStorage.getItem(LAST_READ_STORAGE_KEY);
      if (rawLastRead) {
        setLastRead(parseLastRead(JSON.parse(rawLastRead)));
      }
    } catch {
      // Ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(bookmarks));
    } catch {
      // Ignore storage errors
    }
  }, [bookmarks, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      if (lastRead) {
        window.localStorage.setItem(LAST_READ_STORAGE_KEY, JSON.stringify(lastRead));
      } else {
        window.localStorage.removeItem(LAST_READ_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [lastRead, hydrated]);

  const isBookmarked = useCallback(
    (ayahKey: string) => bookmarks.some((b) => b.ayahKey === ayahKey),
    [bookmarks]
  );

  const toggleBookmark = useCallback(
    (entry: Omit<BookmarkRecord, "createdAt">) => {
      const existing = bookmarks.find((b) => b.ayahKey === entry.ayahKey);
      if (existing) {
        setBookmarks((prev) => prev.filter((b) => b.ayahKey !== entry.ayahKey));
        return { saved: false, record: existing };
      }
      const record: BookmarkRecord = {
        ...entry,
        arabicSnippet: sanitizeArabicSnippet(entry.arabicSnippet),
        createdAt: Date.now(),
      };
      setBookmarks((prev) => [record, ...prev.filter((b) => b.ayahKey !== entry.ayahKey)]);
      return { saved: true, record };
    },
    [bookmarks]
  );

  const removeBookmark = useCallback(
    (ayahKey: string) => {
      const existing = bookmarks.find((b) => b.ayahKey === ayahKey) ?? null;
      if (existing) {
        setBookmarks((prev) => prev.filter((b) => b.ayahKey !== ayahKey));
      }
      return existing;
    },
    [bookmarks]
  );

  const restoreBookmark = useCallback((record: BookmarkRecord) => {
    setBookmarks((prev) => {
      if (prev.some((b) => b.ayahKey === record.ayahKey)) return prev;
      return [record, ...prev].sort((a, b) => b.createdAt - a.createdAt);
    });
  }, []);

  const updateBookmarkNote = useCallback((ayahKey: string, note: string) => {
    const trimmed = note.trim();
    setBookmarks((prev) =>
      prev.map((b) =>
        b.ayahKey === ayahKey ? { ...b, note: trimmed ? trimmed : undefined } : b
      )
    );
  }, []);

  const replaceAllBookmarks = useCallback((next: BookmarkRecord[]) => {
    setBookmarks(parseBookmarks(next));
  }, []);

  const replaceLastRead = useCallback((next: unknown): boolean => {
    const parsed = parseLastRead(next);
    if (!parsed) return false;
    setLastRead(parsed);
    return true;
  }, []);

  const updateLastRead = useCallback((entry: Omit<LastReadRecord, "updatedAt">) => {
    setLastRead((prev) => {
      // Avoid redundant writes if same ayah was just recorded within 2 seconds
      if (prev && prev.ayahKey === entry.ayahKey && Date.now() - prev.updatedAt < 2000) {
        return prev;
      }
      return {
        ...entry,
        updatedAt: Date.now(),
      };
    });
  }, []);

  const clearLastRead = useCallback(() => {
    setLastRead(null);
  }, []);

  return (
    <BookmarksContext.Provider
      value={{
        bookmarks,
        lastRead,
        hydrated,
        isBookmarked,
        toggleBookmark,
        removeBookmark,
        restoreBookmark,
        updateBookmarkNote,
        replaceAllBookmarks,
        replaceLastRead,
        updateLastRead,
        clearLastRead,
      }}
    >
      {children}
    </BookmarksContext.Provider>
  );
}

export function useBookmarks() {
  const ctx = useContext(BookmarksContext);
  if (!ctx) {
    throw new Error("useBookmarks must be used within a BookmarksProvider");
  }
  return ctx;
}
