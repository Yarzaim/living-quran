/**
 * Single Server Source Registry for Spoken Translation Audio (EveryAyah).
 *
 * Changing a source here (`enabled`, `status`, or `allowInShare`) and redeploying
 * is the ONLY step needed to:
 * - Add/remove it from all menus (AudioSheet, ShareCardSheet) and Credits
 * - Allow/block its URLs in `/api/audio-proxy` (403 when disabled or declined)
 * - Fall back users who had it selected to Arabic-only with a localized notice
 * - Allow/disallow it inside Share Video exports (`allowInShare`)
 */

export type TranslationAudioStatus = "pending" | "approved" | "declined";

export interface TranslationAudioSourceConfig {
  id: string;
  language: "en" | "ur";
  label: string;
  reader: string;
  translator: string;
  creditText: string;
  link: string;
  sourceHost: string;
  subfolder: string;
  bitrate: string;
  status: TranslationAudioStatus;
  permissionStatus: TranslationAudioStatus;
  enabled: boolean;
  allowInShare: boolean;
  allowDownload: boolean;
}

export const TRANSLATION_AUDIO_SOURCES: TranslationAudioSourceConfig[] = [
  {
    id: "en-ibrahim-walk",
    language: "en",
    label: "Saheeh International · Ibrahim Walk",
    reader: "Ibrahim Walk",
    translator: "Saheeh International",
    creditText: "Saheeh International · Ibrahim Walk · everyayah.com",
    link: "https://everyayah.com",
    sourceHost: "everyayah.com",
    subfolder: "English/Sahih_Intnl_Ibrahim_Walk_192kbps",
    bitrate: "192kbps",
    status: "approved",
    permissionStatus: "approved",
    enabled: true,
    allowInShare: true,
    allowDownload: true,
  },
  {
    id: "ur-shamshad-khan",
    language: "ur",
    label: "Shamshad Ali Khan (Urdu)",
    reader: "Shamshad Ali Khan",
    translator: "Urdu Translation",
    creditText: "Urdu Translation · Shamshad Ali Khan · everyayah.com",
    link: "https://everyayah.com",
    sourceHost: "everyayah.com",
    subfolder: "translations/urdu_shamshad_ali_khan_46kbps",
    bitrate: "46kbps",
    status: "approved",
    permissionStatus: "approved",
    enabled: true,
    allowInShare: true,
    allowDownload: true,
  },
  {
    id: "ur-farhat-hashmi",
    language: "ur",
    label: "Dr. Farhat Hashmi (Urdu Word-for-Word)",
    reader: "Dr. Farhat Hashmi",
    translator: "Dr. Farhat Hashmi (Word-for-Word)",
    creditText: "Dr. Farhat Hashmi (Word-for-Word) · everyayah.com",
    link: "https://everyayah.com",
    sourceHost: "everyayah.com",
    subfolder: "translations/urdu_farhat_hashmi",
    bitrate: "32kbps",
    status: "approved",
    permissionStatus: "approved",
    enabled: true,
    allowInShare: true,
    allowDownload: true,
  },
];

export interface PublicTranslationAudioSource {
  id: string;
  language: "en" | "ur";
  label: string;
  reader: string;
  translator: string;
  creditText: string;
  link: string;
  sourceHost: string;
  subfolder: string;
  bitrate: string;
  permissionStatus: TranslationAudioStatus;
  allowInShare: boolean;
  allowDownload: boolean;
}

export function isTranslationSourceActive(src: TranslationAudioSourceConfig): boolean {
  return src.enabled && src.status !== "declined" && src.permissionStatus !== "declined";
}

export function getActiveTranslationAudioSources(): PublicTranslationAudioSource[] {
  return TRANSLATION_AUDIO_SOURCES.filter(isTranslationSourceActive).map((s) => ({
    id: s.id,
    language: s.language,
    label: s.label,
    reader: s.reader,
    translator: s.translator,
    creditText: s.creditText,
    link: s.link,
    sourceHost: s.sourceHost,
    subfolder: s.subfolder,
    bitrate: s.bitrate,
    permissionStatus: s.permissionStatus,
    allowInShare: s.allowInShare,
    allowDownload: s.allowDownload,
  }));
}

/**
 * Matches a candidate URL against ONLY currently active (enabled & not declined)
 * translation audio sources, validating both hostname and exact subfolder prefix.
 */
export function matchActiveTranslationAudioUrl(
  parsedUrl: URL
): TranslationAudioSourceConfig | null {
  if (parsedUrl.protocol !== "https:") return null;
  for (const src of TRANSLATION_AUDIO_SOURCES) {
    if (!isTranslationSourceActive(src)) continue;
    if (
      parsedUrl.hostname === src.sourceHost &&
      parsedUrl.pathname.startsWith(`/data/${src.subfolder}/`)
    ) {
      return src;
    }
  }
  return null;
}

/**
 * Returns true if the URL targets any known translation audio host (whether active or disabled).
 */
export function isTranslationAudioHost(hostname: string): boolean {
  return TRANSLATION_AUDIO_SOURCES.some((src) => src.sourceHost === hostname);
}
