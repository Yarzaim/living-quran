"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { LanguageCode } from "@/types/surah";
import {
  DEFAULT_EN_VOICE_ID,
  DEFAULT_UR_VOICE_ID,
  type AudioPlaybackMode,
} from "@/lib/translation-audio";

export type ArabicScriptMode = "auto" | "uthmani" | "indopak";
export type LineSpacingPreset = "compact" | "comfortable" | "airy";
export type PaletteTheme = "auto" | "makki" | "madani" | "obsidian" | "parchment";
export type PlaybackSpeed = 0.75 | 1 | 1.25 | 1.5;
export type RepeatMode = "off" | "ayah" | "surah";

export interface AppSettings {
  version: number;
  // 1. Language & Editions
  lang: LanguageCode;
  showTranslation: boolean;
  showPronunciation: boolean;
  enTranslationId: number | null;
  urTranslationId: number | null;
  enTafsirId: number | null;
  urTafsirId: number | null;
  // 2. Script & Typography
  arabicScript: ArabicScriptMode;
  arabicFontSize: number;
  translationFontSize: number;
  lineSpacing: LineSpacingPreset;
  showBismillah: boolean;
  // 3. Theme & Atmosphere
  theme: PaletteTheme;
  ambientGlow: boolean;
  reducedMotion: boolean;
  // 4. Audio & Playback (Reader + Share Audio Clips)
  reciterId: number | null;
  audioMode: AudioPlaybackMode;
  enAudioVoiceId: string;
  urAudioVoiceId: string;
  playbackSpeed: PlaybackSpeed;
  autoScroll: boolean;
  autoAdvance: boolean;
  repeatMode: RepeatMode;
  // 5. Display & Seerah
  showMoodTags: boolean;
}

export const SETTINGS_SCHEMA_VERSION = 5;
const SETTINGS_STORAGE_KEY = "living_quran_settings_v1";
const LEGACY_LANG_KEY = "living_quran_lang";

export const DEFAULT_SETTINGS: AppSettings = {
  version: SETTINGS_SCHEMA_VERSION,
  lang: "en",
  showTranslation: true,
  showPronunciation: false,
  enTranslationId: null,
  urTranslationId: null,
  enTafsirId: null,
  urTafsirId: null,
  arabicScript: "auto",
  arabicFontSize: 26,
  translationFontSize: 14,
  lineSpacing: "comfortable",
  showBismillah: true,
  theme: "auto",
  ambientGlow: true,
  reducedMotion: false,
  reciterId: null,
  audioMode: "arabic",
  enAudioVoiceId: DEFAULT_EN_VOICE_ID,
  urAudioVoiceId: DEFAULT_UR_VOICE_ID,
  playbackSpeed: 1,
  autoScroll: true,
  autoAdvance: true,
  repeatMode: "off",
  showMoodTags: true,
};

