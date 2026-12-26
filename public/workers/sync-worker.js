/* eslint-disable no-restricted-globals */
/**
 * Living Quran — Offline Content Sync Web Worker
 *
 * Downloads, parses, and batch-writes Quran Foundation Content Sync snapshots
 * and daily delta updates into IndexedDB off the main UI thread.
 *
 * Safety guarantees:
 * - Processes records in small IndexedDB transactions (400 items/batch) with yields
 * - Resumes safely from completedResources after interruption
 * - Never marks store "ready" until all 114 surahs and 6,236 ayahs are verified
 * - Respects HTTP 429 + Retry-After and retries transient network errors
 * - Applies delta upserts and removals cleanly
 */

const DB_NAME = "living_quran_sync_v1";
const DB_VERSION = 1;
const EXPECTED_CHAPTERS = 114;
const EXPECTED_VERSES = 6236;
const BATCH_SIZE = 400;

let activeDb = null;

function sanitizeArabic(raw) {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .replace(/[\uE000-\uF8FF\u06DD]/g, "")
    .replace(/\u25CC/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function openDb() {
  if (activeDb) return Promise.resolve(activeDb);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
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
    req.onsuccess = () => {
      activeDb = req.result;
      resolve(activeDb);
    };
    req.onerror = () => reject(req.error || new Error("Failed to open IndexedDB"));
  });
}

function readMetaState(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("meta", "readonly");
    const req = tx.objectStore("meta").get("state");
    req.onsuccess = () => resolve(req.result ? req.result.value : null);
    req.onerror = () => reject(req.error);
  });
}

function writeMetaState(db, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("meta", "readwrite");
    tx.objectStore("meta").put({ key: "state", value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function clearContentStores(db) {
  const names = [
    "chapters",
    "verses",
    "translations",
    "tafsirs",
    "wbw",
    "audio_files",
    "audio_timings",
  ];
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, "readwrite");
    for (const name of names) {
      tx.objectStore(name).clear();
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function countStore(db, storeName) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).count();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putBatch(db, storeName, items, onBatchDone) {
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const slice = items.slice(i, i + BATCH_SIZE);
    await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      for (const item of slice) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    if (onBatchDone) onBatchDone(Math.min(items.length, i + BATCH_SIZE), items.length);
    await sleep(0);
  }
}

async function fetchJsonWithRetry(url, maxRetries = 3) {
  let lastErr = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (res.status === 429 && attempt < maxRetries) {
        const ra = Number.parseFloat(res.headers.get("Retry-After") || "");
        const waitMs = Number.isFinite(ra) && ra > 0 ? Math.min(65000, ra * 1000) : 1500 * 2 ** attempt;
        await sleep(waitMs);
        continue;
      }
      if (!res.ok) {
        if (res.status >= 500 && attempt < maxRetries) {
          await sleep(1000 * 2 ** attempt);
          continue;
        }
        throw new Error(`Sync request failed (HTTP ${res.status})`);
      }
      const text = await res.text();
      return JSON.parse(text);
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        await sleep(1000 * 2 ** attempt);
        continue;
      }
    }
  }
  throw lastErr || new Error("Unable to fetch sync resource");
}

function buildResourceList(cfg) {
  const list = [{ group: "quran_core", id: 1, label: "Arabic Quran" }];
  if (cfg.languagePack === "en" || cfg.languagePack === "both") {
    list.push({ group: "translations", id: cfg.enTranslationId, label: "English translation" });
    list.push({ group: "tafsirs", id: cfg.enTafsirId, label: "English tafsir" });
    list.push({ group: "word_by_word_translations", id: 59, label: "English word meanings" });
  }
  if (cfg.languagePack === "ur" || cfg.languagePack === "both") {
    list.push({ group: "translations", id: cfg.urTranslationId, label: "Urdu translation" });
    list.push({ group: "tafsirs", id: cfg.urTafsirId, label: "Urdu tafsir" });
    list.push({ group: "word_by_word_translations", id: 104, label: "Urdu word meanings" });
  }
  list.push({
    group: "chapter_recitations",
    id: cfg.reciterId,
    label: "Recitation timestamps",
  });
  return list;
}

function buildResourcesParam(list) {
  const grouped = new Map();
  for (const item of list) {
    const arr = grouped.get(item.group) || [];
    arr.push(item.id);
    grouped.set(item.group, arr);
  }
  return Array.from(grouped.entries())
    .map(([g, ids]) => `${g}:${ids.join(",")}`)
    .join(";");
}

