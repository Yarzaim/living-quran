"use client";

import { useMemo, useState } from "react";
import { Check, Lock, Search } from "lucide-react";
import { SheetShell } from "./SheetShell";
import { QURAN_SURAH_INDEX } from "@/data/quran-index";
import { getUiStrings } from "@/lib/i18n";
import type { EraTheme, LanguageCode } from "@/types/surah";

interface SurahPickerSheetProps {
  isOpen: boolean;
  activeSurahId: number;
  savedAyahBySurah: Record<number, number>;
  apiEnvironment?: "production" | "prelive";
  lang: LanguageCode;
  onSelectSurah: (id: number) => void;
  onClose: () => void;
}

type EraFilter = "all" | EraTheme;

export function SurahPickerSheet({
  isOpen,
  activeSurahId,
  savedAyahBySurah,
  apiEnvironment,
  lang,
  onSelectSurah,
  onClose,
}: SurahPickerSheetProps) {
  const [query, setQuery] = useState("");
  const [eraFilter, setEraFilter] = useState<EraFilter>("all");
  const t = getUiStrings(lang);
  const isUrdu = lang === "ur";
  const isPrelive = apiEnvironment !== "production";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return QURAN_SURAH_INDEX.filter((s) => {
      if (eraFilter !== "all" && s.era !== eraFilter) return false;
      if (!q) return true;
      return (
        String(s.id).includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.arabicName.includes(query.trim()) ||
        s.urduName.includes(query.trim())
      );
    });
  }, [query, eraFilter]);

  return (
    <SheetShell
      isOpen={isOpen}
      onClose={onClose}
      title={t.surahsCountLabel}
      subtitle={
        isPrelive ? t.surahPickerSubtitlePrelive : t.surahPickerSubtitleProd
      }
      fullHeight
      doneLabel={t.done}
    >
      <div dir="ltr" className="space-y-4">
        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
          <input
            type="text"
            inputMode="search"
            enterKeyHint="search"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="none"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.surahSearchPlaceholder}
            className="w-full min-h-[46px] rounded-2xl border border-white/10 bg-white/[0.05] pl-10 pr-4 text-[13.5px] text-[#F5EFE2] placeholder:text-white/35 focus:border-gold-300/45 focus:outline-none"
          />
        </div>

        {/* Era Filter Pills */}
        <div className="flex items-center gap-2">
          {(
            [
              { id: "all", label: t.allFilter },
              { id: "makki", label: t.makki },
              { id: "madani", label: t.madani },
            ] as { id: EraFilter; label: string }[]
          ).map((f) => {
            const active = eraFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setEraFilter(f.id)}
                className={`min-h-[36px] rounded-full px-3.5 text-[12px] font-medium transition-colors ${
                  active
                    ? "bg-gold-400/22 text-gold-100 border border-gold-300/40"
                    : "bg-white/[0.05] text-white/60 border border-white/[0.07] hover:text-white"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* All 114 Surahs List */}
        <div className="divide-y divide-white/10">
          {filtered.map((s) => {
            const isSelected = s.id === activeSurahId;
            const isPreliveLocked = isPrelive && !s.preliveAvailable;
            const savedAyah = savedAyahBySurah[s.id] ?? 1;

            return (
              <div
                key={s.id}
                className={`w-full min-h-[60px] flex items-center justify-between gap-2.5 py-3 ${
                  isPreliveLocked ? "opacity-60" : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectSurah(s.id);
                    onClose();
                  }}
                  className="flex flex-1 min-w-0 items-center gap-3 text-left transition-colors hover:text-gold-100 active:opacity-80"
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold tabular-nums ${
                      isSelected
                        ? "bg-gold-400/22 text-gold-200 border border-gold-300/40"
                        : "bg-white/[0.05] text-white/60 border border-white/[0.08]"
                    }`}
                  >
                    {s.id}
                  </span>

                  <div className="min-w-0">
                    {isUrdu ? (
                      <>
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            dir="rtl"
                            lang="ar"
                            className="font-arabic text-[17px] leading-[1.45] font-medium text-[#F5EFE2] shrink-0"
                          >
                            {s.arabicName}
                          </span>
                          <span className="text-[12px] text-[var(--ink-muted)] truncate">
                            {s.name}
                          </span>
                        </div>
                        <p
                          dir="rtl"
                          className="mt-0.5 inline-flex max-w-full items-center gap-1.5 text-[11px] text-[var(--ink-muted)] overflow-visible"
                        >
                          <span className="font-urdu text-[11.5px] leading-[1.75]">
                            {s.era === "madani" ? t.madani : t.makki}
                          </span>
                          <span className="opacity-50">·</span>
                          <span className="font-urdu text-[11.5px] leading-[1.75]">
                            <bdi dir="ltr" className="font-sans text-[11px] tabular-nums">
                              {s.ayahCount}
                            </bdi>{" "}
                            {t.ayahs}
                          </span>
                          {!isPreliveLocked && savedAyah > 1 && (
                            <>
                              <span className="opacity-50">·</span>
                              <span className="font-urdu text-[11px] leading-[1.75]">
                                {t.savedAtAyahLabel}{" "}
                                <bdi dir="ltr" className="font-sans text-[10.5px] tabular-nums">
                                  {savedAyah}
                                </bdi>
                              </span>
                            </>
                          )}
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <span className="text-[14px] font-semibold text-[#F5EFE2] truncate">
                            {s.name}
                          </span>
                          <span
                            dir="rtl"
                            className="font-arabic text-[15px] text-gold-300/75 shrink-0"
                          >
                            {s.arabicName}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-white/50 truncate">
                          {s.era === "madani" ? t.madani : t.makki} · {s.ayahCount} {t.ayahs}
                          {!isPreliveLocked && savedAyah > 1
                            ? ` · ${t.savedAtAyahLabel} ${savedAyah}`
                            : ""}
                        </p>
                      </>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  {isPreliveLocked ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] font-medium text-white/55 whitespace-nowrap">
                      <Lock className="w-3 h-3" />
                      {t.productionShort}
                    </span>
                  ) : (
                    isSelected && <Check className="w-4 h-4 text-gold-300 shrink-0" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </SheetShell>
  );
}
