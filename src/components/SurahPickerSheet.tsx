"use client";

import { useMemo, useState } from "react";
import { Check, Download, Search } from "lucide-react";
import { SheetShell } from "./SheetShell";
import { SegmentedControl } from "./ui/Primitives";
import { QURAN_JUZ_INDEX, QURAN_SURAH_INDEX, QURAN_SURAH_MAP } from "@/data/quran-index";
import { getUiStrings } from "@/lib/i18n";
import type { LanguageCode } from "@/types/surah";

type PickerTab = "surahs" | "juz";

interface SurahPickerSheetProps {
  isOpen: boolean;
  activeSurahId: number;
  savedAyahBySurah: Record<number, number>;
  offlineSurahIds?: number[];
  apiEnvironment?: "production" | "prelive";
  lang: LanguageCode;
  onSelectSurah: (id: number) => void;
  onJumpToAyah?: (surahId: number, ayahNumber: number) => void;
  onClose: () => void;
}

/**
 * Phase 4 Surah & Juz Picker Sheet:
 * - Search + Surahs | Juz switch
 * - Unavailable surahs dimmed with "Coming soon" (zero "Prod"/"Prelive" jargon)
 * - Shows "Last read: ayah N" (never "Saved at")
 * - Token-only, 44px touch targets, zero hardcoded hex
 */
