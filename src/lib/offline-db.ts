"use client";

import { QURAN_SURAH_INDEX, QURAN_SURAH_MAP } from "@/data/quran-index";
import { getTranslationVoiceById } from "./translation-audio";
import type {
  ApiAudioData,
  ApiChapterInfo,
  ApiCredits,
  ApiVerseItem,
  SurahApiResponse,
} from "@/types/surah";

const DB_NAME = "living-quran-offline-v1";
const DB_VERSION = 1;
const STORE_SURAHS = "surahs";
const STORE_AUDIO_META = "audio_meta";
export const AUDIO_CACHE_NAME = "living-quran-audio-v1";

export interface OfflineSurahRecord {
  surahId: number;
  verses: ApiVerseItem[];
  totalRecords: number;
  chapterInfo: ApiChapterInfo | null;
  audio: ApiAudioData | null;
  credits: ApiCredits | null;
  environment?: "production" | "prelive";
  savedAt: number;
}

export type OfflineAudioKind = "arabic" | "en" | "ur";

export interface OfflineAudioMetaRecord {
  key: string; // `${surahId}:${kind}:${voiceId}`
  surahId: number;
  kind: OfflineAudioKind;
  voiceId: string;
  urls: string[];
  totalBytes: number;
  savedAt: number;
}

export interface OfflineStorageSummary {
  savedSurahIds: number[];
  audioSurahIds: number[];
  audioEntries: OfflineAudioMetaRecord[];
  estimatedUsageBytes: number | null;
  estimatedQuotaBytes: number | null;
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this browser."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SURAHS)) {
        db.createObjectStore(STORE_SURAHS, { keyPath: "surahId" });
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO_META)) {
        db.createObjectStore(STORE_AUDIO_META, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB."));
  });
}

export async function getOfflineSurah(surahId: number): Promise<OfflineSurahRecord | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_SURAHS, "readonly");
      const req = tx.objectStore(STORE_SURAHS).get(surahId);
      req.onsuccess = () => resolve((req.result as OfflineSurahRecord | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveOfflineSurah(record: OfflineSurahRecord): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SURAHS, "readwrite");
      tx.objectStore(STORE_SURAHS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore quota/storage errors gracefully
  }
}

export async function listOfflineAudioMeta(): Promise<OfflineAudioMetaRecord[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_AUDIO_META, "readonly");
      const req = tx.objectStore(STORE_AUDIO_META).getAll();
      req.onsuccess = () => resolve((req.result as OfflineAudioMetaRecord[]) ?? []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function getOfflineStorageSummary(): Promise<OfflineStorageSummary> {
  let savedSurahIds: number[] = [];
  let audioEntries: OfflineAudioMetaRecord[] = [];
  let estimatedUsageBytes: number | null = null;
  let estimatedQuotaBytes: number | null = null;

  try {
    const db = await openOfflineDb();
    savedSurahIds = await new Promise((resolve) => {
      const tx = db.transaction(STORE_SURAHS, "readonly");
      const req = tx.objectStore(STORE_SURAHS).getAllKeys();
      req.onsuccess = () =>
        resolve(
          ((req.result as number[]) ?? []).filter((n) => typeof n === "number").sort((a, b) => a - b)
        );
      req.onerror = () => resolve([]);
    });
    audioEntries = await listOfflineAudioMeta();
  } catch {
    // Ignore
  }

  try {
    if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      estimatedUsageBytes = typeof est.usage === "number" ? est.usage : null;
      estimatedQuotaBytes = typeof est.quota === "number" ? est.quota : null;
    }
  } catch {
    // Ignore
  }

  const audioSurahIds = Array.from(new Set(audioEntries.map((e) => e.surahId))).sort(
    (a, b) => a - b
  );

  return {
    savedSurahIds,
    audioSurahIds,
    audioEntries,
    estimatedUsageBytes,
    estimatedQuotaBytes,
  };
}

/**
 * Clears ONLY offline IndexedDB + audio/API Cache Storage.
 * Never touches localStorage (bookmarks, private journal, last read, settings remain intact).
 */
