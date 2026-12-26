"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { SYNC_CHECK_INTERVAL_MS } from "@/config/sync-resources";
import { useSettings } from "@/context/SettingsContext";
import { apiUrl } from "@/lib/api-url";
import { deleteOfflineSurahAudio } from "@/lib/offline-audio-store";
import {
  DEFAULT_OFFLINE_SYNC_STATE,
  deleteOfflineSyncDatabase,
  isOfflineSyncComplete,
  isOfflineSyncOverdue,
  readOfflineSyncState,
  type OfflineLanguagePack,
  type OfflineSyncState,
} from "@/lib/offline-sync-db";

export interface OfflineSyncProgress {
  percent: number;
  step: number;
  totalSteps: number;
  label: string;
}

interface OfflineSyncContextValue {
  syncState: OfflineSyncState;
  isReadyOffline: boolean;
  isSyncOverdue: boolean;
  isDownloading: boolean;
  isUpdating: boolean;
  isDeleting: boolean;
  progress: OfflineSyncProgress | null;
  lastUpdateSummary: string | null;
  startDownload: (pack: OfflineLanguagePack, options?: { resume?: boolean }) => void;
  cancelDownload: () => void;
  checkForUpdates: (force?: boolean) => void;
  deleteOfflineData: () => Promise<void>;
}

const OfflineSyncContext = createContext<OfflineSyncContextValue | null>(null);

function resolveWorkerApiBase(): string {
  const sample = apiUrl("/api/sync/delta");
  if (sample.startsWith("http://") || sample.startsWith("https://")) {
    return sample.replace(/\/api\/sync\/delta$/, "");
  }
  if (typeof window !== "undefined") {
    return window.location.origin;
  }
  return "";
}

