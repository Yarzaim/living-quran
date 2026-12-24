/**
 * Strict allowlist for Quran Foundation Content Sync resources & schedule.
 * Sync routes reject any resource group, wildcard, or resource ID outside this list (HTTP 403).
 */

export const SYNC_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000; // Check daily when online
export const SYNC_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // QF 7-day compliance ceiling

export type AllowedSyncResourceGroup =
  | "quran_core"
  | "translations"
  | "tafsirs"
  | "word_by_word_translations"
  | "chapter_recitations";

/**
 * Verified Production QF resource IDs used by Living Quran:
 * - quran_core: 1 (Arabic Uthmani + IndoPak Nastaleeq)
 * - translations: verified English & Urdu editions (default 85 Abdel Haleem, 234 Jalandhari)
 * - tafsirs: 169 (Ibn Kathir Abridged EN), 159 (Bayan ul Quran UR)
 * - word_by_word_translations: 59 (English WBW), 104 (Urdu WBW)
 * - chapter_recitations: 1..21 (QF Arabic chapter reciters with full ayah timestamps & segments)
 */
export const ALLOWED_SYNC_RESOURCE_IDS: Record<AllowedSyncResourceGroup, ReadonlySet<number>> = {
  quran_core: new Set([1]),
  translations: new Set([85, 234, 84, 95, 19, 22, 20, 203, 54, 156, 151, 158, 97, 1120, 819]),
  tafsirs: new Set([169, 159]),
  word_by_word_translations: new Set([59, 104]),
  chapter_recitations: new Set([
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
  ]),
};

export interface ValidatedSyncResource {
  group: AllowedSyncResourceGroup;
  id: number;
}

export function isAllowedSyncResource(
  group: string,
  id: number
): group is AllowedSyncResourceGroup {
  if (!Number.isInteger(id) || id <= 0) return false;
  if (!(group in ALLOWED_SYNC_RESOURCE_IDS)) return false;
  return ALLOWED_SYNC_RESOURCE_IDS[group as AllowedSyncResourceGroup].has(id);
}

/**
 * Parses and strictly validates a semicolon-delimited `resources` query param
 * (e.g. "quran_core:1;translations:85;word_by_word_translations:59").
 * Rejects wildcards (`*`), duplicates, empty strings, >12 items, or any non-allowlisted ID.
 */
export function parseAndValidateResourcesParam(raw: string): ValidatedSyncResource[] | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(";").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0 || parts.length > 12) return null;

  const seen = new Set<string>();
  const out: ValidatedSyncResource[] = [];

  for (const part of parts) {
    const colonIdx = part.indexOf(":");
    if (colonIdx <= 0) return null;
    const group = part.slice(0, colonIdx).trim();
    const idTokens = part
      .slice(colonIdx + 1)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (idTokens.length === 0) return null;

    for (const idStr of idTokens) {
      if (!/^\d+$/.test(idStr)) return null;
      const id = Number.parseInt(idStr, 10);
      if (!isAllowedSyncResource(group, id)) return null;

      const key = `${group}:${id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ group, id });
    }
  }

  return out.length > 0 ? out : null;
}
