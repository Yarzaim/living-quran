"use client";

import { SheetShell } from "./SheetShell";
import { getUiStrings } from "@/lib/i18n";
import type {
  ApiChapterInfo,
  ApiCredits,
  ApiVerseItem,
  DataProvider,
  LanguageCode,
  SeerahMetadata,
} from "@/types/surah";

interface TafsirDrawerProps {
  isOpen: boolean;
  seerah: SeerahMetadata;
  lang: LanguageCode;
  activeAyah: number;
  provider: DataProvider;
  hasLiveData: boolean;
  isFallbackPreview: boolean;
  chapterInfo: ApiChapterInfo | null;
  activeVerse: ApiVerseItem | undefined;
  credits: ApiCredits | null;
  isApiConfigured: boolean;
  onClose: () => void;
}

export function TafsirDrawer({
  isOpen,
  seerah,
  lang,
  activeAyah,
  provider,
  hasLiveData,
  isFallbackPreview,
  chapterInfo,
  activeVerse,
  credits,
  isApiConfigured,
  onClose,
}: TafsirDrawerProps) {
  const isUrdu = lang === "ur";
  const t = getUiStrings(lang);
  const hasLiveChapterInfo =
    Boolean(chapterInfo?.shortText) || (chapterInfo?.paragraphs.length ?? 0) > 0;

  const activeVerseTafsir = isUrdu
    ? activeVerse?.tafsirs.ur ?? []
    : activeVerse?.tafsirs.en ?? [];
  const hasLiveVerseTafsir = activeVerseTafsir.length > 0;
  const activeTafsirName = isUrdu ? credits?.tafsir.ur : credits?.tafsir.en;

  const footerAttribution = isFallbackPreview
    ? "Preview via AlQuran Cloud — pre-2021 Tanzil text, no chapter_info/tafsir."
    : provider === "quran-foundation" && hasLiveData
    ? credits?.provider ?? seerah.ui.providerAttribution
    : "No live Quran chapter data loaded.";

  return (
    <SheetShell
      isOpen={isOpen}
      onClose={onClose}
      title={seerah.tafsirFallback.title[lang]}
      subtitle={activeTafsirName ? `${activeTafsirName} · Ayah ${seerah.id}:${activeAyah}` : `Ayah ${seerah.id}:${activeAyah}`}
      dir={isUrdu ? "rtl" : "ltr"}
      fullHeight
      doneLabel={seerah.ui.closeLabel[lang]}
      zIndexClass="z-50"
    >
      <div className="divide-y divide-white/10">
        {hasLiveChapterInfo || hasLiveVerseTafsir ? (
          <>
            {/* Live Verse-Level Tafsir (Ibn Kathir 169 in EN, Bayan ul Quran 159 in Urdu) */}
            {hasLiveVerseTafsir && (
              <section dir={isUrdu ? "rtl" : "ltr"} className="pb-6 space-y-3.5 overflow-visible">
                <h3
                  className={
                    isUrdu
                      ? "urdu-nastaliq text-[15.5px] font-semibold text-gold-300"
                      : "text-[12px] font-semibold uppercase tracking-[0.14em] text-gold-300"
                  }
                >
                  {isUrdu
                    ? `آیت ${seerah.id}:${activeAyah} کی تفسیر`
                    : `Ayah ${seerah.id}:${activeAyah} Tafsir`}
                </h3>
                {activeVerseTafsir.map((paragraph, idx) => (
                  <p
                    key={idx}
                    className={`break-words overflow-visible ${
                      isUrdu
                        ? "urdu-nastaliq text-[15.5px] text-white/86 py-1"
                        : "text-[14.5px] leading-[1.85] text-white/84"
                    }`}
                  >
                    {paragraph}
                  </p>
                ))}
              </section>
            )}

            {/* Live Chapter Overview from /chapters/[id]/info */}
            {hasLiveChapterInfo && (
              <section
                dir={
                  isUrdu && chapterInfo?.languageName?.toLowerCase() === "urdu"
                    ? "rtl"
                    : "ltr"
                }
                className={`space-y-3.5 ${hasLiveVerseTafsir ? "py-6" : "pb-6"}`}
              >
                <h3
                  dir={isUrdu ? "rtl" : "ltr"}
                  className={
                    isUrdu
                      ? "urdu-nastaliq text-[15.5px] font-semibold text-gold-300"
                      : "text-[12px] font-semibold uppercase tracking-[0.14em] text-gold-300"
                  }
                >
                  {t.chapterOverviewHeading}
                </h3>

                {chapterInfo?.shortText && (
                  <p className="text-[15px] leading-[1.82] text-[#F5EFE2] font-medium">
                    {chapterInfo.shortText}
                  </p>
                )}

                {chapterInfo?.paragraphs.map((paragraph, idx) => (
                  <p
                    key={idx}
                    className="text-[14px] leading-[1.88] text-white/80 break-words"
                  >
                    {paragraph}
                  </p>
                ))}
              </section>
            )}
          </>
        ) : (
          <div dir={isUrdu ? "rtl" : "ltr"} className="pb-6">
            <p
              className={`text-gold-200/80 overflow-visible ${
                isUrdu ? "urdu-nastaliq text-[14.5px]" : "text-[13.5px] leading-[1.75]"
              }`}
            >
              {isFallbackPreview
                ? "Preview via AlQuran Cloud — pre-2021 Tanzil text, no chapter_info/tafsir."
                : !isApiConfigured
                ? seerah.tafsirFallback.setupNote[lang]
                : "No chapter commentary or verse tafsir returned for this selection."}
            </p>
          </div>
        )}

        {/* Editorial Attribution & Credits Footer */}
        <div
          dir="ltr"
          className="pt-5 pb-2 space-y-1 text-[11.5px] text-white/48"
        >
          <p
            className={
              isFallbackPreview
                ? "text-amber-200/80 font-medium"
                : "text-white/70 font-medium"
            }
          >
            {footerAttribution}
          </p>
          {credits?.tafsir.en && <p>English Tafsir: {credits.tafsir.en}</p>}
          {credits?.tafsir.ur && <p>Urdu Tafsir: {credits.tafsir.ur}</p>}
          {credits?.tafsir.chapterInfoSource && (
            <p>Chapter Info: {credits.tafsir.chapterInfoSource}</p>
          )}
          {credits?.translations.en && <p>English: {credits.translations.en}</p>}
          {credits?.translations.ur && <p>Urdu: {credits.translations.ur}</p>}
          {credits?.reciter && <p>Recitation: {credits.reciter}</p>}
        </div>
      </div>
    </SheetShell>
  );
}
