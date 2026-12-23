"use client";

import { useEffect, useState } from "react";
import { ArrowRight, ChevronRight, Compass, Lock, Share2 } from "lucide-react";
import { SheetShell } from "./SheetShell";
import { useJournal } from "@/context/JournalContext";
import { findPassageDigest } from "@/data/surahs";
import { getUiStrings } from "@/lib/i18n";
import type { ApiChapterInfo, LanguageCode, SeerahMetadata } from "@/types/surah";

interface StoryCardSheetProps {
  isOpen: boolean;
  seerah: SeerahMetadata;
  activeAyah: number;
  chapterInfo: ApiChapterInfo | null;
  lang: LanguageCode;
  onClose: () => void;
  onOpenTafsir: () => void;
  onOpenTimeline: () => void;
  onOpenShare: () => void;
}

export function StoryCardSheet({
  isOpen,
  seerah,
  activeAyah,
  chapterInfo,
  lang,
  onClose,
  onOpenTafsir,
  onOpenTimeline,
  onOpenShare,
}: StoryCardSheetProps) {
  const { getEntry, saveEntry } = useJournal();
  const t = getUiStrings(lang);
  const isUrdu = lang === "ur";
  const ayahKey = `${seerah.id}:${activeAyah}`;

  const [journalDraft, setJournalDraft] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const existing = getEntry(ayahKey);
    setJournalDraft(existing?.text ?? "");
    setSavedNotice(false);
  }, [isOpen, ayahKey, getEntry]);

  useEffect(() => {
    if (!isOpen) return;
    const existingText = getEntry(ayahKey)?.text ?? "";
    if (journalDraft.trim() === existingText) return;

    const timer = window.setTimeout(() => {
      saveEntry({
        ayahKey,
        surahId: seerah.id,
        ayahNumber: activeAyah,
        surahName: seerah.title.en,
        text: journalDraft,
      });
      if (journalDraft.trim()) {
        setSavedNotice(true);
      }
    }, 550);

    return () => window.clearTimeout(timer);
  }, [activeAyah, ayahKey, getEntry, isOpen, journalDraft, saveEntry, seerah.id, seerah.title.en]);

  // Resolve passage-level digest if active ayah falls in a curated range; otherwise Surah-level fallback
  const passageDigest = findPassageDigest(seerah.id, activeAyah);
  const passageRangeLabel = passageDigest
    ? passageDigest.startAyah === passageDigest.endAyah
      ? `${seerah.id}:${passageDigest.startAyah}`
      : `${seerah.id}:${passageDigest.startAyah}–${passageDigest.endAyah}`
    : null;

  const usingLiveShortText =
    !passageDigest && lang === "en" && Boolean(chapterInfo?.shortText);

  const settingCopy = passageDigest
    ? passageDigest.moodSetting[lang]
    : usingLiveShortText
    ? chapterInfo!.shortText
    : seerah.revelationEra.historicalNote[lang];

  const coreMessageCopy = passageDigest
    ? passageDigest.coreMessage[lang]
    : seerah.storyCard.summary[lang];

  const reflectTodayCopy = passageDigest
    ? passageDigest.reflectToday[lang]
    : seerah.tafsirFallback.setupNote[lang];

  const showDraftBadge = passageDigest
    ? passageDigest.needsScholarReview
    : !usingLiveShortText && Boolean(seerah.storyCard.needsScholarReview);

  const sheetTitle = passageDigest
    ? passageDigest.title[lang]
    : seerah.storyCard.contextTitle[lang];

  return (
    <SheetShell
      isOpen={isOpen}
      onClose={onClose}
      title={sheetTitle}
      subtitle={`${seerah.title[lang]} · ${passageRangeLabel ?? ayahKey}`}
      dir={isUrdu ? "rtl" : "ltr"}
      doneLabel={t.close}
    >
      <div dir={isUrdu ? "rtl" : "ltr"} className="space-y-4 overflow-visible">
        {/* Quiet Era, Passage Range & Draft Badge Row (no dangling trailing dot) */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-white/55 overflow-visible">
          {[
            passageRangeLabel
              ? {
                  key: "range",
                  node: (
                    <span className="tabular-nums text-[11px] font-semibold text-gold-200">
                      {passageRangeLabel}
                    </span>
                  ),
                }
              : null,
            seerah.storyCard.moodPill[lang]
              ? {
                  key: "mood",
                  node: (
                    <span
                      className={`text-gold-200/90 overflow-visible ${
                        isUrdu
                          ? "urdu-nastaliq text-[13px]"
                          : "text-[11.5px] font-medium uppercase tracking-[0.12em]"
                      }`}
                    >
                      {seerah.storyCard.moodPill[lang]}
                    </span>
                  ),
                }
              : null,
            seerah.storyCard.eraPill[lang]
              ? {
                  key: "era",
                  node: (
                    <span
                      className={`text-white/60 overflow-visible ${
                        isUrdu
                          ? "urdu-nastaliq text-[13px]"
                          : "text-[11.5px] font-medium uppercase tracking-[0.12em]"
                      }`}
                    >
                      {seerah.storyCard.eraPill[lang]}
                    </span>
                  ),
                }
              : null,
            showDraftBadge
              ? {
                  key: "draft",
                  node: (
                    <span
                      className={
                        isUrdu
                          ? "urdu-nastaliq text-[11.5px] text-white/50"
                          : "text-[10.5px] text-white/50"
                      }
                    >
                      {t.draftScholarPending}
                    </span>
                  ),
                }
              : null,
          ]
            .filter((item): item is NonNullable<typeof item> => item !== null)
            .map((item, idx) => (
              <span key={item.key} className="inline-flex items-center gap-2 overflow-visible">
                {idx > 0 && <span className="text-white/30">·</span>}
                {item.node}
              </span>
            ))}
        </div>

        {/* 3-Part Anti-Fatigue Digest (Hairline Dividers Only, No Nested Boxes) */}
        <div className="divide-y divide-white/10">
          <div className="pb-3.5 space-y-1">
            <p
              className={
                isUrdu
                  ? "urdu-nastaliq text-[13px] font-semibold text-gold-300/90"
                  : "text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/85"
              }
            >
              {t.moodAndSetting}
            </p>
            <p
              className={`text-white/82 break-words overflow-visible ${
                isUrdu ? "urdu-nastaliq text-[14.5px]" : "text-[13.5px] leading-[1.68]"
              }`}
            >
              {settingCopy}
            </p>
          </div>

          <div className="py-3.5 space-y-1">
            <p
              className={
                isUrdu
                  ? "urdu-nastaliq text-[13px] font-semibold text-gold-300/90"
                  : "text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/85"
              }
            >
              {t.coreMessage}
            </p>
            <p
              className={`text-[#F7EFE0] break-words overflow-visible ${
                isUrdu ? "urdu-nastaliq text-[15px]" : "text-[14px] font-medium leading-[1.65]"
              }`}
            >
              {coreMessageCopy}
            </p>
          </div>

          <div className="pt-3.5 space-y-1">
            <p
              className={
                isUrdu
                  ? "urdu-nastaliq text-[13px] font-semibold text-gold-300/90"
                  : "text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/85"
              }
            >
              {t.reflectToday}
            </p>
            <p
              className={`text-white/75 break-words overflow-visible ${
                isUrdu ? "urdu-nastaliq text-[14.5px]" : "text-[13px] leading-[1.68]"
              }`}
            >
              {reflectTodayCopy}
            </p>
          </div>
        </div>

        {/* ONE Solid Warm-Gold Primary CTA */}
        <button
          type="button"
          onClick={onOpenTafsir}
          className={`gold-cta w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl px-4 font-semibold transition-transform active:scale-[0.985] overflow-visible ${
            isUrdu ? "urdu-nastaliq text-[15px] py-1.5" : "text-[14px]"
          }`}
        >
          <span>{seerah.storyCard.primaryCta[lang]}</span>
          <ArrowRight className={`w-4 h-4 shrink-0 ${isUrdu ? "rotate-180" : ""}`} />
        </button>

        {/* Secondary Links: 23-Year Timeline & Share Ayah Card */}
        <div className="divide-y divide-white/10" dir={isUrdu ? "rtl" : "ltr"}>
          <button
            type="button"
            onClick={onOpenTimeline}
            className="w-full min-h-[42px] flex items-center justify-between text-[13px] font-medium text-white/75 hover:text-gold-200 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Compass className="w-3.5 h-3.5 text-gold-300/80 shrink-0" />
              <span className={isUrdu ? "urdu-nastaliq text-[14px]" : ""}>
                {seerah.storyCard.secondaryCta[lang]}
              </span>
            </span>
            <ChevronRight className={`w-4 h-4 text-white/40 shrink-0 ${isUrdu ? "rotate-180" : ""}`} />
          </button>

          <button
            type="button"
            onClick={onOpenShare}
            className="w-full min-h-[42px] flex items-center justify-between text-[13px] font-medium text-white/75 hover:text-gold-200 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Share2 className="w-3.5 h-3.5 text-gold-300/80 shrink-0" />
              <span className={isUrdu ? "urdu-nastaliq text-[14px]" : ""}>{t.shareAyahCard}</span>
            </span>
            <ChevronRight className={`w-4 h-4 text-white/40 shrink-0 ${isUrdu ? "rotate-180" : ""}`} />
          </button>
        </div>

        {/* Quiet Private Ayah Journal Input */}
        <div className="pt-3 border-t border-white/10 space-y-2" dir={isUrdu ? "rtl" : "ltr"}>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/80">
              <Lock className="w-3 h-3 shrink-0" />
              <span className={isUrdu ? "urdu-nastaliq text-[12.5px] normal-case tracking-normal" : ""}>
                {t.privateJournalLabel} · {ayahKey}
              </span>
            </span>
            {savedNotice && (
              <span
                className={
                  isUrdu ? "urdu-nastaliq text-[12px] text-gold-300/85" : "text-[10.5px] text-gold-300/85"
                }
              >
                {t.savedPrivately}
              </span>
            )}
          </div>
          <textarea
            rows={2}
            dir={isUrdu ? "rtl" : "ltr"}
            value={journalDraft}
            onChange={(e) => {
              setJournalDraft(e.target.value);
              setSavedNotice(false);
              const el = e.currentTarget;
              el.style.height = "auto";
              el.style.height = `${Math.min(140, el.scrollHeight)}px`;
            }}
            placeholder={t.journalPlaceholder}
            maxLength={280}
            className={`w-full resize-none rounded-xl border border-[var(--hairline)] bg-white/[0.04] px-3.5 py-2.5 text-[#F5EFE2] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-gold-300/60 ${
              isUrdu ? "font-urdu text-right text-[14px] leading-[2.1]" : "text-[12.5px] leading-[1.55]"
            }`}
          />
        </div>
      </div>
    </SheetShell>
  );
}