interface SettingsContextValue {
  settings: AppSettings;
  hydrated: boolean;
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  resetSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function isValidLang(v: unknown): v is LanguageCode {
  return v === "en" || v === "roman" || v === "ur";
}

function clampNumber(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function mergeStoredSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== "object") return DEFAULT_SETTINGS;
  const obj = raw as Partial<AppSettings>;
  const storedVersion = typeof obj.version === "number" ? obj.version : 0;
  return {
    version: SETTINGS_SCHEMA_VERSION,
    lang: isValidLang(obj.lang) ? obj.lang : DEFAULT_SETTINGS.lang,
    showTranslation:
      typeof obj.showTranslation === "boolean"
        ? obj.showTranslation
        : DEFAULT_SETTINGS.showTranslation,
    showPronunciation:
      typeof obj.showPronunciation === "boolean"
        ? obj.showPronunciation
        : DEFAULT_SETTINGS.showPronunciation,
    enTranslationId:
      typeof obj.enTranslationId === "number" ? obj.enTranslationId : null,
    urTranslationId:
      typeof obj.urTranslationId === "number" ? obj.urTranslationId : null,
    enTafsirId: typeof obj.enTafsirId === "number" ? obj.enTafsirId : null,
    urTafsirId: typeof obj.urTafsirId === "number" ? obj.urTafsirId : null,
    arabicScript:
      obj.arabicScript === "auto" ||
      obj.arabicScript === "uthmani" ||
      obj.arabicScript === "indopak"
        ? obj.arabicScript
        : DEFAULT_SETTINGS.arabicScript,
    arabicFontSize: clampNumber(obj.arabicFontSize, 22, 46, DEFAULT_SETTINGS.arabicFontSize),
    translationFontSize: clampNumber(
      obj.translationFontSize,
      13,
      24,
      DEFAULT_SETTINGS.translationFontSize
    ),
    lineSpacing:
      obj.lineSpacing === "compact" ||
      obj.lineSpacing === "comfortable" ||
      obj.lineSpacing === "airy"
        ? obj.lineSpacing
        : DEFAULT_SETTINGS.lineSpacing,
    showBismillah:
      storedVersion < 5
        ? true
        : typeof obj.showBismillah === "boolean"
        ? obj.showBismillah
        : DEFAULT_SETTINGS.showBismillah,
    theme:
      obj.theme === "auto" ||
      obj.theme === "makki" ||
      obj.theme === "madani" ||
      obj.theme === "obsidian" ||
      obj.theme === "parchment"
        ? obj.theme
        : DEFAULT_SETTINGS.theme,
    ambientGlow:
      typeof obj.ambientGlow === "boolean" ? obj.ambientGlow : DEFAULT_SETTINGS.ambientGlow,
    reducedMotion:
      typeof obj.reducedMotion === "boolean" ? obj.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
    reciterId: typeof obj.reciterId === "number" ? obj.reciterId : null,
    audioMode:
      obj.audioMode === "arabic" ||
      obj.audioMode === "arabic-en" ||
      obj.audioMode === "arabic-ur" ||
      obj.audioMode === "en" ||
      obj.audioMode === "ur"
        ? obj.audioMode
        : DEFAULT_SETTINGS.audioMode,
    enAudioVoiceId:
      typeof obj.enAudioVoiceId === "string" && obj.enAudioVoiceId.trim()
        ? obj.enAudioVoiceId
        : DEFAULT_SETTINGS.enAudioVoiceId,
    urAudioVoiceId:
      typeof obj.urAudioVoiceId === "string" && obj.urAudioVoiceId.trim()
        ? obj.urAudioVoiceId
        : DEFAULT_SETTINGS.urAudioVoiceId,
    playbackSpeed:
      obj.playbackSpeed === 0.75 ||
      obj.playbackSpeed === 1 ||
      obj.playbackSpeed === 1.25 ||
      obj.playbackSpeed === 1.5
        ? obj.playbackSpeed
        : DEFAULT_SETTINGS.playbackSpeed,
    autoScroll:
      typeof obj.autoScroll === "boolean" ? obj.autoScroll : DEFAULT_SETTINGS.autoScroll,
    autoAdvance:
      typeof obj.autoAdvance === "boolean" ? obj.autoAdvance : DEFAULT_SETTINGS.autoAdvance,
    repeatMode:
      obj.repeatMode === "off" || obj.repeatMode === "ayah" || obj.repeatMode === "surah"
        ? obj.repeatMode
        : DEFAULT_SETTINGS.repeatMode,
    showMoodTags:
      typeof obj.showMoodTags === "boolean" ? obj.showMoodTags : DEFAULT_SETTINGS.showMoodTags,
  };
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as unknown;
        setSettings(mergeStoredSettings(parsed));
      } else {
        const legacyLang = window.localStorage.getItem(LEGACY_LANG_KEY);
        if (isValidLang(legacyLang)) {
          setSettings((prev) => ({ ...prev, lang: legacyLang }));
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }, [settings, hydrated]);

  const updateSetting = useCallback(
    <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      setSettings((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, hydrated, updateSetting, resetSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error("useSettings must be used within a SettingsProvider");
  }
  return ctx;
}
