"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { SheetShell } from "./SheetShell";
import { SectionHeading, SegmentedControl } from "./ui/Primitives";
import { useJournal } from "@/context/JournalContext";
import { findPassageDigest } from "@/data/surahs";
import { getUiStrings } from "@/lib/i18n";
import type {
  ApiChapterInfo,
  ApiCredits,
  ApiVerseItem,
  DataProvider,
  LanguageCode,
  SeerahMetadata,
} from "@/types/surah";

type UnderstandTab = "meaning" | "tafsir" | "note";

interface UnderstandSheetProps {
  isOpen: boolean;
  seerah: SeerahMetadata;
  activeAyah: number;
  lang: LanguageCode;
  provider: DataProvider;
  hasLiveData: boolean;
  chapterInfo: ApiChapterInfo | null;
  activeVerse?: ApiVerseItem;
  credits: ApiCredits | null;
  onClose: () => void;
}

/**
 * Converts HTML tafsir/chapter_info into clean plain-text paragraphs.
 * Zero raw HTML rendering.
 */
function extractPlainParagraphs(raw: string): string[] {
  if (!raw) return [];
  return raw
    .replace(/<\/(p|div|h[1-6]|li|br)\s*>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/**
 * Phase 4 Merged Understand Sheet:
 * Tabs: Meaning | Tafsir | My note
 * - Meaning: passage digest + quiet "Not yet scholar-reviewed" ONLY when flagged
 * - Tafsir: plain-text paragraphs only (zero raw HTML)
 * - My note: auto-saving private journal note synced to JournalContext
 * Token-only, zero hardcoded hex, zero hardcoded English.
 */
export function UnderstandSheet({
  isOpen,
  seerah,
  activeAyah,
  lang,
  provider,
  hasLiveData,
  chapterInfo,
  activeVerse,
  credits,
  onClose,
}: UnderstandSheetProps) {
  const { getEntry, saveEntry, removeEntry } = useJournal();
  const [tab, setTab] = useState<UnderstandTab>("meaning");
  const [noteDraft, setNoteDraft] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);
  const saveTimerRef = useRef<number | null>(null);
  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);

  const isUrdu = lang === "ur";
  const t = getUiStrings(lang);
  const ayahKey = `${seerah.id}:${activeAyah}`;
  const passageDigest = findPassageDigest(seerah.id, activeAyah);

  const surahTitle = isUrdu ? seerah.arabicName : seerah.title[lang];
  const sheetTitle = `${surahTitle} · ${ayahKey}`;

  // Hydrate note draft when opening or switching ayah
  useEffect(() => {
    if (!isOpen) return;
    const existing = getEntry(ayahKey);
    setNoteDraft(existing?.text ?? "");
    setSavedNotice(false);
  }, [isOpen, ayahKey, getEntry]);

  // Auto-grow note textarea
  useEffect(() => {
    const el = noteInputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(260, Math.max(120, el.scrollHeight))}px`;
  }, [noteDraft, isOpen, tab]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleNoteChange = (nextText: string) => {
    setNoteDraft(nextText);
    setSavedNotice(false);
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      if (nextText.trim()) {
        saveEntry({
          ayahKey,
          surahId: seerah.id,
          ayahNumber: activeAyah,
          surahName: seerah.title.en,
          text: nextText,
        });
      } else {
        removeEntry(ayahKey);
      }
      setSavedNotice(true);
    }, 350);
  };

  const handleClearNote = () => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    setNoteDraft("");
    removeEntry(ayahKey);
    setSavedNotice(false);
  };

  // Tafsir plain paragraphs (already sanitized string[] from API — zero raw HTML)
  const tafsirParagraphs = isUrdu
    ? activeVerse?.tafsirs?.ur?.length
      ? activeVerse.tafsirs.ur
      : activeVerse?.tafsirs?.en ?? []
    : activeVerse?.tafsirs?.en ?? [];
  const chapterParagraphs =
    chapterInfo?.paragraphs && chapterInfo.paragraphs.length > 0
      ? chapterInfo.paragraphs
      : extractPlainParagraphs(chapterInfo?.shortText || "");
  const tafsirCreditName = isUrdu
    ? credits?.tafsir?.ur || credits?.tafsir?.en
    : credits?.tafsir?.en;

  const hasDigest = Boolean(passageDigest);
  const showScholarNote = Boolean(
    passageDigest?.needsScholarReview ?? seerah.storyCard.needsScholarReview
  );

  return (
    <SheetShell
      isOpen={isOpen}
      onClose={onClose}
      title={sheetTitle}
      dir={isUrdu ? "rtl" : "ltr"}
      doneLabel={t.close}
      fullHeight
    >
      <div className="space-y-5">
        {/* 3-Tab Switcher: Meaning | Tafsir | My note */}
        <SegmentedControl<UnderstandTab>
          ariaLabel={t.understandLabel}
          value={tab}
          onChange={setTab}
          options={[
            { value: "meaning", label: t.understandTabMeaning, isUrdu },
            { value: "tafsir", label: t.understandTabTafsir, isUrdu },
            { value: "note", label: t.understandTabNote, isUrdu },
          ]}
        />

        {/* TAB 1: MEANING (Digest Context) */}
        {tab === "meaning" && (
          <div dir={isUrdu ? "rtl" : "ltr"} className="space-y-5">
            {hasDigest && passageDigest ? (
              <>
                <div className="space-y-1.5">
                  <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>
                    {t.moodAndSetting}
                  </SectionHeading>
                  <p
                    className={
                      isUrdu
                        ? "urdu-nastaliq text-[15px] text-[var(--text)]"
                        : "text-[14px] leading-relaxed text-[var(--text)]"
                    }
                  >
                    {passageDigest.moodSetting[lang]}
                  </p>
                </div>

                <div className="space-y-1.5 pt-4 border-t border-[var(--hairline)]">
                  <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>
                    {t.coreMessage}
                  </SectionHeading>
                  <p
                    className={
                      isUrdu
                        ? "urdu-nastaliq text-[15px] text-[var(--text)]"
                        : "text-[14px] leading-relaxed text-[var(--text)]"
                    }
                  >
                    {passageDigest.coreMessage[lang]}
                  </p>
                </div>

                <div className="space-y-1.5 pt-4 border-t border-[var(--hairline)]">
                  <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>
                    {t.reflectToday}
                  </SectionHeading>
                  <p
                    className={
                      isUrdu
                        ? "urdu-nastaliq text-[15px] text-[var(--muted)]"
                        : "text-[14px] leading-relaxed text-[var(--muted)]"
                    }
                  >
                    {passageDigest.reflectToday[lang]}
                  </p>
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <p
                  className={
                    isUrdu
                      ? "urdu-nastaliq text-[15px] text-[var(--text)]"
                      : "text-[14px] leading-relaxed text-[var(--text)]"
                  }
                >
                  {seerah.storyCard.summary[lang]}
                </p>
              </div>
            )}

            {showScholarNote && (
              <p
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[12px] text-[var(--muted)] pt-2 border-t border-[var(--hairline)]"
                    : "text-[12px] text-[var(--muted)] pt-2 border-t border-[var(--hairline)]"
                }
              >
                {t.notYetScholarReviewed}
              </p>
            )}
          </div>
        )}

        {/* TAB 2: TAFSIR (Plain-Text Paragraphs Only — Zero Raw HTML) */}
        {tab === "tafsir" && (
          <div dir={isUrdu ? "rtl" : "ltr"} className="space-y-5">
            {tafsirParagraphs.length > 0 ? (
              <div className="space-y-4">
                {tafsirCreditName && (
                  <p className="text-[12px] text-[var(--muted)]">{tafsirCreditName}</p>
                )}
                {tafsirParagraphs.map((para, idx) => (
                  <p
                    key={idx}
                    className={
                      isUrdu
                        ? "urdu-nastaliq text-[15px] text-[var(--text)]"
                        : "text-[14px] leading-[1.75] text-[var(--text)]"
                    }
                  >
                    {para}
                  </p>
                ))}
              </div>
            ) : chapterParagraphs.length > 0 ? (
              <div className="space-y-4">
                <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>
                  {t.chapterOverviewHeading}
                </SectionHeading>
                {chapterParagraphs.map((para, idx) => (
                  <p
                    key={idx}
                    className="text-[14px] leading-[1.75] text-[var(--text)]"
                    dir="ltr"
                  >
                    {para}
                  </p>
                ))}
              </div>
            ) : (
              <p
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[14px] text-[var(--muted)]"
                    : "text-[14px] text-[var(--muted)]"
                }
              >
                {t.comingSoon}
              </p>
            )}

            {provider === "quran-foundation" && hasLiveData && (
              <p
                dir="ltr"
                className="pt-3 border-t border-[var(--hairline)] text-[12px] text-[var(--muted)]"
              >
                {seerah.ui.providerAttribution}
              </p>
            )}
          </div>
        )}

        {/* TAB 3: MY NOTE (Auto-Saving Private Journal) */}
        {tab === "note" && (
          <div dir={isUrdu ? "rtl" : "ltr"} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[12.5px] text-[var(--muted)]"
                    : "text-[12px] text-[var(--muted)]"
                }
              >
                {savedNotice ? t.savedPrivately : t.privateDeviceOnly}
              </p>

              {noteDraft.trim().length > 0 && (
                <button
                  type="button"
                  onClick={handleClearNote}
                  aria-label={t.clearLabel}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-[12.5px] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t.clearLabel}</span>
                </button>
              )}
            </div>

            <textarea
              ref={noteInputRef}
              value={noteDraft}
              onChange={(e) => handleNoteChange(e.target.value)}
              placeholder={t.journalPlaceholder}
              dir={isUrdu ? "rtl" : "ltr"}
              rows={5}
              className={`w-full rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent-border)] focus:outline-none resize-none ${
                isUrdu ? "urdu-nastaliq text-[15px]" : "text-[14px] leading-relaxed"
              }`}
            />
          </div>
        )}
      </div>
    </SheetShell>
  );
}
