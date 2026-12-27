"use client";

import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { apiUrl, isNativeCapacitor } from "@/lib/api-url";

const AUDIO_META_KEY = "living_quran_audio_downloads_v1";
const AUDIO_WEB_DB = "living_quran_audio_private_v1";
const AUDIO_WEB_STORE = "files";

export interface DownloadedSurahAudio {
  key: string; // `${reciterId}:${surahId}`
  reciterId: number;
  reciterName: string;
  surahId: number;
  filePath: string;
  byteSize: number;
  audioUrl: string;
  downloadedAt: number;
}

export interface AudioDownloadProgress {
  key: string;
  reciterId: number;
  surahId: number;
  receivedBytes: number;
  totalBytes: number;
  percent: number;
}

export function makeAudioKey(reciterId: number, surahId: number): string {
  return `${reciterId}:${surahId}`;
}

function makePrivateFilePath(reciterId: number, surahId: number): string {
  const padded = String(surahId).padStart(3, "0");
  return `offline-audio/reciter-${reciterId}/surah-${padded}.mp3`;
}

export function readDownloadedAudioList(): DownloadedSurahAudio[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(AUDIO_META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DownloadedSurahAudio[]) : [];
  } catch {
    return [];
  }
}

function writeDownloadedAudioList(list: DownloadedSurahAudio[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AUDIO_META_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

function openWebAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(AUDIO_WEB_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(AUDIO_WEB_STORE)) {
        db.createObjectStore(AUDIO_WEB_STORE, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open private audio store"));
  });
}

async function putWebAudioBlob(key: string, blob: Blob): Promise<void> {
  const db = await openWebAudioDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AUDIO_WEB_STORE, "readwrite");
      tx.objectStore(AUDIO_WEB_STORE).put({ key, blob });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

async function getWebAudioBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openWebAudioDb();
    try {
      return await new Promise<Blob | null>((resolve, reject) => {
        const tx = db.transaction(AUDIO_WEB_STORE, "readonly");
        const req = tx.objectStore(AUDIO_WEB_STORE).get(key);
        req.onsuccess = () => resolve((req.result?.blob as Blob | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

async function deleteWebAudioBlob(key: string): Promise<void> {
  try {
    const db = await openWebAudioDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(AUDIO_WEB_STORE, "readwrite");
        tx.objectStore(AUDIO_WEB_STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } catch {
    // Ignore
  }
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Resolves a playable local URL for a downloaded Arabic recitation stored in
 * app-private storage (Directory.Data on Android; private IndexedDB on web).
 * Returns null if not downloaded.
 */
export async function resolveOfflineArabicAudioUrl(
  reciterId: number,
  surahId: number
): Promise<{ url: string; isObjectUrl: boolean } | null> {
  const key = makeAudioKey(reciterId, surahId);
  const list = readDownloadedAudioList();
  const entry = list.find((item) => item.key === key);
  if (!entry) return null;

  if (isNativeCapacitor()) {
    try {
      const uriRes = await Filesystem.getUri({
        directory: Directory.Data,
        path: entry.filePath,
      });
      if (!uriRes?.uri) return null;
      return { url: Capacitor.convertFileSrc(uriRes.uri), isObjectUrl: false };
    } catch {
      return null;
    }
  }

  const blob = await getWebAudioBlob(key);
  if (!blob) return null;
  return { url: URL.createObjectURL(blob), isObjectUrl: true };
}

/**
 * Downloads a single Surah's official Quran Foundation Arabic recitation MP3
 * into app-private storage with real byte progress and AbortSignal cancel support.
 * Translation audio is NEVER downloaded (strictly online-only).
 */
export async function downloadOfflineSurahAudio(options: {
  reciterId: number;
  reciterName: string;
  surahId: number;
  audioUrl?: string;
  signal?: AbortSignal;
  onProgress?: (p: AudioDownloadProgress) => void;
}): Promise<DownloadedSurahAudio> {
  const { reciterId, reciterName, surahId, signal, onProgress } = options;
  const key = makeAudioKey(reciterId, surahId);

  let resolvedUrl = (options.audioUrl || "").trim();
  if (!resolvedUrl) {
    const metaRes = await fetch(
      apiUrl(`/api/surah/${surahId}?page=1&per_page=1&reciter_id=${reciterId}`),
      { cache: "no-store", signal }
    );
    if (!metaRes.ok) {
      throw new Error("Could not find recitation audio for this surah.");
    }
    const metaJson = (await metaRes.json()) as {
      audio?: { audioUrl?: string; reciterName?: string } | null;
    };
    resolvedUrl = metaJson.audio?.audioUrl?.trim() ?? "";
  }

  if (!resolvedUrl) {
    throw new Error("Audio file is unavailable for this reciter and surah.");
  }

  const proxyUrl = apiUrl(`/api/audio-proxy?url=${encodeURIComponent(resolvedUrl)}`);
  const res = await fetch(proxyUrl, { cache: "no-store", signal });
  if (!res.ok || !res.body) {
    throw new Error(`Audio download failed (HTTP ${res.status}).`);
  }

  const totalBytes = Number.parseInt(res.headers.get("content-length") ?? "0", 10) || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let receivedBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      receivedBytes += value.byteLength;
      if (onProgress) {
        onProgress({
          key,
          reciterId,
          surahId,
          receivedBytes,
          totalBytes,
          percent: totalBytes > 0 ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100)) : 50,
        });
      }
    }
  }

  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  const merged = new Uint8Array(receivedBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const filePath = makePrivateFilePath(reciterId, surahId);

  if (isNativeCapacitor()) {
    const base64 = uint8ArrayToBase64(merged);
    await Filesystem.writeFile({
      path: filePath,
      data: base64,
      directory: Directory.Data,
      recursive: true,
    });
  } else {
    await putWebAudioBlob(key, new Blob([merged], { type: "audio/mpeg" }));
  }

  const record: DownloadedSurahAudio = {
    key,
    reciterId,
    reciterName: reciterName || `Reciter #${reciterId}`,
    surahId,
    filePath,
    byteSize: receivedBytes,
    audioUrl: resolvedUrl,
    downloadedAt: Date.now(),
  };

  const prev = readDownloadedAudioList().filter((item) => item.key !== key);
  prev.push(record);
  writeDownloadedAudioList(prev);

  if (onProgress) {
    onProgress({
      key,
      reciterId,
      surahId,
      receivedBytes,
      totalBytes: receivedBytes,
      percent: 100,
    });
  }

  return record;
}

/**
 * Deletes a single downloaded Surah audio file from app-private storage.
 * Called both on user delete and when Content Sync reports a removal.
 */
export async function deleteOfflineSurahAudio(
  reciterId: number,
  surahId: number
): Promise<void> {
  const key = makeAudioKey(reciterId, surahId);
  const list = readDownloadedAudioList();
  const entry = list.find((item) => item.key === key);
  const filePath = entry?.filePath ?? makePrivateFilePath(reciterId, surahId);

  if (isNativeCapacitor()) {
    try {
      await Filesystem.deleteFile({
        directory: Directory.Data,
        path: filePath,
      });
    } catch {
      // File may already be absent
    }
  } else {
    await deleteWebAudioBlob(key);
  }

  writeDownloadedAudioList(list.filter((item) => item.key !== key));
}

/**
 * Deletes ALL downloaded Arabic recitation files from app-private storage.
 * Never touches bookmarks, notes, settings, or Content Sync text.
 */
export async function deleteAllOfflineAudio(): Promise<void> {
  const list = readDownloadedAudioList();
  if (isNativeCapacitor()) {
    try {
      await Filesystem.rmdir({
        directory: Directory.Data,
        path: "offline-audio",
        recursive: true,
      });
    } catch {
      for (const item of list) {
        await Filesystem.deleteFile({
          directory: Directory.Data,
          path: item.filePath,
        }).catch(() => {});
      }
    }
  } else if (typeof indexedDB !== "undefined") {
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(AUDIO_WEB_DB);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  }
  writeDownloadedAudioList([]);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ============================================================================
// Private In-App Translation Audio Downloads (ONLY when source.allowDownload === true)
// Stored in app-private Directory.Data/offline-translation-audio/... (no export, no backup)
// ============================================================================

const TR_AUDIO_META_KEY = "living_quran_tr_audio_downloads_v1";

export interface DownloadedTranslationSurah {
  key: string; // `${sourceId}:${surahId}`
  sourceId: string;
  surahId: number;
  ayahCount: number;
  byteSize: number;
  downloadedAt: number;
}

export function readDownloadedTranslationList(): DownloadedTranslationSurah[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TR_AUDIO_META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DownloadedTranslationSurah[]) : [];
  } catch {
    return [];
  }
}

function writeDownloadedTranslationList(list: DownloadedTranslationSurah[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TR_AUDIO_META_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}

function makePrivateTranslationAyahPath(sourceId: string, surahId: number, ayahNumber: number): string {
  const s = String(surahId).padStart(3, "0");
  const a = String(ayahNumber).padStart(3, "0");
  return `offline-translation-audio/${sourceId}/${s}/${a}.mp3`;
}

export function hasOfflineTranslationSurah(
  sourceId: string,
  allowDownload: boolean,
  surahId: number
): boolean {
  if (!allowDownload || !isNativeCapacitor()) return false;
  const list = readDownloadedTranslationList();
  return list.some((item) => item.key === `${sourceId}:${surahId}`);
}

export async function resolveOfflineTranslationAyahAudioUrl(
  sourceId: string,
  allowDownload: boolean,
  surahId: number,
  ayahNumber: number
): Promise<string | null> {
  if (!hasOfflineTranslationSurah(sourceId, allowDownload, surahId)) return null;
  try {
    const uriRes = await Filesystem.getUri({
      directory: Directory.Data,
      path: makePrivateTranslationAyahPath(sourceId, surahId, ayahNumber),
    });
    return uriRes?.uri ? Capacitor.convertFileSrc(uriRes.uri) : null;
  } catch {
    return null;
  }
}

export async function downloadOfflineTranslationSurahAudio(options: {
  source: { id: string; sourceHost: string; subfolder: string; allowDownload: boolean };
  surahId: number;
  ayahCount: number;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}): Promise<DownloadedTranslationSurah> {
  const { source, surahId, ayahCount, signal, onProgress } = options;
  if (!source.allowDownload) {
    throw new Error("Offline download is not enabled for this translation audio source.");
  }
  if (!isNativeCapacitor()) {
    throw new Error("Private offline translation downloads are only available in the Android app.");
  }

  let totalBytes = 0;
  const sPad = String(surahId).padStart(3, "0");
  for (let ayah = 1; ayah <= ayahCount; ayah += 1) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const aPad = String(ayah).padStart(3, "0");
    const upstream = `https://${source.sourceHost}/data/${source.subfolder}/${sPad}${aPad}.mp3`;
    const res = await fetch(apiUrl(`/api/audio-proxy?url=${encodeURIComponent(upstream)}`), {
      cache: "no-store",
      signal,
    });
    if (!res.ok) throw new Error(`Failed downloading ayah ${surahId}:${ayah}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    totalBytes += bytes.byteLength;
    await Filesystem.writeFile({
      path: makePrivateTranslationAyahPath(source.id, surahId, ayah),
      data: uint8ArrayToBase64(bytes),
      directory: Directory.Data,
      recursive: true,
    });
    if (onProgress) onProgress(Math.round((ayah / ayahCount) * 100));
  }

  const key = `${source.id}:${surahId}`;
  const record: DownloadedTranslationSurah = {
    key,
    sourceId: source.id,
    surahId,
    ayahCount,
    byteSize: totalBytes,
    downloadedAt: Date.now(),
  };
  const next = readDownloadedTranslationList().filter((item) => item.key !== key);
  next.push(record);
  writeDownloadedTranslationList(next);
  return record;
}

export async function deleteOfflineTranslationSurahAudio(
  sourceId: string,
  surahId: number
): Promise<void> {
  const sPad = String(surahId).padStart(3, "0");
  if (isNativeCapacitor()) {
    try {
      await Filesystem.rmdir({
        directory: Directory.Data,
        path: `offline-translation-audio/${sourceId}/${sPad}`,
        recursive: true,
      });
    } catch {
      // Ignore if absent
    }
  }
  const key = `${sourceId}:${surahId}`;
  writeDownloadedTranslationList(
    readDownloadedTranslationList().filter((item) => item.key !== key)
  );
}
