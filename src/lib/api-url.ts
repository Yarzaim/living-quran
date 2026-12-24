/**
 * Client-safe API base URL helper.
 * - On hosted web: returns relative path ("/api/...")
 * - On Capacitor Android static export: prefixes NEXT_PUBLIC_API_BASE_URL (hosted server)
 * Secrets NEVER ship in the client bundle or APK.
 */

const RAW_API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim().replace(/\/+$/, "");

export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (!RAW_API_BASE) return normalized;
  return `${RAW_API_BASE}${normalized}`;
}

export function isCapacitorBuild(): boolean {
  return process.env.NEXT_PUBLIC_CAPACITOR_BUILD === "1";
}

export function isNativeCapacitor(): boolean {
  if (typeof window === "undefined") return isCapacitorBuild();
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
    .Capacitor;
  if (typeof cap?.isNativePlatform === "function") {
    return cap.isNativePlatform();
  }
  return isCapacitorBuild();
}
