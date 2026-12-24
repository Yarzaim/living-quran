"use client";

import Link from "next/link";
import { SheetShell } from "./SheetShell";
import type { PublicTranslationAudioSource } from "@/lib/translation-audio";
import type { ApiCredits, DataProvider, LanguageCode, SeerahMetadata } from "@/types/surah";

interface CreditsModalProps {
  isOpen: boolean;
  seerah: SeerahMetadata;
  lang: LanguageCode;
  provider: DataProvider;
  hasLiveData: boolean;
  isFallbackPreview: boolean;
  credits: ApiCredits | null;
  translationAudioSources: PublicTranslationAudioSource[];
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
  translationAudioSources,
  onClose,
}: CreditsModalProps) {
  const providerHeading = isFallbackPreview
    ? "Preview via AlQuran Cloud — pre-2021 Tanzil text, no chapter_info/tafsir."
    : provider === "quran-foundation" && hasLiveData
    ? credits?.provider ?? seerah.ui.providerAttribution
    : provider === "quran-foundation"
    ? "Quran Foundation API connected, but chapter data did not load."
    : "Quran Foundation Content API (not yet configured).";

  return (
    <SheetShell
      isOpen={isOpen}
      onClose={onClose}
      title="Credits & Attribution"
      doneLabel={seerah.ui.closeLabel[lang]}
      zIndexClass="z-50"
    >
      <div dir="ltr" className="divide-y divide-[var(--hairline)] text-[13px] leading-relaxed">
        <div className="pb-4 space-y-1">
          <p className="font-medium text-[var(--text)]">{providerHeading}</p>
          {!isFallbackPreview && hasLiveData && (
            <p className="text-[12px] text-[var(--muted)]">
              Quran text, translations, tafsir, word-by-word data, and Arabic recitation audio are
              provided by Quran Foundation and cached strictly under 7 days.
            </p>
          )}
        </div>

        <div className="py-4 space-y-2 text-[12.5px] text-[var(--muted)]">
          <p>
            <span className="text-[var(--text)] font-medium">Reciter: </span>
            {credits?.reciter ?? "Not loaded"}
          </p>
          <p>
            <span className="text-[var(--text)] font-medium">English Translation: </span>
            {credits?.translations.en ?? "Not loaded"}
          </p>
          <p>
            <span className="text-[var(--text)] font-medium">Urdu Translation: </span>
            {credits?.translations.ur ?? "Not loaded"}
          </p>
          <p>
            <span className="text-[var(--text)] font-medium">Roman Urdu: </span>
            {credits?.translations.roman ?? "Local verified field (when available)"}
          </p>
          {credits?.tafsir.en && (
            <p>
              <span className="text-[var(--text)] font-medium">English Tafsir: </span>
              {credits.tafsir.en}
            </p>
          )}
          {credits?.tafsir.ur && (
            <p>
              <span className="text-[var(--text)] font-medium">Urdu Tafsir: </span>
              {credits.tafsir.ur}
            </p>
          )}
          {credits?.tafsir.chapterInfoSource && (
            <p>
              <span className="text-[var(--text)] font-medium">Chapter Info: </span>
              {credits.tafsir.chapterInfoSource}
            </p>
          )}

          {translationAudioSources.length > 0 && (
            <div className="pt-2 space-y-1">
              <p className="text-[var(--text)] font-medium">Spoken Translation Audio:</p>
              <ul className="space-y-1 pl-3 list-disc">
                {translationAudioSources.map((src) => (
                  <li key={src.id}>
                    <span>{src.creditText}</span>{" "}
                    <a
                      href={src.link}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[var(--accent)] hover:underline"
                    >
                      ({src.sourceHost})
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="pt-4 flex items-center gap-4 text-[12.5px]">
          <Link href="/privacy" className="text-[var(--accent)] hover:underline">
            Privacy Policy
          </Link>
          <Link href="/terms" className="text-[var(--accent)] hover:underline">
            Terms of Use
          </Link>
        </div>
      </div>
    </SheetShell>
  );
}