export async function clearAllOfflineData(): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_SURAHS, STORE_AUDIO_META], "readwrite");
      tx.objectStore(STORE_SURAHS).clear();
      tx.objectStore(STORE_AUDIO_META).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }

  try {
    if (typeof caches !== "undefined") {
      await caches.delete(AUDIO_CACHE_NAME);
      await caches.delete("living-quran-api-v1");
    }
  } catch {
    // Ignore
  }
}

/**
 * Fetches all pages of a single Surah from /api/surah/[id] and persists to IndexedDB.
 */
async function fetchAndStoreFullSurah(
  surahId: number,
  paramsBase: {
    enTrId?: number | null;
    urTrId?: number | null;
    enTafsirId?: number | null;
    urTafsirId?: number | null;
    reciterId?: number | null;
  },
  signal?: AbortSignal
): Promise<boolean> {
  const verses: ApiVerseItem[] = [];
  let page = 1;
  let chapterInfo: ApiChapterInfo | null = null;
  let audio: ApiAudioData | null = null;
  let credits: ApiCredits | null = null;
  let environment: "production" | "prelive" | undefined;
  let totalRecords = QURAN_SURAH_MAP[surahId]?.ayahCount ?? 0;

  while (true) {
    if (signal?.aborted) return false;
    const params = new URLSearchParams({
      page: String(page),
      per_page: "50",
    });
    if (paramsBase.enTrId) params.set("en_tr_id", String(paramsBase.enTrId));
    if (paramsBase.urTrId) params.set("ur_tr_id", String(paramsBase.urTrId));
    if (paramsBase.enTafsirId) params.set("en_tafsir_id", String(paramsBase.enTafsirId));
    if (paramsBase.urTafsirId) params.set("ur_tafsir_id", String(paramsBase.urTafsirId));
    if (paramsBase.reciterId) params.set("reciter_id", String(paramsBase.reciterId));

    const res = await fetch(`/api/surah/${surahId}?${params.toString()}`, { signal });
    if (!res.ok) return false;
    const json = (await res.json()) as SurahApiResponse;
    if (!json.configured || !json.verses) return false;

    if (page === 1) {
      chapterInfo = json.chapterInfo ?? null;
      audio = json.audio ?? null;
      credits = json.credits ?? null;
      environment = json.environment;
      if (json.pagination?.totalRecords) totalRecords = json.pagination.totalRecords;
    }

    const seen = new Set(verses.map((v) => v.number));
    for (const v of json.verses) {
      if (!seen.has(v.number)) verses.push(v);
    }

    if (!json.pagination?.nextPage) break;
    page = json.pagination.nextPage;
  }

  verses.sort((a, b) => a.number - b.number);
  await saveOfflineSurah({
    surahId,
    verses,
    totalRecords: totalRecords || verses.length,
    chapterInfo,
    audio,
    credits,
    environment,
    savedAt: Date.now(),
  });
  return true;
}

/**
 * Downloads all 114 Surahs text/translations/metadata into IndexedDB with polite concurrency (2 at a time).
 * Skips Surahs already saved in IndexedDB unless forceRefresh is true.
 */