export function SurahPickerSheet({
  isOpen,
  activeSurahId,
  savedAyahBySurah,
  offlineSurahIds = [],
  apiEnvironment,
  lang,
  onSelectSurah,
  onJumpToAyah,
  onClose,
}: SurahPickerSheetProps) {
  const [tab, setTab] = useState<PickerTab>("surahs");
  const [query, setQuery] = useState("");
  const t = getUiStrings(lang);
  const isUrdu = lang === "ur";
  const isPrelive = apiEnvironment === "prelive";
  const offlineSet = useMemo(() => new Set(offlineSurahIds), [offlineSurahIds]);

  const filteredSurahs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return QURAN_SURAH_INDEX;
    return QURAN_SURAH_INDEX.filter(
      (s) =>
        String(s.id).includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.arabicName.includes(query.trim()) ||
        s.urduName.includes(query.trim())
    );
  }, [query]);

  const filteredJuz = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return QURAN_JUZ_INDEX;
    return QURAN_JUZ_INDEX.filter(
      (j) =>
        String(j.id).includes(q) ||
        j.name.toLowerCase().includes(q) ||
        j.arabicName.includes(query.trim())
    );
  }, [query]);

  return (
    <SheetShell
      isOpen={isOpen}
      onClose={onClose}
      title={t.allSurahsAndJuz}
      dir={isUrdu ? "rtl" : "ltr"}
      doneLabel={t.close}
      fullHeight
    >
      <div className="space-y-4">
        {/* Search Input */}
        <div className="relative">
          <Search
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)] ${
              isUrdu ? "right-3.5" : "left-3.5"
            }`}
          />
          <input
            type="text"
            dir={isUrdu ? "rtl" : "ltr"}
            inputMode="search"
            enterKeyHint="search"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="none"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.surahSearchPlaceholder}
            className={`w-full min-h-[44px] rounded-xl border border-[var(--hairline)] bg-[var(--surface)] pl-10 pr-10 text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent-border)] focus:outline-none ${
              isUrdu ? "urdu-nastaliq text-[13.5px]" : "text-[14px]"
            }`}
          />
        </div>

        {/* Surahs | Juz Switch */}
        <SegmentedControl<PickerTab>
          ariaLabel={t.allSurahsAndJuz}
          value={tab}
          onChange={setTab}
          options={[
            { value: "surahs", label: t.surahs, isUrdu },
            { value: "juz", label: t.juzTabLabel, isUrdu },
          ]}
        />

        {tab === "surahs" ? (
          <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
            {filteredSurahs.map((s) => {
              const isSelected = s.id === activeSurahId;
              const isUnavailable = isPrelive && !s.preliveAvailable;
              const lastReadAyah = savedAyahBySurah[s.id];

              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={isUnavailable}
                  onClick={() => {
                    onSelectSurah(s.id);
                    onClose();
                  }}
                  dir="ltr"
                  className={`w-full min-h-[60px] flex items-center justify-between gap-3 py-3 text-left transition-opacity ${
                    isUnavailable ? "opacity-45 cursor-not-allowed" : "hover:opacity-85"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold tabular-nums ${
                        isSelected
                          ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "border-[var(--hairline)] bg-[var(--surface)] text-[var(--muted)]"
                      }`}
                    >
                      {s.id}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`truncate font-medium text-[var(--text)] ${
                            isUrdu ? "font-arabic text-[17px]" : "text-[14.5px]"
                          }`}
                        >
                          {isUrdu ? s.arabicName : s.name}
                        </span>
                        {isUrdu && (
                          <span className="text-[12px] text-[var(--muted)] truncate">
                            {s.name}
                          </span>
                        )}
                      </div>

                      <p
                        dir={isUrdu ? "rtl" : "ltr"}
                        className={`mt-0.5 text-[12px] text-[var(--muted)] flex flex-wrap items-center gap-1.5 ${
                          isUrdu ? "justify-end font-urdu leading-[1.8]" : ""
                        }`}
                      >
                        {isUnavailable ? (
                          <span>{t.comingSoon}</span>
                        ) : (
                          <>
                            <span className={isUrdu ? "font-urdu text-[12px] leading-[1.6]" : ""}>
                              {s.era === "madani" ? t.madani : t.makki}
                            </span>
                            <span className="opacity-50">·</span>
                            <span className="tabular-nums">
                              <bdi dir="ltr" className="font-sans">
                                {s.ayahCount}
                              </bdi>{" "}
                              {isUrdu ? t.ayahs : t.ayahs.toLowerCase()}
                            </span>
                            {lastReadAyah && (
                              <>
                                <span className="opacity-50">·</span>
                                <span className="text-[var(--accent)] font-medium">
                                  {t.lastReadAyahPrefix}{" "}
                                  <bdi dir="ltr" className="font-sans tabular-nums">
                                    {lastReadAyah}
                                  </bdi>
                                </span>
                              </>
                            )}
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {offlineSet.has(s.id) && !isUnavailable && (
                      <span
                        title={t.savedOfflineLabel}
                        aria-label={t.savedOfflineLabel}
                        className="text-[var(--accent)] opacity-80"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </span>
                    )}
                    {!isUrdu && (
                      <span
                        dir="rtl"
                        lang="ar"
                        className="font-arabic text-[17px] text-[var(--muted)]"
                      >
                        {s.arabicName}
                      </span>
                    )}
                    {isSelected && !isUnavailable && (
                      <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
            {filteredJuz.map((juz) => {
              const startMeta = QURAN_SURAH_MAP[juz.startSurah];
              const isUnavailable = isPrelive && juz.startSurah > 2;
              return (
                <button
                  key={juz.id}
                  type="button"
                  disabled={isUnavailable}
                  onClick={() => {
                    if (onJumpToAyah) {
                      onJumpToAyah(juz.startSurah, juz.startAyah);
                    } else {
                      onSelectSurah(juz.startSurah);
                    }
                    onClose();
                  }}
                  dir="ltr"
                  className={`w-full min-h-[60px] flex items-center justify-between gap-3 py-3 text-left transition-opacity ${
                    isUnavailable ? "opacity-45 cursor-not-allowed" : "hover:opacity-85"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--hairline)] bg-[var(--surface)] text-[12px] font-semibold tabular-nums text-[var(--muted)]">
                      {juz.id}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14.5px] font-medium text-[var(--text)] truncate">
                        {t.juzTabLabel} {juz.id} · {juz.name}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[var(--muted)] tabular-nums">
                        {isUnavailable
                          ? t.comingSoon
                          : `${t.startsAt} ${startMeta?.name ?? ""} ${juz.startSurah}:${juz.startAyah}`}
                      </p>
                    </div>
                  </div>
                  <span
                    dir="rtl"
                    lang="ar"
                    className="font-arabic text-[16px] text-[var(--muted)] shrink-0"
                  >
                    {juz.arabicName}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </SheetShell>
  );
}
