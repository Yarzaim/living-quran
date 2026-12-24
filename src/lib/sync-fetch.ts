/**
 * Client fetch helper for Content Sync endpoints that automatically respects
 * HTTP 429 + Retry-After headers (with bounded backoff and AbortSignal support).
 */

const MAX_RETRIES = 3;
const MAX_WAIT_MS = 65_000;

function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function parseRetryAfterMs(headerVal: string | null, attempt: number): number {
  if (headerVal) {
    const seconds = Number.parseFloat(headerVal);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(MAX_WAIT_MS, Math.ceil(seconds * 1000));
    }
    const dateMs = Date.parse(headerVal);
    if (Number.isFinite(dateMs)) {
      return Math.min(MAX_WAIT_MS, Math.max(500, dateMs - Date.now()));
    }
  }
  return Math.min(MAX_WAIT_MS, 1000 * 2 ** attempt);
}

export async function fetchSyncWithRetry(
  url: string,
  init?: RequestInit
): Promise<Response> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const res = await fetch(url, { ...init, cache: "no-store" });
    if (res.status !== 429 || attempt === MAX_RETRIES) {
      return res;
    }
    const waitMs = parseRetryAfterMs(res.headers.get("Retry-After"), attempt);
    await sleepWithSignal(waitMs, init?.signal ?? undefined);
  }
  return fetch(url, { ...init, cache: "no-store" });
}