export async function downloadAllSurahsText(options: {
  enTrId?: number | null;
  urTrId?: number | null;
  enTafsirId?: number | null;
  urTafsirId?: number | null;
  reciterId?: number | null;
  signal?: AbortSignal;
  onProgress?: (completed: number, total: number) => void;
}): Promise<{ completed: number; total: number; cancelled: boolean }> {
  const total = QURAN_SURAH_INDEX.length;
  const existing = await getOfflineStorageSummary();
  const existingSet = new Set(existing.savedSurahIds);
  let completed = existingSet.size;
  options.onProgress?.(completed, total);

  const queue = QURAN_SURAH_INDEX.map((s) => s.id).filter((id) => !existingSet.has(id));
  const CONCURRENCY = 2;

  let cursor = 0;
  async function worker() {
    while (cursor < queue.length) {
      if (options.signal?.aborted) return;
      const surahId = queue[cursor++];
      try {
        const ok = await fetchAndStoreFullSurah(surahId, options, options.signal);
        if (ok) {
          completed += 1;
          options.onProgress?.(completed, total);
        }
      } catch {
        // Continue politely on transient single-Surah failure
      }
      // Small 120ms breath between Surahs to stay polite with QF Production rate limits
      if (!options.signal?.aborted) {
        await new Promise((r) => setTimeout(r, 120));
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  return {
    completed,
    total,
    cancelled: Boolean(options.signal?.aborted),
  };
}

/**
 * Builds the canonical cache key URL for an audio track via our allowlisted /api/audio-proxy.
 */
export function buildProxiedAudioUrl(rawAudioUrl: string): string {
  return `/api/audio-proxy?url=${encodeURIComponent(rawAudioUrl)}`;
}

/**
 * Checks Cache Storage for a cached audio response and returns an Object URL if found.
 */
export async function matchCachedAudioObjectUrl(rawAudioUrl: string): Promise<string | null> {
  if (typeof caches === "undefined" || !rawAudioUrl) return null;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const proxied = buildProxiedAudioUrl(rawAudioUrl);
    const hit = (await cache.match(proxied)) ?? (await cache.match(rawAudioUrl));
    if (!hit) return null;
    const blob = await hit.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

/**
 * Downloads per-Surah audio (Arabic chapter MP3 OR English/Urdu ayah-by-ayah MP3s) into Cache Storage.
 */
export async function downloadSurahAudio(options: {
  surahId: number;
  kind: OfflineAudioKind;
  voiceId: string;
  arabicChapterUrl?: string | null;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  const meta = QURAN_SURAH_MAP[options.surahId];
  if (!meta) return false;

  const urls: string[] = [];
  if (options.kind === "arabic") {
    if (!options.arabicChapterUrl) return false;
    urls.push(buildProxiedAudioUrl(options.arabicChapterUrl));
  } else {
    const voice = getTranslationVoiceById(options.kind, options.voiceId);
    for (let ayah = 1; ayah <= meta.ayahCount; ayah += 1) {
      urls.push(buildProxiedAudioUrl(voice.getAyahAudioUrl(options.surahId, ayah)));
    }
  }

  const cache = await caches.open(AUDIO_CACHE_NAME);
  let done = 0;
  let totalBytes = 0;
  const CONCURRENCY = options.kind === "arabic" ? 1 : 3;
  let cursor = 0;

  async function worker() {
    while (cursor < urls.length) {
      if (options.signal?.aborted) return;
      const target = urls[cursor++];
      const existing = await cache.match(target);
      if (existing) {
        const len = Number(existing.headers.get("content-length") || 0);
        totalBytes += len;
        done += 1;
        options.onProgress?.(Math.round((done / urls.length) * 100));
        continue;
      }
      const res = await fetch(target, { signal: options.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const clone = res.clone();
      const buf = await res.arrayBuffer();
      totalBytes += buf.byteLength;
      await cache.put(target, clone);
      done += 1;
      options.onProgress?.(Math.round((done / urls.length) * 100));
    }
  }

  try {
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    if (options.signal?.aborted) return false;

    const db = await openOfflineDb();
    const record: OfflineAudioMetaRecord = {
      key: `${options.surahId}:${options.kind}:${options.voiceId}`,
      surahId: options.surahId,
      kind: options.kind,
      voiceId: options.voiceId,
      urls,
      totalBytes,
      savedAt: Date.now(),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO_META, "readwrite");
      tx.objectStore(STORE_AUDIO_META).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

export async function deleteSurahAudio(key: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    const record = await new Promise<OfflineAudioMetaRecord | null>((resolve) => {
      const tx = db.transaction(STORE_AUDIO_META, "readonly");
      const req = tx.objectStore(STORE_AUDIO_META).get(key);
      req.onsuccess = () => resolve((req.result as OfflineAudioMetaRecord | undefined) ?? null);
      req.onerror = () => resolve(null);
    });

    if (record && typeof caches !== "undefined") {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      await Promise.all(record.urls.map((u) => cache.delete(u).catch(() => false)));
    }

    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_AUDIO_META, "readwrite");
      tx.objectStore(STORE_AUDIO_META).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
