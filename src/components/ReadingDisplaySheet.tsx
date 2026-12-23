"use client";

import { Minus, Plus } from "lucide-react";
import { SheetShell } from "./SheetShell";
import { SegmentedControl } from "./ui/Primitives";
import {
  useSettings,
  type ArabicScriptMode,
  type PaletteTheme,
} from "@/context/SettingsContext";
import { getUiStrings } from "@/lib/i18n";
import type { LanguageCode } from "@/types/surah";

interface ReadingDisplaySheetProps {
  isOpen: boolean;
  onClose: () => void;
}

type DisplayThemeChoice = "dark" | "parchment" | "madani";

/**
 * "Aa" Reading Display Sheet (Phase 3):
 * - Translation on/off
 * - Language (English | Roman | اردو)
 * - Text size (Arabic & Translation)
 * - Script (Uthmani | IndoPak)
 * - Theme (Dark | Parchment | Madani)
 * Token-only, zero hardcoded hex, zero hardcoded English.
 */
export function ReadingDisplaySheet({ isOpen, onClose }: ReadingDisplaySheetProps) {
  const { settings, updateSetting } = useSettings();
  const lang = settings.lang;
  const isUrdu = lang === "ur";
  const t = getUiStrings(lang);

  const activeThemeChoice: DisplayThemeChoice =
    settings.theme === "parchment"
      ? "parchment"
      : settings.theme === "madani"
      ? "madani"
      : "dark";

  const handleSelectTheme = (choice: DisplayThemeChoice) => {
    const mapped: PaletteTheme =
      choice === "parchment" ? "parchment" : choice === "madani" ? "madani" : "obsidian";
    updateSetting("theme", mapped);
  };

  const activeScriptChoice: "uthmani" | "indopak" =
    settings.arabicScript === "indopak" || (settings.arabicScript === "auto" && isUrdu)
      ? "indopak"
      : "uthmani";

  const handleSelectScript = (choice: "uthmani" | "indopak") => {
    updateSetting("arabicScript", choice as ArabicScriptMode);
  };

  const stepArabicSize = (delta: number) => {
    const next = Math.min(46, Math.max(22, settings.arabicFontSize + delta));
    updateSetting("arabicFontSize", next);
  };

  const stepTranslationSize = (delta: number) => {
    const next = Math.min(24, Math.max(13, settings.translationFontSize + delta));
    updateSetting("translationFontSize", next);
  };

  return (
    <SheetShell
      isOpen={isOpen}
      onClose={onClose}
      title={t.readingDisplayTitle}
      dir={isUrdu ? "rtl" : "ltr"}
      doneLabel={t.close}
    >
      <div dir={isUrdu ? "rtl" : "ltr"} className="space-y-5">
        {/* 1. Translation On / Off */}
        <div className="space-y-2">
          <p
            className={
              isUrdu
                ? "urdu-nastaliq text-[13.5px] font-medium text-[var(--muted)]"
                : "text-[13px] font-medium text-[var(--muted)]"
            }
          >
            {t.showTranslation}
          </p>
          <SegmentedControl<"on" | "off">
            ariaLabel={t.showTranslation}
            value={settings.showTranslation ? "on" : "off"}
            onChange={(val) => updateSetting("showTranslation", val === "on")}
            options={[
              { value: "on", label: t.onLabel, isUrdu },
              { value: "off", label: t.offLabel, isUrdu },
            ]}
          />
        </div>

        {/* 2. Language (English | Roman | اردو) */}
        <div className="space-y-2">
          <p
            className={
              isUrdu
                ? "urdu-nastaliq text-[13.5px] font-medium text-[var(--muted)]"
                : "text-[13px] font-medium text-[var(--muted)]"
            }
          >
            {t.languageLabel}
          </p>
          <SegmentedControl<LanguageCode>
            ariaLabel={t.languageLabel}
            value={lang}
            onChange={(val) => updateSetting("lang", val)}
            options={[
              { value: "en", label: "English" },
              { value: "roman", label: t.languageRomanLabel },
              { value: "ur", label: "اردو", isUrdu: true },
            ]}
          />
        </div>

        {/* 3. Text Size (Arabic & Translation) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span
              className={
                isUrdu
                  ? "urdu-nastaliq text-[13.5px] font-medium text-[var(--muted)]"
                  : "text-[13px] font-medium text-[var(--muted)]"
              }
            >
              {t.arabicFontSize}
            </span>
            <div dir="ltr" className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepArabicSize(-2)}
                disabled={settings.arabicFontSize <= 22}
                aria-label={`${t.arabicFontSize} -`}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text)] disabled:opacity-40"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center text-[13px] font-medium tabular-nums text-[var(--text)]">
                {settings.arabicFontSize}
              </span>
              <button
                type="button"
                onClick={() => stepArabicSize(2)}
                disabled={settings.arabicFontSize >= 46}
                aria-label={`${t.arabicFontSize} +`}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text)] disabled:opacity-40"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {settings.showTranslation && (
            <div className="flex items-center justify-between gap-3">
              <span
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[13.5px] font-medium text-[var(--muted)]"
                    : "text-[13px] font-medium text-[var(--muted)]"
                }
              >
                {t.translationFontSize}
              </span>
              <div dir="ltr" className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stepTranslationSize(-1)}
                  disabled={settings.translationFontSize <= 13}
                  aria-label={`${t.translationFontSize} -`}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text)] disabled:opacity-40"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center text-[13px] font-medium tabular-nums text-[var(--text)]">
                  {settings.translationFontSize}
                </span>
                <button
                  type="button"
                  onClick={() => stepTranslationSize(1)}
                  disabled={settings.translationFontSize >= 24}
                  aria-label={`${t.translationFontSize} +`}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text)] disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 4. Arabic Script (Uthmani | IndoPak) */}
        <div className="space-y-2">
          <p
            className={
              isUrdu
                ? "urdu-nastaliq text-[13.5px] font-medium text-[var(--muted)]"
                : "text-[13px] font-medium text-[var(--muted)]"
            }
          >
            {t.arabicScript}
          </p>
          <SegmentedControl<"uthmani" | "indopak">
            ariaLabel={t.arabicScript}
            value={activeScriptChoice}
            onChange={handleSelectScript}
            options={[
              { value: "uthmani", label: t.scriptUthmani, isUrdu },
              { value: "indopak", label: t.scriptIndopak, isUrdu },
            ]}
          />
        </div>

        {/* 5. Theme (Dark | Parchment | Madani) */}
        <div className="space-y-2">
          <p
            className={
              isUrdu
                ? "urdu-nastaliq text-[13.5px] font-medium text-[var(--muted)]"
                : "text-[13px] font-medium text-[var(--muted)]"
            }
          >
            {t.themeLabel}
          </p>
          <SegmentedControl<DisplayThemeChoice>
            ariaLabel={t.themeLabel}
            value={activeThemeChoice}
            onChange={handleSelectTheme}
            options={[
              { value: "dark", label: t.themeDarkLabel, isUrdu },
              { value: "parchment", label: t.themeParchmentLabel, isUrdu },
              { value: "madani", label: t.themeMadaniLabel, isUrdu },
            ]}
          />
        </div>
      </div>
    </SheetShell>
  );
}