async function ingestSnapshot(db, group, id, payload, reportSubProgress) {
  const records = Array.isArray(payload.records) ? payload.records : [];

  if (group === "quran_core") {
    const chapters = [];
    const verseMap = new Map();
    const wordsByVerse = new Map();

    for (const r of records) {
      if (r.record_type === "chapter") {
        chapters.push({
          id: r.chapter_number || r.id,
          nameSimple: r.name_simple || "",
          nameArabic: r.name_arabic || "",
          revelationPlace: r.revelation_place || "",
          bismillahPre: Boolean(r.bismillah_pre),
          versesCount: r.verses_count || 0,
        });
      } else if (r.record_type === "verse") {
        verseMap.set(r.verse_key, {
          verseKey: r.verse_key,
          chapterId: r.chapter_id,
          verseNumber: r.verse_number,
          textUthmani: sanitizeArabic(r.text_uthmani || r.text_qpc_hafs || ""),
          textIndopakNastaleeq: "",
          words: [],
        });
      } else if (r.record_type === "word") {
        if (r.char_type_name !== "word") continue;
        const arr = wordsByVerse.get(r.verse_key) || [];
        arr.push({
          id: r.id,
          position: r.position,
          textUthmani: sanitizeArabic(r.text_qpc_hafs || r.text_imlaei || ""),
          textIndopak: sanitizeArabic(r.text_indopak_nastaleeq || r.text_indopak || ""),
        });
        wordsByVerse.set(r.verse_key, arr);
      }
    }

    const verses = [];
    for (const [vk, v] of verseMap.entries()) {
      const wList = (wordsByVerse.get(vk) || []).sort((a, b) => a.position - b.position);
      v.words = wList;
      v.textIndopakNastaleeq =
        wList.map((w) => w.textIndopak).filter(Boolean).join(" ") || v.textUthmani;
      verses.push(v);
    }

    await putBatch(db, "chapters", chapters);
    await putBatch(db, "verses", verses, reportSubProgress);
    return;
  }

  if (group === "translations" || group === "tafsirs") {
    const storeName = group === "translations" ? "translations" : "tafsirs";
    const rows = records
      .filter((r) => r.verse_key && typeof r.chapter_id === "number")
      .map((r) => ({
        key: `${id}:${r.verse_key}`,
        resourceId: id,
        chapterId: r.chapter_id,
        verseKey: r.verse_key,
        text: typeof r.text === "string" ? r.text : "",
      }));
    await putBatch(db, storeName, rows, reportSubProgress);
    return;
  }

  if (group === "word_by_word_translations") {
    const grouped = new Map();
    for (const r of records) {
      if (!r.verse_key || r.char_type_name === "end") continue;
      const chapterId = Number.parseInt(String(r.verse_key).split(":")[0] || "0", 10);
      if (!chapterId) continue;
      let entry = grouped.get(r.verse_key);
      if (!entry) {
        entry = {
          key: `${id}:${r.verse_key}`,
          resourceId: id,
          chapterId,
          verseKey: r.verse_key,
          meanings: {},
        };
        grouped.set(r.verse_key, entry);
      }
      if (typeof r.position === "number" && typeof r.text === "string") {
        entry.meanings[r.position] = r.text.trim();
      }
    }
    await putBatch(db, "wbw", Array.from(grouped.values()), reportSubProgress);
    return;
  }

  if (group === "chapter_recitations") {
    const files = [];
    const timingsByChapter = new Map();

    for (const r of records) {
      if (r.record_type === "chapter_audio_file") {
        files.push({
          key: `${id}:${r.chapter_id}`,
          reciterId: id,
          chapterId: r.chapter_id,
          audioUrl: r.audio_url || "",
          durationMs: typeof r.duration_ms === "number" ? r.duration_ms : (r.duration || 0) * 1000,
          reciterName: (r.metadata && r.metadata.artist) || `Reciter #${id}`,
        });
      } else if (r.record_type === "audio_segment" && r.verse_key) {
        const list = timingsByChapter.get(r.chapter_id) || [];
        list.push({
          verseKey: r.verse_key,
          ayahNumber: r.verse_number || Number.parseInt(r.verse_key.split(":")[1] || "0", 10),
          timestampFrom: r.timestamp_from || 0,
          timestampTo: r.timestamp_to || 0,
          segments: Array.isArray(r.segments) ? r.segments : [],
        });
        timingsByChapter.set(r.chapter_id, list);
      }
    }

    const timingRows = Array.from(timingsByChapter.entries()).map(([chapterId, ts]) => {
      ts.sort((a, b) => a.ayahNumber - b.ayahNumber);
      return {
        key: `${id}:${chapterId}`,
        reciterId: id,
        chapterId,
        timestamps: ts,
      };
    });

    await putBatch(db, "audio_files", files);
    await putBatch(db, "audio_timings", timingRows, reportSubProgress);
  }
}

