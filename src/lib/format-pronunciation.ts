/**
 * Safely normalizes raw API transliteration strings for calm readability
 * (e.g. "naAAbudu" -> "na‘budu", "nastaAAeen" -> "nasta‘een", "alAAalameen" -> "al‘alameen")
 * without ever altering Arabic script or translations.
 */
export function formatPronunciation(raw: string): string {
  if (!raw) return "";

  return raw
    .replace(/AA([aeiou])/gi, "‘$1")
    .replace(/AA/g, "‘")
    // Normalize mid-word uppercase emphatic markers (e.g. raHmani -> rahmani)
    .replace(/([a-z‘’'-])([A-Z]+)/g, (_match, prev: string, upper: string) => {
      return `${prev}${upper.toLowerCase()}`;
    })
    .replace(/\s+/g, " ")
    .trim();
}
