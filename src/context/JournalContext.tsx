"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export interface JournalEntry {
  ayahKey: string;
  surahId: number;
  ayahNumber: number;
  surahName: string;
  text: string;
  updatedAt: number;
}

const JOURNAL_STORAGE_KEY = "living-quran-journal-v1";

function parseEntries(raw: unknown): JournalEntry[] {
  if (!Array.isArray(raw)) return [];
  const valid: JournalEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Partial<JournalEntry>;
    if (
      typeof obj.ayahKey === "string" &&
      typeof obj.surahId === "number" &&
      typeof obj.ayahNumber === "number" &&
      typeof obj.surahName === "string" &&
      typeof obj.text === "string" &&
      obj.text.trim().length > 0 &&
      typeof obj.updatedAt === "number"
    ) {
      valid.push({
        ayahKey: obj.ayahKey,
        surahId: obj.surahId,
        ayahNumber: obj.ayahNumber,
        surahName: obj.surahName,
        text: obj.text.trim(),
        updatedAt: obj.updatedAt,
      });
    }
  }
  return valid.sort((a, b) => b.updatedAt - a.updatedAt);
}

interface JournalContextValue {
  entries: JournalEntry[];
  hydrated: boolean;
  getEntry: (ayahKey: string) => JournalEntry | undefined;
  saveEntry: (entry: Omit<JournalEntry, "updatedAt">) => void;
  removeEntry: (ayahKey: string) => JournalEntry | null;
  restoreEntry: (entry: JournalEntry) => void;
  replaceAllEntries: (next: JournalEntry[]) => void;
}

const JournalContext = createContext<JournalContextValue | null>(null);

export function JournalProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(JOURNAL_STORAGE_KEY);
      if (raw) {
        setEntries(parseEntries(JSON.parse(raw)));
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
      window.localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Ignore storage errors
    }
  }, [entries, hydrated]);

  const getEntry = useCallback(
    (ayahKey: string) => entries.find((e) => e.ayahKey === ayahKey),
    [entries]
  );

  const saveEntry = useCallback((entry: Omit<JournalEntry, "updatedAt">) => {
    const trimmed = entry.text.trim();
    if (!trimmed) {
      setEntries((prev) => prev.filter((e) => e.ayahKey !== entry.ayahKey));
      return;
    }
    const nextRecord: JournalEntry = {
      ...entry,
      text: trimmed,
      updatedAt: Date.now(),
    };
    setEntries((prev) => [
      nextRecord,
      ...prev.filter((e) => e.ayahKey !== entry.ayahKey),
    ]);
  }, []);

  const removeEntry = useCallback(
    (ayahKey: string) => {
      const existing = entries.find((e) => e.ayahKey === ayahKey) ?? null;
      if (existing) {
        setEntries((prev) => prev.filter((e) => e.ayahKey !== ayahKey));
      }
      return existing;
    },
    [entries]
  );

  const restoreEntry = useCallback((entry: JournalEntry) => {
    setEntries((prev) => {
      if (prev.some((e) => e.ayahKey === entry.ayahKey)) return prev;
      return [entry, ...prev].sort((a, b) => b.updatedAt - a.updatedAt);
    });
  }, []);

  const replaceAllEntries = useCallback((next: JournalEntry[]) => {
    setEntries(parseEntries(next));
  }, []);

  return (
    <JournalContext.Provider
      value={{
        entries,
        hydrated,
        getEntry,
        saveEntry,
        removeEntry,
        restoreEntry,
        replaceAllEntries,
      }}
    >
      {children}
    </JournalContext.Provider>
  );
}

export function useJournal() {
  const ctx = useContext(JournalContext);
  if (!ctx) {
    throw new Error("useJournal must be used within a JournalProvider");
  }
  return ctx;
}