export function OfflineSyncProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  const [syncState, setSyncState] = useState<OfflineSyncState>(DEFAULT_OFFLINE_SYNC_STATE);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [progress, setProgress] = useState<OfflineSyncProgress | null>(null);
  const [lastUpdateSummary, setLastUpdateSummary] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const hydratedRef = useRef(false);
  const autoCheckedRef = useRef(false);

  const ensureWorker = useCallback(() => {
    if (typeof window === "undefined" || typeof Worker === "undefined") return null;
    if (workerRef.current) return workerRef.current;

    const worker = new Worker("/workers/sync-worker.js");
    worker.onmessage = (event: MessageEvent) => {
      const msg = event.data as {
        type?: string;
        state?: OfflineSyncState;
        percent?: number;
        step?: number;
        totalSteps?: number;
        label?: string;
        error?: string;
        applied?: number;
        removed?: number;
        reciterId?: number;
        chapterId?: number;
      };
      if (!msg?.type) return;

      if (
        msg.type === "AUDIO_REMOVED" &&
        typeof msg.reciterId === "number" &&
        typeof msg.chapterId === "number"
      ) {
        void deleteOfflineSurahAudio(msg.reciterId, msg.chapterId);
        return;
      }

      if (msg.type === "STATE" && msg.state) {
        setSyncState(msg.state);
      } else if (msg.type === "PROGRESS") {
        setProgress({
          percent: msg.percent ?? 0,
          step: msg.step ?? 0,
          totalSteps: msg.totalSteps ?? 0,
          label: msg.label ?? "",
        });
      } else if (msg.type === "READY" && msg.state) {
        setSyncState(msg.state);
        setIsDownloading(false);
        setProgress(null);
      } else if (msg.type === "DELTA_DONE") {
        if (msg.state) setSyncState(msg.state);
        setIsUpdating(false);
        const applied = msg.applied ?? 0;
        const removed = msg.removed ?? 0;
        if (applied > 0 || removed > 0) {
          setLastUpdateSummary(`Updated (${applied} updated, ${removed} removed)`);
        } else {
          setLastUpdateSummary("Up to date");
        }
      } else if (msg.type === "DELETED") {
        setSyncState({ ...DEFAULT_OFFLINE_SYNC_STATE });
        setIsDeleting(false);
        setIsDownloading(false);
        setIsUpdating(false);
        setProgress(null);
        setLastUpdateSummary(null);
      } else if (msg.type === "ERROR") {
        if (msg.state) {
          setSyncState(msg.state);
        } else if (msg.error) {
          setSyncState((prev) => ({
            ...prev,
            status: prev.status === "ready" ? "ready" : "error",
            lastError: msg.error ?? "Offline sync failed.",
          }));
        }
        setIsDownloading(false);
        setIsUpdating(false);
        setProgress(null);
      }
    };
    worker.onerror = () => {
      setIsDownloading(false);
      setIsUpdating(false);
      setProgress(null);
    };
    workerRef.current = worker;
    return worker;
  }, []);

  // Hydrate persisted IndexedDB state on mount
  useEffect(() => {
    let cancelled = false;
    readOfflineSyncState().then((loaded) => {
      if (cancelled) return;
      // If a previous session was closed mid-download, keep completedResources so user can resume
      setSyncState(loaded);
      hydratedRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Clean up worker on unmount
  useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, []);

  const checkForUpdates = useCallback(
    (force = false) => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      if (isDownloading || isUpdating || isDeleting) return;
      if (syncState.status !== "ready") return;
      const last = syncState.lastSyncedAt ?? 0;
      if (!force && Date.now() - last < SYNC_CHECK_INTERVAL_MS) return;

      const worker = ensureWorker();
      if (!worker) return;
      setIsUpdating(true);
      setLastUpdateSummary(null);
      worker.postMessage({
        type: "CHECK_DELTA",
        apiBase: resolveWorkerApiBase(),
      });
    },
    [ensureWorker, isDeleting, isDownloading, isUpdating, syncState.lastSyncedAt, syncState.status]
  );

  // Automatic daily delta sync when online + immediate sync whenever connectivity returns
  useEffect(() => {
    if (!hydratedRef.current || !isOfflineSyncComplete(syncState)) return;
    if (!autoCheckedRef.current) {
      autoCheckedRef.current = true;
      checkForUpdates(false);
    }
    const onOnline = () => {
      // Per QF Developer Terms §3.1: sync immediately when connectivity returns
      checkForUpdates(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        checkForUpdates(false);
      }
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [checkForUpdates, syncState]);

  const startDownload = useCallback(
    (pack: OfflineLanguagePack, options?: { resume?: boolean }) => {
      if (isDownloading || isDeleting) return;
      const worker = ensureWorker();
      if (!worker) return;

      setIsDownloading(true);
      setLastUpdateSummary(null);
      setProgress({ percent: 1, step: 0, totalSteps: 0, label: "Starting..." });

      worker.postMessage({
        type: "START_DOWNLOAD",
        apiBase: resolveWorkerApiBase(),
        languagePack: pack,
        enTranslationId: settings.enTranslationId || 85,
        urTranslationId: settings.urTranslationId || 234,
        enTafsirId: settings.enTafsirId || 169,
        urTafsirId: settings.urTafsirId || 159,
        reciterId: settings.reciterId || 6,
        resume: Boolean(options?.resume),
      });
    },
    [
      ensureWorker,
      isDeleting,
      isDownloading,
      settings.enTafsirId,
      settings.enTranslationId,
      settings.reciterId,
      settings.urTafsirId,
      settings.urTranslationId,
    ]
  );

  const cancelDownload = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    setIsDownloading(false);
    setProgress(null);
    // Re-read IndexedDB state so completedResources are reflected accurately for resume
    void readOfflineSyncState().then((loaded) => setSyncState(loaded));
  }, []);

  const deleteOfflineData = useCallback(async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    try {
      await deleteOfflineSyncDatabase();
      setSyncState({ ...DEFAULT_OFFLINE_SYNC_STATE });
      setIsDownloading(false);
      setIsUpdating(false);
      setProgress(null);
      setLastUpdateSummary(null);
    } finally {
      setIsDeleting(false);
    }
  }, [isDeleting]);

  const isReadyOffline = useMemo(() => isOfflineSyncComplete(syncState), [syncState]);
  const isSyncOverdue = useMemo(
    () => isReadyOffline && isOfflineSyncOverdue(syncState),
    [isReadyOffline, syncState]
  );

  const value = useMemo<OfflineSyncContextValue>(
    () => ({
      syncState,
      isReadyOffline,
      isSyncOverdue,
      isDownloading,
      isUpdating,
      isDeleting,
      progress,
      lastUpdateSummary,
      startDownload,
      cancelDownload,
      checkForUpdates,
      deleteOfflineData,
    }),
    [
      cancelDownload,
      checkForUpdates,
      deleteOfflineData,
      isDeleting,
      isDownloading,
      isReadyOffline,
      isSyncOverdue,
      isUpdating,
      lastUpdateSummary,
      progress,
      startDownload,
      syncState,
    ]
  );

  return (
    <OfflineSyncContext.Provider value={value}>{children}</OfflineSyncContext.Provider>
  );
}

export function useOfflineSync() {
  const ctx = useContext(OfflineSyncContext);
  if (!ctx) {
    throw new Error("useOfflineSync must be used within OfflineSyncProvider");
  }
  return ctx;
}