async function handleStartDownload(msg) {
  const db = await openDb();
  const resources = buildResourceList(msg);
  const existing = await readMetaState(db);

  const canResume =
    Boolean(msg.resume) &&
    existing &&
    existing.status !== "ready" &&
    existing.languagePack === msg.languagePack &&
    existing.enTranslationId === msg.enTranslationId &&
    existing.urTranslationId === msg.urTranslationId &&
    existing.enTafsirId === msg.enTafsirId &&
    existing.urTafsirId === msg.urTafsirId &&
    existing.reciterId === msg.reciterId &&
    Array.isArray(existing.completedResources);

  let completed = canResume ? [...existing.completedResources] : [];
  let syncToken = canResume ? existing.syncToken : null;

  if (!canResume) {
    await clearContentStores(db);
  }

  const state = {
    status: "downloading",
    languagePack: msg.languagePack,
    enTranslationId: msg.enTranslationId,
    urTranslationId: msg.urTranslationId,
    enTafsirId: msg.enTafsirId,
    urTafsirId: msg.urTafsirId,
    reciterId: msg.reciterId,
    syncToken,
    lastSyncedAt: existing ? existing.lastSyncedAt : null,
    verifiedAt: null,
    verifiedChapters: 0,
    verifiedVerses: 0,
    completedResources: completed,
    totalResources: resources.length,
    lastError: null,
  };
  await writeMetaState(db, state);
  self.postMessage({ type: "STATE", state });

  // Bootstrap sync token first so daily delta sync can start from this exact sequence
  if (!syncToken) {
    self.postMessage({
      type: "PROGRESS",
      step: 0,
      totalSteps: resources.length,
      percent: 2,
      label: "Preparing sync",
    });
    const resParam = encodeURIComponent(buildResourcesParam(resources));
    const deltaJson = await fetchJsonWithRetry(
      `${msg.apiBase}/api/sync/delta?resources=${resParam}&bootstrap=true&limit=100`
    );
    syncToken = (deltaJson && deltaJson.sync && deltaJson.sync.next_sync_token) || null;
    state.syncToken = syncToken;
    await writeMetaState(db, state);
  }

  for (let i = 0; i < resources.length; i += 1) {
    const resItem = resources[i];
    const resKey = `${resItem.group}:${resItem.id}`;

    if (completed.includes(resKey)) {
      self.postMessage({
        type: "PROGRESS",
        step: i + 1,
        totalSteps: resources.length,
        percent: Math.round(((i + 1) / resources.length) * 95),
        label: resItem.label,
      });
      continue;
    }

    const basePct = Math.round((i / resources.length) * 95);
    const stepSpan = 95 / resources.length;

    self.postMessage({
      type: "PROGRESS",
      step: i + 1,
      totalSteps: resources.length,
      percent: Math.max(3, basePct),
      label: resItem.label,
    });

    const snapUrl = `${msg.apiBase}/api/sync/snapshot?group=${encodeURIComponent(
      resItem.group
    )}&id=${resItem.id}`;
    const snapJson = await fetchJsonWithRetry(snapUrl, 3);

    await ingestSnapshot(db, resItem.group, resItem.id, snapJson, (done, total) => {
      const subRatio = total > 0 ? done / total : 1;
      self.postMessage({
        type: "PROGRESS",
        step: i + 1,
        totalSteps: resources.length,
        percent: Math.min(96, Math.round(basePct + stepSpan * (0.4 + 0.6 * subRatio))),
        label: resItem.label,
      });
    });

    completed.push(resKey);
    state.completedResources = [...completed];
    await writeMetaState(db, state);
  }

  // Strict verification before marking ready (114 surahs, 6,236 ayahs)
  self.postMessage({
    type: "PROGRESS",
    step: resources.length,
    totalSteps: resources.length,
    percent: 98,
    label: "Verifying 114 surahs & 6,236 ayahs",
  });

  const chapterCount = await countStore(db, "chapters");
  const verseCount = await countStore(db, "verses");

  if (chapterCount !== EXPECTED_CHAPTERS || verseCount !== EXPECTED_VERSES) {
    state.status = "error";
    state.verifiedChapters = chapterCount;
    state.verifiedVerses = verseCount;
    state.lastError = `Verification failed (${chapterCount}/114 surahs, ${verseCount}/6236 ayahs).`;
    await writeMetaState(db, state);
    self.postMessage({ type: "ERROR", error: state.lastError, state });
    return;
  }

  const now = Date.now();
  state.status = "ready";
  state.verifiedChapters = chapterCount;
  state.verifiedVerses = verseCount;
  state.verifiedAt = now;
  state.lastSyncedAt = now;
  state.lastError = null;
  await writeMetaState(db, state);

  self.postMessage({
    type: "PROGRESS",
    step: resources.length,
    totalSteps: resources.length,
    percent: 100,
    label: "Ready offline",
  });
  self.postMessage({ type: "READY", state });
}

