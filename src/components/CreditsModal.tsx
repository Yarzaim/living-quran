"use client";

import { SheetShell } from "./SheetShell";
import type { ApiCredits, DataProvider, LanguageCode, SeerahMetadata } from "@/types/surah";

interface CreditsModalProps {
  isOpen: boolean;
  seerah: SeerahMetadata;
  lang: LanguageCode;
  provider: DataProvider;
  hasLiveData: boolean;
  isFallbackPreview: boolean;
  credits: ApiCredits | null;
  environment?: "production" | "prelive";
  onClose: () => void;
}

export function CreditsModal({
  isOpen,
  seerah,
  lang,
  provider,
  hasLiveData,
  isFallbackPreview,
  credits,
  environment,
  onClose,
}: CreditsModalProps) {
  const providerHeading = isFallbackPreview
    ? "Preview via AlQuran Cloud — pre-2021 Tanzil text, no chapter_info/tafsir."
    : provider === "quran-foundation" && hasLiveData
    ? credits?.provider ?? seerah.ui.providerAttribution
    : provider === "quran-foundation"
    ? "Quran Foundation API connected, but chapter data did not load in this environment."
    : "Quran Foundation Content API v4 (not yet configured).";

  return (
    <SheetShell
      isOpen={isOpen}
      onClose={onClose}
      title="Credits & Attribution"
      subtitle={environment ? `Environment: ${environment} (7-day server cache)` : undefined}
      doneLabel={seerah.ui.closeLabel[lang]}
      zIndexClass="z-50"
    >
      <div dir="ltr" className="divide-y divide-white/10 text-[13px] leading-relaxed">
        <p
          className={`pb-4 font-medium ${
            isFallbackPreview ? "text-amber-200" : "text-[#F5EFE2]"
          }`}
        >
          {providerHeading}
        </p>

        <div className="py-4 space-y-2 text-[12.5px] text-white/65">
          <p>
            <span className="text-white/40">English Translation: </span>
            {credits?.translations.en ?? "Not loaded"}
          </p>
          <p>
            <span className="text-white/40">Urdu Translation: </span>
            {credits?.translations.ur ?? "Not loaded"}
          </p>
          <p>
            <span className="text-white/40">Roman Urdu: </span>
            {credits?.translations.roman ?? "Local verified field (seerah JSON)"}
          </p>
          <p>
            <span className="text-white/40">Recitation: </span>
            {credits?.reciter ?? "Not loaded"}
          </p>
          {credits?.tafsir.en && (
            <p>
              <span className="text-white/40">English Tafsir: </span>
              {credits.tafsir.en}
            </p>
          )}
          {credits?.tafsir.ur && (
            <p>
              <span className="text-white/40">Urdu Tafsir: </span>
              {credits.tafsir.ur}
            </p>
          )}
          {credits?.tafsir.chapterInfoSource && (
            <p>
              <span className="text-white/40">Chapter Info: </span>
              {credits.tafsir.chapterInfoSource}
            </p>
          )}
        </div>
      </div>
    </SheetShell>
  );
}
