"use client";

import { SYNC_MAX_AGE_MS } from "@/config/sync-resources";
import type { ApiVerseItem, ApiWordItem, SurahApiResponse } from "@/types/surah";

export const OFFLINE_SYNC_DB_NAME = "living_quran_sync_v1";
export const OFFLINE_SYNC_DB_VERSION = 1;

export const EXPECTED_CHAPTER_COUNT = 114;
export const EXPECTED_VERSE_COUNT = 6236;

export type OfflineLanguagePack = "en" | "ur" | "both";
export type OfflineSyncStatus = "empty" | "downloading" | "ready" | "error";

export interface OfflineSyncState {
  status: OfflineSyncStatus;
  languagePack: OfflineLanguagePack;
  enTranslationId: number;
  urTranslationId: number;
  enTafsirId: number;
  urTafsirId: number;
  reciterId: number;
  syncToken: string | null;
  lastSyncedAt: number | null;
  verifiedAt: number | null;
  verifiedChapters: number;
  verifiedVerses: number;
  completedResources: string[];
  totalResources: number;
  lastError: string | null;
}

export const DEFAULT_OFFLINE_SYNC_STATE: OfflineSyncState = {
  status: "empty",
  languagePack: "both",
  enTranslationId: 85,
  urTranslationId: 234,
  enTafsirId: 169,
  urTafsirId: 159,
  reciterId: 6,
  syncToken: null,
  lastSyncedAt: null,
  verifiedAt: null,
  verifiedChapters: 0,
  verifiedVerses: 0,
  completedResources: [],
  totalResources: 0,
  lastError: null,
};

/**
 * Measured compressed transfer sizes from live QF Content Sync snapshots:
 * - quran_core:1 (~4.3 MB) + chapter_recitations (~0.7 MB) = ~5.0 MB base
 * - English (translations:85 ~0.9 MB + tafsirs:169 ~3.8 MB + wbw:59 ~1.7 MB) = ~6.4 MB
 * - Urdu (translations:234 ~1.0 MB + tafsirs:159 ~2.4 MB + wbw:104 ~1.9 MB) = ~5.3 MB
 */
export const PACK_ESTIMATED_DOWNLOAD_MB: Record<OfflineLanguagePack, number> = {
  en: 11,
  ur: 10,
  both: 17,
};

interface StoredChapter {
  id: number;
  nameSimple: string;
  nameArabic: string;
  revelationPlace: string;
  bismillahPre: boolean;
  versesCount: number;
}

interface StoredWord {
  id: number;
  position: number;
  textUthmani: string;
  textIndopak: string;
}

interface StoredVerse {
  verseKey: string;
  chapterId: number;
  verseNumber: number;
  textUthmani: string;
  textIndopakNastaleeq: string;
  words: StoredWord[];
}

interface StoredTextRow {
  key: string;
  resourceId: number;
  chapterId: number;
  verseKey: string;
  text: string;
}

interface StoredWbwRow {
  key: string;
  resourceId: number;
  chapterId: number;
  verseKey: string;
  meanings: Record<number, string>;
}

interface StoredAudioFile {
  key: string;
  reciterId: number;
  chapterId: number;
  audioUrl: string;
  durationMs: number;
  reciterName: string;
}

interface StoredAudioTimings {
  key: string;
  reciterId: number;
  chapterId: number;
  timestamps: {
    verseKey: string;
    ayahNumber: number;
    timestampFrom: number;
    timestampTo: number;
    segments: number[][];
  }[];
}

function openSyncDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(OFFLINE_SYNC_DB_NAME, OFFLINE_SYNC_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("meta")) {
        db.createObjectStore("meta", { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains("chapters")) {
        db.createObjectStore("chapters", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("verses")) {
        const s = db.createObjectStore("verses", { keyPath: "verseKey" });
        s.createIndex("by_chapter", "chapterId", { unique: false });
      }
      if (!db.objectStoreNames.contains("translations")) {
        const s = db.createObjectStore("translations", { keyPath: "key" });
        s.createIndex("by_res_chapter", ["resourceId", "chapterId"], { unique: false });
      }
      if (!db.objectStoreNames.contains("tafsirs")) {
        const s = db.createObjectStore("tafsirs", { keyPath: "key" });
        s.createIndex("by_res_chapter", ["resourceId", "chapterId"], { unique: false });
      }
      if (!db.objectStoreNames.contains("wbw")) {
        const s = db.createObjectStore("wbw", { keyPath: "key" });
        s.createIndex("by_res_chapter", ["resourceId", "chapterId"], { unique: false });
      }
      if (!db.objectStoreNames.contains("audio_files")) {
        db.createObjectStore("audio_files", { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains("audio_timings")) {
        db.createObjectStore("audio_timings", { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open offline database"));
  });
}

function idbGet<T>(store: IDBObjectStore, key: IDBValidKey): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function idbGetAllByIndex<T>(
  store: IDBObjectStore,
  indexName: string,
  query: IDBValidKey | IDBKeyRange
): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const idx = store.index(indexName);
    const req = idx.getAll(query);
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

function stripTranslationHtml(raw: string): string {
  return raw
    .replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function htmlToParagraphs(raw: string): string[] {
  const withBreaks = raw
    .replace(/<\/(p|div|h[1-6]|li|br)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n");
  const stripped = withBreaks
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
  return stripped
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0);
}

/**
 * Strictly checks whether a complete, verified Content Sync copy exists
 * (all 114 surahs and 6,236 ayahs). Never allows partial/incomplete downloads.
 */
export function isOfflineSyncComplete(state: OfflineSyncState): boolean {
  if (state.status !== "ready") return false;
  return (
    state.verifiedChapters === EXPECTED_CHAPTER_COUNT &&
    state.verifiedVerses === EXPECTED_VERSE_COUNT
  );
}

/**
 * True when Content Sync is past the 7-day sync cadence (QF Developer Terms §3.1).
 * Per QF Terms §3.1 & FAQ: when QF is reachable, sync immediately; when unreachable,
 * keep showing the last complete synced copy even after 7 days.
 */
export function isOfflineSyncOverdue(
  state: OfflineSyncState,
  nowMs: number = Date.now()
): boolean {
  if (!state.lastSyncedAt) return true;
  return nowMs - state.lastSyncedAt >= SYNC_MAX_AGE_MS;
}

export function isOfflineSyncFresh(
  state: OfflineSyncState,
  nowMs: number = Date.now()
): boolean {
  return isOfflineSyncComplete(state) && !isOfflineSyncOverdue(state, nowMs);
}

export async function readOfflineSyncState(): Promise<OfflineSyncState> {
  try {
    const db = await openSyncDb();
    try {
      const tx = db.transaction("meta", "readonly");
      const row = await idbGet<{ key: string; value?: OfflineSyncState }>(
        tx.objectStore("meta"),
        "state"
      );
      if (!row?.value) return { ...DEFAULT_OFFLINE_SYNC_STATE };
      return { ...DEFAULT_OFFLINE_SYNC_STATE, ...row.value };
    } finally {
      db.close();
    }
  } catch {
    return { ...DEFAULT_OFFLINE_SYNC_STATE };
  }
}

/**
 * Deletes ONLY the offline Content Sync IndexedDB database.
 * Never touches localStorage (bookmarks, notes, reading progress, or settings).
 */
export async function deleteOfflineSyncDatabase(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(OFFLINE_SYNC_DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error("Failed to delete offline data"));
    req.onblocked = () => resolve();
  });
}

/**
 * Reads a complete Surah from the verified offline Content Sync store.
 * Per Quran Foundation Developer Terms §3.1 & FAQ:
 * - Never returns partial or incomplete downloads (requires 114 surahs, 6,236 ayahs,
 *   and all verses of the requested chapter).
 * - When Quran Foundation is unreachable, keeps serving the last complete synced copy
 *   even after 7 days (sync runs immediately when connectivity returns).
 */
export async function readOfflineSurah(
  chapterId: number,
  options: {
    page?: number;
    perPage?: number;
    wordLang?: "en" | "ur";
  } = {}
): Promise<SurahApiResponse | null> {
  if (!Number.isInteger(chapterId) || chapterId < 1 || chapterId > 114) return null;

  const state = await readOfflineSyncState();
  if (!isOfflineSyncComplete(state)) return null;

  const page = Math.max(1, options.page ?? 1);
  const perPage = Math.min(50, Math.max(1, options.perPage ?? 50));
  const wordLang = options.wordLang === "ur" ? "ur" : "en";

  const hasEn = state.languagePack === "en" || state.languagePack === "both";
  const hasUr = state.languagePack === "ur" || state.languagePack === "both";

  const db = await openSyncDb();
  try {
    const tx = db.transaction(
      ["chapters", "verses", "translations", "tafsirs", "wbw", "audio_files", "audio_timings"],
      "readonly"
    );

    const chapter = await idbGet<StoredChapter>(tx.objectStore("chapters"), chapterId);
    if (!chapter) return null;

    const allVerses = await idbGetAllByIndex<StoredVerse>(
      tx.objectStore("verses"),
      "by_chapter",
      chapterId
    );
    // Strict completeness guard: never show partial Quran text
    if (allVerses.length !== chapter.versesCount) return null;

    allVerses.sort((a, b) => a.verseNumber - b.verseNumber);

    const [enTrRows, urTrRows, enTafsirRows, urTafsirRows, wbwRows, audioFile, audioTimings] =
      await Promise.all([
        hasEn
          ? idbGetAllByIndex<StoredTextRow>(tx.objectStore("translations"), "by_res_chapter", [
              state.enTranslationId,
              chapterId,
            ])
          : Promise.resolve([] as StoredTextRow[]),
        hasUr
          ? idbGetAllByIndex<StoredTextRow>(tx.objectStore("translations"), "by_res_chapter", [
              state.urTranslationId,
              chapterId,
            ])
          : Promise.resolve([] as StoredTextRow[]),
        hasEn
          ? idbGetAllByIndex<StoredTextRow>(tx.objectStore("tafsirs"), "by_res_chapter", [
              state.enTafsirId,
              chapterId,
            ])
          : Promise.resolve([] as StoredTextRow[]),
        hasUr
          ? idbGetAllByIndex<StoredTextRow>(tx.objectStore("tafsirs"), "by_res_chapter", [
              state.urTafsirId,
              chapterId,
            ])
          : Promise.resolve([] as StoredTextRow[]),
        (wordLang === "ur" && hasUr) || (wordLang === "en" && hasEn)
          ? idbGetAllByIndex<StoredWbwRow>(tx.objectStore("wbw"), "by_res_chapter", [
              wordLang === "ur" ? 104 : 59,
              chapterId,
            ])
          : Promise.resolve([] as StoredWbwRow[]),
        idbGet<StoredAudioFile>(
          tx.objectStore("audio_files"),
          `${state.reciterId}:${chapterId}`
        ),
        idbGet<StoredAudioTimings>(
          tx.objectStore("audio_timings"),
          `${state.reciterId}:${chapterId}`
        ),
      ]);

    const enTrMap = new Map(enTrRows.map((r) => [r.verseKey, r.text]));
    const urTrMap = new Map(urTrRows.map((r) => [r.verseKey, r.text]));
    const enTafsirMap = new Map(enTafsirRows.map((r) => [r.verseKey, r.text]));
    const urTafsirMap = new Map(urTafsirRows.map((r) => [r.verseKey, r.text]));
    const wbwMap = new Map(wbwRows.map((r) => [r.verseKey, r.meanings]));

    const totalRecords = allVerses.length;
    const totalPages = Math.max(1, Math.ceil(totalRecords / perPage));
    const startIdx = (page - 1) * perPage;
    const pageSlice = allVerses.slice(startIdx, startIdx + perPage);

    const verses: ApiVerseItem[] = pageSlice.map((v) => {
      const meanings = wbwMap.get(v.verseKey) ?? {};
      const words: ApiWordItem[] = (v.words ?? []).map((w) => ({
        id: w.id,
        position: w.position,
        textUthmani: w.textUthmani,
        textIndopak: w.textIndopak,
        transliteration: "",
        translation: meanings[w.position] ?? "",
        translationLanguage: wordLang === "ur" ? "urdu" : "english",
      }));

      const enRaw = enTrMap.get(v.verseKey) ?? "";
      const urRaw = urTrMap.get(v.verseKey) ?? "";
      const enTafsirRaw = enTafsirMap.get(v.verseKey) ?? "";
      const urTafsirRaw = urTafsirMap.get(v.verseKey) ?? "";

      return {
        number: v.verseNumber,
        verseKey: v.verseKey,
        textUthmani: v.textUthmani,
        textIndopakNastaleeq: v.textIndopakNastaleeq || v.textUthmani,
        pronunciation: "",
        ...(words.length > 0 ? { words } : {}),
        translations: {
          en: enRaw ? stripTranslationHtml(enRaw) : "",
          ur: urRaw ? stripTranslationHtml(urRaw) : "",
          roman: "",
        },
        tafsirs: {
          en: enTafsirRaw ? htmlToParagraphs(enTafsirRaw) : [],
          ur: urTafsirRaw ? htmlToParagraphs(urTafsirRaw) : [],
        },
      };
    });

    return {
      configured: true,
      provider: "quran-foundation",
      isFallbackPreview: false,
      romanSource: "unavailable",
      chapterId,
      environment: "production",
      cachedAt: state.lastSyncedAt ? new Date(state.lastSyncedAt).toISOString() : undefined,
      pagination: {
        currentPage: page,
        nextPage: page < totalPages ? page + 1 : null,
        totalPages,
        totalRecords,
        perPage,
      },
      verses,
      ...(page === 1
        ? {
            chapterInfo: null,
            audio: audioFile
              ? {
                  audioUrl: audioFile.audioUrl,
                  reciterId: state.reciterId,
                  reciterName: audioFile.reciterName,
                  durationMs: audioFile.durationMs,
                  timestamps: audioTimings?.timestamps ?? [],
                }
              : null,
          }
        : {}),
      credits: {
        provider: "Quran data provided by Quran Foundation.",
        translations: {
          en: hasEn ? "M.A.S. Abdel Haleem" : null,
          ur: hasUr ? "Fatah Muhammad Jalandhari" : null,
          roman: null,
          pronunciation: null,
        },
        reciter: audioFile?.reciterName ?? null,
        tafsir: {
          en: hasEn ? "Tafsir Ibn Kathir (Abridged)" : null,
          ur: hasUr ? "Tafsir Bayan ul Quran" : null,
          chapterInfoSource: null,
        },
      },
    };
  } catch {
    return null;
  } finally {
    db.close();
  }
}

/**
 * Reads a single verse directly from the verified offline store (e.g. for Home "Ayah for today").
 */
export async function readOfflineSingleVerse(
  chapterId: number,
  ayahNumber: number
): Promise<ApiVerseItem | null> {
  const page = Math.ceil(ayahNumber / 50);
  const res = await readOfflineSurah(chapterId, { page, perPage: 50 });
  if (!res?.verses) return null;
  return res.verses.find((v) => v.number === ayahNumber) ?? null;
}