async function applyDeltaMutations(db, mutations, apiBase) {
  let applied = 0;
  let removed = 0;

  for (const m of mutations) {
    const type = String(m.type || m.action || "").toLowerCase();
    const group = m.resource_group;
    const resId = m.resource_id;

    // If QF requests a snapshot reset for a resource, re-fetch that resource cleanly
    if (type === "snapshot" || type === "snapshot_reset") {
      if (group && typeof resId === "number") {
        const snapJson = await fetchJsonWithRetry(
          `${apiBase}/api/sync/snapshot?group=${encodeURIComponent(group)}&id=${resId}`,
          2
        );
        await ingestSnapshot(db, group, resId, snapJson);
        applied += 1;
      }
      continue;
    }

    const payload = m.payload || m.record || m.data || null;
    const isDelete = type === "delete" || type === "remove" || type === "removed";

    if (group === "translations" || group === "tafsirs") {
      const storeName = group === "translations" ? "translations" : "tafsirs";
      const verseKey = (payload && payload.verse_key) || m.verse_key;
      if (!verseKey || typeof resId !== "number") continue;
      const key = `${resId}:${verseKey}`;
      await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        const store = tx.objectStore(storeName);
        if (isDelete) {
          store.delete(key);
          removed += 1;
        } else if (payload) {
          store.put({
            key,
            resourceId: resId,
            chapterId: payload.chapter_id || Number.parseInt(verseKey.split(":")[0] || "0", 10),
            verseKey,
            text: typeof payload.text === "string" ? payload.text : "",
          });
          applied += 1;
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } else if (group === "quran_core" && payload && payload.verse_key) {
      await new Promise((resolve, reject) => {
        const tx = db.transaction("verses", "readwrite");
        const store = tx.objectStore("verses");
        if (isDelete) {
          store.delete(payload.verse_key);
          removed += 1;
        } else {
          const req = store.get(payload.verse_key);
          req.onsuccess = () => {
            const prev = req.result || {
              verseKey: payload.verse_key,
              chapterId: payload.chapter_id,
              verseNumber: payload.verse_number,
              words: [],
            };
            store.put({
              ...prev,
              textUthmani: sanitizeArabic(payload.text_uthmani || prev.textUthmani || ""),
            });
            applied += 1;
          };
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } else if (group === "word_by_word_translations" && typeof resId === "number") {
      const verseKey = (payload && payload.verse_key) || m.verse_key;
      if (!verseKey) continue;
      const key = `${resId}:${verseKey}`;
      await new Promise((resolve, reject) => {
        const tx = db.transaction("wbw", "readwrite");
        const store = tx.objectStore("wbw");
        if (isDelete && !(payload && typeof payload.position === "number")) {
          store.delete(key);
          removed += 1;
        } else {
          const req = store.get(key);
          req.onsuccess = () => {
            const chapterId = Number.parseInt(String(verseKey).split(":")[0] || "0", 10);
            const prev = req.result || {
              key,
              resourceId: resId,
              chapterId,
              verseKey,
              meanings: {},
            };
            const pos = payload && typeof payload.position === "number" ? payload.position : null;
            if (isDelete && pos !== null) {
              delete prev.meanings[pos];
              store.put(prev);
              removed += 1;
            } else if (pos !== null && payload && typeof payload.text === "string") {
              prev.meanings[pos] = payload.text.trim();
              store.put(prev);
              applied += 1;
            }
          };
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } else if (group === "chapter_recitations" && typeof resId === "number" && payload) {
      const chapterId = payload.chapter_id;
      if (!chapterId) continue;
      const key = `${resId}:${chapterId}`;
      if (payload.record_type === "chapter_audio_file") {
        await new Promise((resolve, reject) => {
          const tx = db.transaction("audio_files", "readwrite");
          const store = tx.objectStore("audio_files");
          if (isDelete) {
            store.delete(key);
            removed += 1;
            self.postMessage({ type: "AUDIO_REMOVED", reciterId: resId, chapterId });
          } else {
            store.put({
              key,
              reciterId: resId,
              chapterId,
              audioUrl: payload.audio_url || "",
              durationMs:
                typeof payload.duration_ms === "number"
                  ? payload.duration_ms
                  : (payload.duration || 0) * 1000,
              reciterName:
                (payload.metadata && payload.metadata.artist) || `Reciter #${resId}`,
            });
            applied += 1;
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }
    }
  }

  return { applied, removed };
}

async function handleCheckDelta(msg) {
  const db = await openDb();
  const state = await readMetaState(db);
  if (!state || state.status !== "ready") {
    self.postMessage({ type: "DELTA_DONE", state, applied: 0, removed: 0 });
    return;
  }

  const resources = buildResourceList(state);
  const resParam = encodeURIComponent(buildResourcesParam(resources));
  let token = state.syncToken;
  let totalApplied = 0;
  let totalRemoved = 0;
  let pages = 0;

  while (pages < 10) {
    pages += 1;
    const qs = token
      ? `resources=${resParam}&sync_token=${encodeURIComponent(token)}&limit=100`
      : `resources=${resParam}&bootstrap=true&limit=100`;
    const json = await fetchJsonWithRetry(`${msg.apiBase}/api/sync/delta?${qs}`, 2);
    const sync = json && json.sync ? json.sync : {};
    const mutations = Array.isArray(sync.mutations) ? sync.mutations : [];

    // On bootstrap (no previous token), just capture the sequence token without re-ingesting
    if (token && mutations.length > 0) {
      const counts = await applyDeltaMutations(db, mutations, msg.apiBase);
      totalApplied += counts.applied;
      totalRemoved += counts.removed;
    }

    if (sync.next_sync_token) {
      token = sync.next_sync_token;
    }
    if (!sync.has_more) break;
  }

  const chapterCount = await countStore(db, "chapters");
  const verseCount = await countStore(db, "verses");

  state.syncToken = token;
  state.lastSyncedAt = Date.now();
  state.verifiedChapters = chapterCount;
  state.verifiedVerses = verseCount;
  if (chapterCount !== EXPECTED_CHAPTERS || verseCount !== EXPECTED_VERSES) {
    state.status = "error";
    state.lastError = "Offline copy is incomplete after sync. Please re-download.";
  } else {
    state.lastError = null;
  }
  await writeMetaState(db, state);

  self.postMessage({
    type: "DELTA_DONE",
    state,
    applied: totalApplied,
    removed: totalRemoved,
  });
}

async function handleDeleteAll() {
  if (activeDb) {
    activeDb.close();
    activeDb = null;
  }
  await new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error("Failed to delete offline data"));
    req.onblocked = () => resolve();
  });
  self.postMessage({ type: "DELETED" });
}

self.onmessage = async (event) => {
  const msg = event.data || {};
  try {
    if (msg.type === "START_DOWNLOAD") {
      await handleStartDownload(msg);
    } else if (msg.type === "CHECK_DELTA") {
      await handleCheckDelta(msg);
    } else if (msg.type === "DELETE_ALL") {
      await handleDeleteAll();
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : "Offline sync failed.";
    try {
      const db = await openDb();
      const prev = await readMetaState(db);
      if (prev && prev.status === "downloading") {
        prev.status = "error";
        prev.lastError = errorMsg;
        await writeMetaState(db, prev);
        self.postMessage({ type: "ERROR", error: errorMsg, state: prev });
        return;
      }
    } catch {
      // Ignore secondary DB error
    }
    self.postMessage({ type: "ERROR", error: errorMsg });
  }
};
