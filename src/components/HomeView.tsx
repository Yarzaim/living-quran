"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Heart,
  Loader2,
  Play,
  Search,
  Settings,
  Share2,
} from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import { useBookmarks } from "@/context/BookmarksContext";
import { useJournal } from "@/context/JournalContext";
import { useProgress } from "@/context/ProgressContext";
import { QURAN_JUZ_INDEX, QURAN_SURAH_INDEX, QURAN_SURAH_MAP } from "@/data/quran-index";
import namazData from "@/data/namaz-refresher.json";
import momentsData from "@/data/life-moments.json";
import { SheetShell } from "./SheetShell";
import { getUiStrings } from "@/lib/i18n";
import type { ApiVerseItem, LanguageCode, LocalizedText, SurahApiResponse } from "@/types/surah";

type HomeTab = "continue" | "namaz" | "moments";
type IndexTab = "surahs" | "juz";

interface MomentItem {
  id: string;
  title: LocalizedText;
  subtitle: LocalizedText;
  surahId: number;
  ayahNumber: number;
  verseKey: string;
  preliveAvailable: boolean;
  comfortNote: LocalizedText;
}

interface NamazPhrase {
  id: string;
  title: LocalizedText;
  posture: LocalizedText;
  arabic: string;
  meaning: LocalizedText;
  heartPresence: LocalizedText;
}

interface HomeViewProps {
  apiEnvironment?: "production" | "prelive";
  onOpenSurahAyah: (surahId: number, ayahNumber: number) => void;
  onListenSurahAyah?: (surahId: number, ayahNumber: number) => void;
  onShareSurahAyah: (surahId: number, ayahNumber: number) => void;
  onOpenSearch: () => void;
  onOpenBookmarks: () => void;
  onOpenSettings: () => void;
}

const LANG_OPTIONS: { code: LanguageCode; pill: string; full: string }[] = [
  { code: "en", pill: "EN", full: "EN" },
  { code: "roman", pill: "RO", full: "Roman" },
  { code: "ur", pill: "اردو", full: "اردو" },
];

/**
 * High-value passage shortcuts (no duplicate Surah 1 / Surah 2 pills that sit directly below).
 */
const PASSAGE_SHORTCUTS: {
  name: LocalizedText;
  ref: string;
  surahId: number;
  ayah: number;
  preliveAvailable: boolean;
}[] = [
  {
    name: { en: "Ayat ul Kursi", roman: "Ayat ul Kursi", ur: "آیۃ الکرسی" },
    ref: "2:255",
    surahId: 2,
    ayah: 255,
    preliveAvailable: true,
  },
  {
    name: { en: "Al-Baqarah End", roman: "Al-Baqarah Aakhir", ur: "خواتیم البقرہ" },
    ref: "2:285",
    surahId: 2,
    ayah: 285,
    preliveAvailable: true,
  },
  {
    name: { en: "Patience", roman: "Sabr", ur: "صبر" },
    ref: "2:153",
    surahId: 2,
    ayah: 153,
    preliveAvailable: true,
  },
  {
    name: { en: "Nearness", roman: "Qurb-e-Ilahi", ur: "قربِ الٰہی" },
    ref: "2:186",
    surahId: 2,
    ayah: 186,
    preliveAvailable: true,
  },
];

function getLast7Days(dayLabels: [string, string, string, string, string, string, string]): {
  key: string;
  label: string;
  isToday: boolean;
}[] {
  const days: { key: string; label: string; isToday: boolean }[] = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
    days.push({
      key,
      label: dayLabels[d.getDay()],
      isToday: i === 0,
    });
  }
  return days;
}

function cleanArabic(raw: string): string {
  return raw.replace(/[\uE000-\uF8FF\u06DD]/g, "").replace(/\s+/g, " ").trim();
}

export function HomeView({
  apiEnvironment = "prelive",
  onOpenSurahAyah,
  onListenSurahAyah,
  onShareSurahAyah,
  onOpenSearch,
  onOpenBookmarks,
  onOpenSettings,
}: HomeViewProps) {
  const { settings, updateSetting } = useSettings();
  const { bookmarks, lastRead } = useBookmarks();
  const { entries: journalEntries } = useJournal();
  const { progress } = useProgress();

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [homeTab, setHomeTab] = useState<HomeTab>("continue");
  const [indexTab, setIndexTab] = useState<IndexTab>("surahs");
  const [showAllSurahs, setShowAllSurahs] = useState(false);
  const [isRhythmExpanded, setIsRhythmExpanded] = useState(false);
  const [isLangOpen, setIsLangOpen] = useState(false);
  const [expandedNamazId, setExpandedNamazId] = useState<string | null>("thana");

  // Moment preview modal state
  const [activeMoment, setActiveMoment] = useState<MomentItem | null>(null);
  const [momentVerse, setMomentVerse] = useState<ApiVerseItem | null>(null);
  const [momentLoading, setMomentLoading] = useState(false);

  const lang = settings.lang;
  const t = getUiStrings(lang);
  const isUrdu = lang === "ur";
  const isParchment = settings.theme === "parchment";
  const isPrelive = apiEnvironment !== "production";
  const currentLangPill = LANG_OPTIONS.find((l) => l.code === lang)?.pill ?? "EN";
  const last7Days = useMemo(() => getLast7Days(t.dayLabels), [t.dayLabels]);
  const activeDatesSet = useMemo(() => new Set(progress.activeDates), [progress.activeDates]);
  const openedSurahsSet = useMemo(
    () => new Set(progress.openedSurahIds),
    [progress.openedSurahIds]
  );

  // Hero card derived state
  const heroSurahId = lastRead?.surahId ?? 1;
  const heroAyahNumber = lastRead?.ayahNumber ?? 1;
  const heroSurahMeta = QURAN_SURAH_MAP[heroSurahId] ?? QURAN_SURAH_MAP[1];
  const heroTotalAyahs = heroSurahMeta?.ayahCount ?? 7;
  const heroProgressPct = Math.min(
    100,
    Math.max(1, Math.round((heroAyahNumber / heroTotalAyahs) * 100))
  );
  const heroCanListen = !(isPrelive && !heroSurahMeta?.preliveAvailable);
  const heroWatermark = (heroSurahMeta?.arabicName ?? "الفاتحة").replace(/^سورة\s+/, "");

  const phrases = namazData.phrases as NamazPhrase[];
  const moments = momentsData.moments as MomentItem[];
  const shortSurahs = useMemo(
    () =>
      (namazData.shortSurahIds as number[])
        .map((id) => QURAN_SURAH_MAP[id])
        .filter(Boolean),
    []
  );

  // Fetch live verse when opening a Moment preview
  useEffect(() => {
    if (!activeMoment || (isPrelive && !activeMoment.preliveAvailable)) {
      setMomentVerse(null);
      setMomentLoading(false);
      return;
    }
    let cancelled = false;
    setMomentLoading(true);
    setMomentVerse(null);

    const page = Math.ceil(activeMoment.ayahNumber / 50);
    const params = new URLSearchParams({
      page: String(page),
      per_page: "50",
    });
    if (settings.enTranslationId) params.set("en_tr_id", String(settings.enTranslationId));
    if (settings.urTranslationId) params.set("ur_tr_id", String(settings.urTranslationId));

    fetch(`/api/surah/${activeMoment.surahId}?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: SurahApiResponse | null) => {
        if (cancelled || !json?.verses) return;
        const found = json.verses.find((v) => v.number === activeMoment.ayahNumber) ?? null;
        setMomentVerse(found);
      })
      .catch(() => {
        // Handled cleanly in UI
      })
      .finally(() => {
        if (!cancelled) setMomentLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeMoment, isPrelive, settings.enTranslationId, settings.urTranslationId]);

  const handleSwitchHomeTab = (nextTab: HomeTab) => {
    setHomeTab(nextTab);
    if (scrollRef.current && scrollRef.current.scrollTop > 120) {
      scrollRef.current.scrollTo({
        top: 0,
        behavior: settings.reducedMotion ? "auto" : "smooth",
      });
    }
  };

  const displayedSurahs = showAllSurahs
    ? QURAN_SURAH_INDEX
    : QURAN_SURAH_INDEX.slice(0, 12);

  const daysCount = activeDatesSet.size;
  const ayahsCount = progress.visitedAyahKeys.length;
  const surahsCount = progress.openedSurahIds.length;

  return (
    <div className="relative flex flex-1 min-h-0 flex-col">
      {/* Top Minimal Header */}
      <header
        dir="ltr"
        className="shrink-0 flex h-[54px] items-center justify-between gap-2 px-4 select-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2 w-2 rounded-full bg-[var(--accent)] shrink-0" />
          <span
            className={
              isUrdu
                ? "urdu-nastaliq text-[16px] font-semibold text-[#F5EFE2] truncate"
                : "text-[15.5px] font-semibold tracking-tight text-[#F5EFE2] truncate"
            }
          >
            {t.appName}
          </span>
        </div>

        <div className="relative flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsLangOpen((prev) => !prev)}
            aria-label="Switch language"
            aria-expanded={isLangOpen}
            className={`min-h-[34px] min-w-[40px] inline-flex items-center justify-center rounded-full border transition-colors overflow-visible ${
              isLangOpen
                ? "border-[var(--tab-active-border)] bg-[var(--tab-active-bg)] text-gold-100"
                : "border-[var(--hairline)] bg-white/[0.04] text-white/80 hover:text-gold-200"
            } ${
              lang === "ur"
                ? "font-urdu text-[13.5px] leading-[1.5] px-2.5"
                : "text-[11px] font-semibold px-2.5"
            }`}
          >
            {currentLangPill}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsLangOpen(false);
              onOpenBookmarks();
            }}
            aria-label={t.bookmarksTab}
            className="relative flex min-w-[40px] min-h-[40px] items-center justify-center rounded-full text-white/65 hover:text-gold-200 hover:bg-white/[0.06] transition-colors"
          >
            <Bookmark className="w-[18px] h-[18px]" />
            {(bookmarks.length > 0 || journalEntries.length > 0) && (
              <span
                aria-hidden="true"
                className="absolute top-[8px] right-[8px] h-1.5 w-1.5 rounded-full bg-[#E3C27A]"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsLangOpen(false);
              onOpenSettings();
            }}
            aria-label={t.settingsTitle}
            className="flex min-w-[40px] min-h-[40px] items-center justify-center rounded-full text-white/65 hover:text-gold-200 hover:bg-white/[0.06] transition-colors"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>

          <AnimatePresence>
            {isLangOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setIsLangOpen(false)} />
                <motion.div
                  role="radiogroup"
                  aria-label="Interface language"
                  initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ duration: settings.reducedMotion ? 0 : 0.16 }}
                  className="absolute right-0 top-full mt-2 z-40 flex items-center gap-1 rounded-full border border-[var(--hairline)] bg-[var(--surface-sheet)] p-1 backdrop-blur-2xl shadow-[0_14px_38px_rgba(0,0,0,0.45)]"
                >
                  {LANG_OPTIONS.map((opt) => {
                    const active = opt.code === lang;
                    const isUr = opt.code === "ur";
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          updateSetting("lang", opt.code);
                          setIsLangOpen(false);
                        }}
                        className={`min-h-[36px] rounded-full transition-colors overflow-visible ${
                          active
                            ? "bg-[var(--tab-active-bg)] text-gold-100 border border-[var(--tab-active-border)]"
                            : "text-white/65 hover:text-white border border-transparent"
                        } ${
                          isUr
                            ? "font-urdu text-[15px] leading-[1.6] px-3.5 py-0.5"
                            : "text-[12px] font-medium px-3 py-1"
                        }`}
                      >
                        {opt.full}
                      </button>
                    );
                  })}
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      </header>

      {/* Scrollable Home Content */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 sm:px-5 pb-10 space-y-4"
      >
        {/* 1. ELEVATED CONTINUE READING HERO CARD (Leads Immediately) */}
        <section
          dir={isUrdu ? "rtl" : "ltr"}
          style={{
            background: isParchment
              ? "linear-gradient(135deg, rgba(255, 251, 244, 0.94) 0%, rgba(246, 237, 222, 0.92) 100%)"
              : settings.theme === "madani"
              ? "linear-gradient(135deg, rgba(72, 162, 126, 0.13) 0%, rgba(255, 255, 255, 0.025) 62%, rgba(11, 16, 18, 0.25) 100%)"
              : "linear-gradient(135deg, rgba(227, 194, 122, 0.11) 0%, rgba(255, 255, 255, 0.025) 62%, rgba(11, 14, 21, 0.25) 100%)",
          }}
          className="relative overflow-hidden rounded-2xl border border-[var(--tab-active-border)] px-4 py-4"
        >
          {/* Tasteful Oversized Arabic Watermark */}
          <span
            aria-hidden="true"
            dir="rtl"
            lang="ar"
            className={`pointer-events-none select-none absolute top-1/2 -translate-y-1/2 font-arabic text-[74px] leading-none ${
              isUrdu ? "left-3" : "right-3"
            } ${isParchment ? "text-[#7C5618]/[0.1]" : "text-[#E3C27A]/[0.09]"}`}
          >
            {heroWatermark}
          </span>

          <div className="relative z-10 space-y-3">
            {/* Micro-label & Surah Title */}
            <div className="space-y-0.5">
              <p
                className={
                  isUrdu
                    ? "font-urdu text-[11.5px] font-semibold text-gold-300 leading-[1.6]"
                    : "text-[10px] font-semibold uppercase tracking-[0.15em] text-gold-300/90"
                }
              >
                {lastRead ? t.continueReadingHeading : t.beginReading}
              </p>

              <div className="flex items-baseline gap-2 min-w-0">
                <h1
                  className={`font-semibold text-[#F5EFE2] truncate ${
                    isUrdu ? "urdu-nastaliq text-[18px]" : "text-[17.5px] tracking-tight"
                  }`}
                >
                  {isUrdu
                    ? heroSurahMeta?.urduName ?? "سورۃ الفاتحہ"
                    : heroSurahMeta?.name ?? "Al-Fatihah"}
                </h1>
                <bdi
                  dir="ltr"
                  className="font-sans text-[13px] font-semibold tabular-nums text-gold-300 shrink-0"
                >
                  {heroSurahId}:{heroAyahNumber}
                </bdi>
              </div>
            </div>

            {/* Thin Reading Progress Bar */}
            <div className="space-y-1.5">
              <div
                dir="ltr"
                className="h-[2.5px] w-full overflow-hidden rounded-full bg-[var(--track-bg)]"
              >
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                  style={{ width: `${heroProgressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10.5px] text-[var(--ink-muted)]">
                {isUrdu ? (
                  <span className="font-urdu text-[11px] leading-[1.6]">
                    {t.ayahWord}{" "}
                    <bdi dir="ltr" className="font-sans text-[10.5px] tabular-nums">
                      {heroAyahNumber}
                    </bdi>{" "}
                    {t.ofWord}{" "}
                    <bdi dir="ltr" className="font-sans text-[10.5px] tabular-nums">
                      {heroTotalAyahs}
                    </bdi>
                  </span>
                ) : (
                  <span className="tabular-nums">
                    {t.ayahWord} {heroAyahNumber} {t.ofWord} {heroTotalAyahs}
                  </span>
                )}
                <bdi dir="ltr" className="font-sans tabular-nums">
                  {heroProgressPct}%
                </bdi>
              </div>
            </div>

            {/* Refined Action Row: Compact Resume + Quiet Quick-Listen */}
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => onOpenSurahAyah(heroSurahId, heroAyahNumber)}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-full px-4 font-semibold transition-all active:scale-[0.98] ${
                  isParchment
                    ? "bg-[#7C5618] text-[#FFFBF4] hover:bg-[#6A4812]"
                    : "bg-[#E3C27A] text-[#17120A] hover:bg-[#EBD091]"
                } ${isUrdu ? "font-urdu text-[13px] leading-[1.6]" : "text-[12.5px]"}`}
              >
                <span>{lastRead ? t.resumePrefix : t.beginReading}</span>
                <ArrowRight className={`w-3.5 h-3.5 shrink-0 ${isUrdu ? "rotate-180" : ""}`} />
              </button>

              {heroCanListen && onListenSurahAyah && (
                <button
                  type="button"
                  onClick={() => onListenSurahAyah(heroSurahId, heroAyahNumber)}
                  aria-label={t.listen}
                  title={t.listen}
                  className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full border border-[var(--tab-active-border)] bg-[var(--tab-active-bg)] text-gold-200 hover:opacity-90 active:scale-[0.97] transition-all"
                >
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* 2. COLLAPSIBLE SINGLE-ROW WEEKLY RHYTHM STRIP (~48px) */}
        <section className="rounded-2xl border border-[var(--hairline)] bg-white/[0.025] overflow-hidden">
          <button
            type="button"
            dir={isUrdu ? "rtl" : "ltr"}
            onClick={() => setIsRhythmExpanded((v) => !v)}
            aria-expanded={isRhythmExpanded}
            className="w-full min-h-[48px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-left hover:bg-white/[0.02] transition-colors"
          >
            {/* 7 Quiet Rhythm Dots */}
            <div dir="ltr" className="flex items-center gap-1.5 shrink-0">
              {last7Days.map((d) => {
                const visited = activeDatesSet.has(d.key);
                return (
                  <span
                    key={d.key}
                    title={d.label}
                    className={`h-2 w-2 rounded-full transition-colors ${
                      visited
                        ? "bg-[var(--accent)]"
                        : d.isToday
                        ? "border border-[var(--accent)] bg-transparent"
                        : "bg-[var(--dot-inactive)]"
                    }`}
                  />
                );
              })}
            </div>

            {/* Concise Single-Line Summary + Subtle Chevron */}
            <div className="flex items-center gap-1.5 min-w-0">
              {isUrdu ? (
                <span className="truncate font-urdu text-[11.5px] leading-[1.6] text-[var(--ink-muted)]">
                  <bdi dir="ltr" className="font-sans text-[11px] tabular-nums">
                    {daysCount}
                  </bdi>{" "}
                  {t.dayShort} ·{" "}
                  <bdi dir="ltr" className="font-sans text-[11px] tabular-nums">
                    {ayahsCount}
                  </bdi>{" "}
                  {t.ayahs} ·{" "}
                  <bdi dir="ltr" className="font-sans text-[11px] tabular-nums">
                    {surahsCount}
                  </bdi>{" "}
                  {surahsCount === 1 ? t.surahSingular : t.surahs}
                </span>
              ) : (
                <span className="truncate text-[11px] font-medium text-[var(--ink-muted)] tabular-nums">
                  {daysCount}
                  {t.dayShort} · {ayahsCount} {t.ayahs.toLowerCase()} · {surahsCount}{" "}
                  {(surahsCount === 1 ? t.surahSingular : t.surahs).toLowerCase()}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 text-[var(--ink-muted)] transition-transform duration-200 ${
                  isRhythmExpanded ? "rotate-180" : ""
                }`}
              />
            </div>
          </button>

          <AnimatePresence initial={false}>
            {isRhythmExpanded && (
              <motion.div
                initial={settings.reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={settings.reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                transition={{ duration: settings.reducedMotion ? 0 : 0.2, ease: "easeOut" }}
                className="overflow-hidden"
              >
                <div className="border-t border-[var(--hairline)] px-4 py-3 space-y-3">
                  {/* 7 Day Labels */}
                  <div dir="ltr" className="flex items-center justify-between gap-1">
                    {last7Days.map((d) => {
                      const visited = activeDatesSet.has(d.key);
                      return (
                        <div key={d.key} className="flex flex-col items-center gap-1 min-w-0">
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${
                              visited
                                ? "bg-[var(--accent)]"
                                : d.isToday
                                ? "border border-[var(--accent)] bg-transparent"
                                : "bg-[var(--dot-inactive)]"
                            }`}
                          />
                          <span
                            className={`${
                              isUrdu ? "font-urdu text-[9.5px] leading-[1.5]" : "text-[10px]"
                            } ${d.isToday ? "text-gold-200 font-semibold" : "text-[var(--ink-muted)]"}`}
                          >
                            {d.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Full 4-Column Breakdown */}
                  <div
                    dir="ltr"
                    className="grid grid-cols-4 gap-2 border-t border-[var(--hairline)] pt-2.5 text-center"
                  >
                    <div>
                      <p className="text-[13.5px] font-semibold tabular-nums text-[#F5EFE2]">
                        {ayahsCount}
                      </p>
                      <p
                        className={
                          isUrdu
                            ? "font-urdu text-[11px] text-[var(--ink-muted)]"
                            : "text-[10px] text-[var(--ink-muted)]"
                        }
                      >
                        {t.ayahs}
                      </p>
                    </div>
                    <div>
                      <p className="text-[13.5px] font-semibold tabular-nums text-[#F5EFE2]">
                        {surahsCount}
                      </p>
                      <p
                        className={
                          isUrdu
                            ? "font-urdu text-[11px] text-[var(--ink-muted)]"
                            : "text-[10px] text-[var(--ink-muted)]"
                        }
                      >
                        {surahsCount === 1 ? t.surahSingular : t.surahs}
                      </p>
                    </div>
                    <div>
                      <p className="text-[13.5px] font-semibold tabular-nums text-[#F5EFE2]">
                        {bookmarks.length}
                      </p>
                      <p
                        className={
                          isUrdu
                            ? "font-urdu text-[11px] text-[var(--ink-muted)]"
                            : "text-[10px] text-[var(--ink-muted)]"
                        }
                      >
                        {t.saved}
                      </p>
                    </div>
                    <div>
                      <p className="text-[13.5px] font-semibold tabular-nums text-[#F5EFE2]">
                        {journalEntries.length}
                      </p>
                      <p
                        className={
                          isUrdu
                            ? "font-urdu text-[11px] text-[var(--ink-muted)]"
                            : "text-[10px] text-[var(--ink-muted)]"
                        }
                      >
                        {t.journal}
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* 3. SLIMMER UNIVERSAL SEARCH BAR (~42px) */}
        <button
          type="button"
          onClick={onOpenSearch}
          dir={isUrdu ? "rtl" : "ltr"}
          className="w-full min-h-[42px] flex items-center gap-2.5 rounded-xl border border-[var(--hairline)] bg-white/[0.03] px-3.5 text-left text-[var(--ink-muted)] hover:border-[var(--tab-active-border)] hover:text-[#F5EFE2] transition-colors"
        >
          <Search className="w-4 h-4 text-gold-300/75 shrink-0" />
          <span
            className={
              isUrdu
                ? "urdu-nastaliq text-[13px] truncate"
                : "text-[12.5px] truncate"
            }
          >
            {t.searchPlaceholderHome}
          </span>
        </button>

        {/* 4. CLEAN EDITORIAL UNDERLINE TABS (`Continue` | `Namaz` | `Moments`) */}
        <div
          dir="ltr"
          role="tablist"
          className="grid grid-cols-3 border-b border-[var(--hairline)]"
        >
          {(
            [
              { id: "continue" as HomeTab, label: t.tabContinue, icon: BookOpen },
              { id: "namaz" as HomeTab, label: t.tabNamaz, icon: Compass },
              { id: "moments" as HomeTab, label: t.tabMoments, icon: Heart },
            ] as const
          ).map((tab) => {
            const active = homeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSwitchHomeTab(tab.id)}
                className={`relative min-h-[42px] inline-flex items-center justify-center gap-1.5 text-[12.5px] font-medium transition-colors overflow-visible ${
                  active ? "text-gold-200" : "text-[var(--ink-muted)] hover:text-[#F5EFE2]"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className={isUrdu ? "font-urdu text-[13.5px] leading-[1.7]" : ""}>
                  {tab.label}
                </span>
                {active && (
                  <motion.span
                    layoutId={settings.reducedMotion ? undefined : "home-tab-underline"}
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-[var(--accent)]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: CONTINUE */}
        {homeTab === "continue" && (
          <div className="space-y-5 pt-0.5">
            {/* Smart Passage Shortcuts (De-duplicated — no Surah 1 / Surah 2 repeats) */}
            <section dir={isUrdu ? "rtl" : "ltr"} className="space-y-2">
              <h2
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[12.5px] font-semibold text-gold-300/85"
                    : "text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/80"
                }
              >
                {t.quickJump}
              </h2>
              <div
                style={{
                  maskImage: isUrdu
                    ? "linear-gradient(to left, black 88%, transparent 100%)"
                    : "linear-gradient(to right, black 88%, transparent 100%)",
                  WebkitMaskImage: isUrdu
                    ? "linear-gradient(to left, black 88%, transparent 100%)"
                    : "linear-gradient(to right, black 88%, transparent 100%)",
                }}
                className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 pe-6"
              >
                {PASSAGE_SHORTCUTS.map((chip) => {
                  const locked = isPrelive && !chip.preliveAvailable;
                  return (
                    <button
                      key={chip.ref}
                      type="button"
                      disabled={locked}
                      onClick={() => onOpenSurahAyah(chip.surahId, chip.ayah)}
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                        locked
                          ? "border-[var(--hairline)] bg-white/[0.02] text-white/35 cursor-not-allowed"
                          : "border-[var(--hairline)] bg-white/[0.03] text-[#F5EFE2] hover:border-[var(--tab-active-border)] hover:text-gold-200"
                      }`}
                    >
                      <span className={isUrdu ? "font-urdu text-[13px] leading-[1.6]" : ""}>
                        {chip.name[lang]}
                      </span>
                      <span className="opacity-45 text-[11px]">·</span>
                      <bdi
                        dir="ltr"
                        className="font-sans text-[11px] tabular-nums text-gold-300/90"
                      >
                        {chip.ref}
                      </bdi>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Slim Low-Profile Surahs (114) | Para / Juz (30) Index */}
            <section dir="ltr" className="space-y-2.5">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setIndexTab("surahs")}
                  className={`pb-1 text-[12px] font-semibold border-b-[1.5px] transition-colors ${
                    indexTab === "surahs"
                      ? "border-[var(--accent)] text-gold-200"
                      : "border-transparent text-[var(--ink-muted)] hover:text-[#F5EFE2]"
                  } ${isUrdu ? "font-urdu text-[13px] leading-[1.6]" : ""}`}
                >
                  {t.surahsCountLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setIndexTab("juz")}
                  className={`pb-1 text-[12px] font-semibold border-b-[1.5px] transition-colors ${
                    indexTab === "juz"
                      ? "border-[var(--accent)] text-gold-200"
                      : "border-transparent text-[var(--ink-muted)] hover:text-[#F5EFE2]"
                  } ${isUrdu ? "font-urdu text-[13px] leading-[1.6]" : ""}`}
                >
                  {t.paraJuzCountLabel}
                </button>
              </div>

              {indexTab === "surahs" ? (
                <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
                  {displayedSurahs.map((s) => {
                    const locked = isPrelive && !s.preliveAvailable;
                    const isVisited = openedSurahsSet.has(s.id);
                    const isLastReadSurah = lastRead?.surahId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        disabled={locked}
                        onClick={() => onOpenSurahAyah(s.id, 1)}
                        className={`w-full flex items-center justify-between gap-3 py-3 text-left transition-opacity ${
                          locked ? "opacity-45 cursor-not-allowed" : "hover:opacity-90"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--hairline)] text-[11.5px] font-semibold tabular-nums text-gold-300/90">
                            {s.id}
                            {isVisited && !locked && (
                              <span
                                aria-hidden="true"
                                className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
                              />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <p
                                className={`truncate font-medium text-[#F5EFE2] ${
                                  isUrdu ? "urdu-nastaliq text-[14.5px]" : "text-[13.5px]"
                                }`}
                              >
                                {isUrdu ? s.urduName : s.name}
                              </p>
                              {locked && (
                                <span className="rounded-full border border-[var(--hairline)] px-1.5 py-0.5 text-[9.5px] text-[var(--ink-muted)] shrink-0">
                                  {t.productionShort}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--ink-muted)] flex items-center gap-1.5">
                              <span className={isUrdu ? "font-urdu text-[11.5px] leading-[1.6]" : ""}>
                                {s.era === "madani" ? t.madani : t.makki}
                              </span>
                              <span className="opacity-50">·</span>
                              <span className="tabular-nums">
                                <bdi dir="ltr" className="font-sans">
                                  {s.ayahCount}
                                </bdi>{" "}
                                <span className={isUrdu ? "font-urdu text-[11.5px]" : ""}>
                                  {t.ayahs}
                                </span>
                              </span>
                              {isLastReadSurah && lastRead && !locked && (
                                <>
                                  <span className="opacity-50">·</span>
                                  <span className="text-gold-300/90 tabular-nums">
                                    {t.saved} <bdi dir="ltr">{lastRead.ayahKey}</bdi>
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                        <span
                          dir="rtl"
                          lang="ar"
                          className="font-arabic text-[18px] text-gold-200/85 shrink-0"
                        >
                          {s.arabicName}
                        </span>
                      </button>
                    );
                  })}

                  <div className="pt-3.5 pb-1 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setShowAllSurahs((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-white/[0.03] px-3.5 py-1.5 text-[11.5px] font-medium text-gold-200 hover:border-[var(--tab-active-border)] transition-colors"
                    >
                      <span className={isUrdu ? "font-urdu text-[12.5px] leading-[1.6]" : ""}>
                        {showAllSurahs ? t.showFewerSurahs : t.showAllSurahs}
                      </span>
                      {showAllSurahs ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
                  {QURAN_JUZ_INDEX.map((juz) => {
                    const startMeta = QURAN_SURAH_MAP[juz.startSurah];
                    const locked = isPrelive && juz.startSurah > 2;
                    return (
                      <button
                        key={juz.id}
                        type="button"
                        disabled={locked}
                        onClick={() => onOpenSurahAyah(juz.startSurah, juz.startAyah)}
                        className={`w-full flex items-center justify-between gap-3 py-3 text-left ${
                          locked ? "opacity-45 cursor-not-allowed" : "hover:opacity-90"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--hairline)] text-[11.5px] font-semibold tabular-nums text-gold-300/90">
                            {juz.id}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-[13.5px] font-medium text-[#F5EFE2] truncate">
                                Para {juz.id} · {juz.name}
                              </p>
                              {locked && (
                                <span className="rounded-full border border-[var(--hairline)] px-1.5 py-0.5 text-[9.5px] text-[var(--ink-muted)] shrink-0">
                                  {t.productionShort}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                              {t.startsAt} {startMeta?.name ?? `Surah ${juz.startSurah}`}{" "}
                              {juz.startSurah}:{juz.startAyah}
                            </p>
                          </div>
                        </div>
                        <span
                          dir="rtl"
                          lang="ar"
                          className="font-arabic text-[16px] text-gold-200/80 shrink-0"
                        >
                          {juz.arabicName}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: NAMAZ REFRESHER */}
        {homeTab === "namaz" && (
          <div className="space-y-5 pt-0.5">
            <div dir={isUrdu ? "rtl" : "ltr"} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className={
                    isUrdu
                      ? "urdu-nastaliq text-[16px] font-semibold text-[#F5EFE2]"
                      : "text-[15px] font-semibold text-[#F5EFE2]"
                  }
                >
                  {t.namazHeading}
                </h2>
              </div>
              <p
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[13px] text-[var(--ink-muted)]"
                    : "text-[12px] text-[var(--ink-muted)] leading-relaxed"
                }
              >
                {t.namazSubheading}
              </p>
              <span className="inline-block text-[10px] text-[var(--ink-muted)] opacity-80">
                {t.draftScholarPending}
              </span>
            </div>

            {/* Live Surah Al-Fatihah Card */}
            <button
              type="button"
              dir="ltr"
              onClick={() => onOpenSurahAyah(1, 1)}
              className="w-full flex items-center justify-between gap-3 rounded-2xl border border-[var(--tab-active-border)] bg-[var(--tab-active-bg)] px-4 py-3.5 text-left hover:opacity-95 transition-opacity"
            >
              <div className="min-w-0">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300">
                  {t.recitedEveryRakah}
                </p>
                <p className="mt-0.5 text-[14.5px] font-semibold text-[#F5EFE2]">
                  {isUrdu ? "سورۃ الفاتحہ · 7 آیات" : "Surah Al-Fatihah · 7 Ayahs"}
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-gold-200 shrink-0" />
            </button>

            {/* Core Salah Phrases */}
            <section className="space-y-1">
              <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/80">
                {t.coreSalahPhrases}
              </h3>
              <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
                {phrases.map((phrase) => {
                  const open = expandedNamazId === phrase.id;
                  return (
                    <div key={phrase.id} className="py-3">
                      <button
                        type="button"
                        onClick={() => setExpandedNamazId(open ? null : phrase.id)}
                        className="w-full flex items-center justify-between gap-3 text-left"
                      >
                        <div className="min-w-0">
                          <p
                            dir={isUrdu ? "rtl" : "ltr"}
                            className={
                              isUrdu
                                ? "urdu-nastaliq text-[14.5px] font-medium text-[#F5EFE2]"
                                : "text-[13.5px] font-medium text-[#F5EFE2]"
                            }
                          >
                            {phrase.title[lang]}
                          </p>
                          <p className="text-[11px] text-[var(--ink-muted)]">
                            {phrase.posture[lang]}
                          </p>
                        </div>
                        {open ? (
                          <ChevronUp className="w-4 h-4 text-gold-300 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
                        )}
                      </button>

                      {open && (
                        <div className="mt-3 space-y-2.5 pt-2.5 border-t border-[var(--hairline)]">
                          <p
                            dir="rtl"
                            lang="ar"
                            className="font-arabic text-right text-[20px] leading-[2.1] text-[#F7EFE0]"
                          >
                            {phrase.arabic}
                          </p>
                          <p
                            dir={isUrdu ? "rtl" : "ltr"}
                            className={
                              isUrdu
                                ? "urdu-nastaliq text-right text-[14px] text-white/80"
                                : "text-[12.5px] leading-relaxed text-white/78"
                            }
                          >
                            {phrase.meaning[lang]}
                          </p>
                          <p
                            dir={isUrdu ? "rtl" : "ltr"}
                            className={`pl-3 border-l border-gold-300/40 text-gold-200/85 ${
                              isUrdu
                                ? "urdu-nastaliq text-right text-[13.5px] border-l-0 border-r pr-3 pl-0"
                                : "text-[12px] italic leading-relaxed"
                            }`}
                          >
                            {phrase.heartPresence[lang]}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Last 10 Short Surahs (105 -> 114) */}
            <section dir="ltr" className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/80">
                  {t.last10ShortSurahs}
                </h3>
                {isPrelive && (
                  <span className="text-[10px] text-[var(--ink-muted)]">{t.liveOnProduction}</span>
                )}
              </div>
              <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
                {shortSurahs.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onOpenSurahAyah(s.id, 1)}
                    className={`w-full flex items-center justify-between gap-3 py-2.5 text-left transition-opacity ${
                      isPrelive ? "opacity-65 hover:opacity-90" : "hover:opacity-90"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[#F5EFE2]">
                        {s.id}. {s.name}
                      </p>
                      <p className="text-[10.5px] text-[var(--ink-muted)]">
                        {s.ayahCount} {t.ayahs} ·{" "}
                        {isPrelive ? t.availableOnProduction : t.openInReader}
                      </p>
                    </div>
                    <span
                      dir="rtl"
                      lang="ar"
                      className="font-arabic text-[16px] text-gold-200/80 shrink-0"
                    >
                      {s.arabicName}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: LIFE MOMENTS ("Aaj Ki Haalat") */}
        {homeTab === "moments" && (
          <div className="space-y-4 pt-0.5">
            <div dir={isUrdu ? "rtl" : "ltr"} className="space-y-1">
              <h2
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[16px] font-semibold text-[#F5EFE2]"
                    : "text-[15px] font-semibold text-[#F5EFE2]"
                }
              >
                {t.momentsHeading}
              </h2>
              <p
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[13px] text-[var(--ink-muted)]"
                    : "text-[12px] text-[var(--ink-muted)]"
                }
              >
                {t.momentsSubheading}
              </p>
            </div>

            <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
              {moments.map((m) => {
                const locked = isPrelive && !m.preliveAvailable;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActiveMoment(m)}
                    className={`w-full py-3.5 flex items-center justify-between gap-3 text-left transition-opacity ${
                      locked ? "opacity-55" : "hover:opacity-90"
                    }`}
                  >
                    <div dir={isUrdu ? "rtl" : "ltr"} className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <p
                          className={
                            isUrdu
                              ? "urdu-nastaliq text-[15px] font-semibold text-[#F5EFE2]"
                              : "text-[14px] font-semibold text-[#F5EFE2]"
                          }
                        >
                          {m.title[lang]}
                        </p>
                        <bdi
                          dir="ltr"
                          className="text-[11px] font-semibold tabular-nums text-gold-300/85"
                        >
                          {m.verseKey}
                        </bdi>
                        {locked && (
                          <span className="rounded-full border border-[var(--hairline)] px-1.5 py-0.5 text-[9.5px] text-[var(--ink-muted)]">
                            {t.productionShort}
                          </span>
                        )}
                      </div>
                      <p
                        className={
                          isUrdu
                            ? "urdu-nastaliq text-[13px] text-[var(--ink-muted)]"
                            : "text-[12px] text-[var(--ink-muted)]"
                        }
                      >
                        {m.subtitle[lang]}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Serene Moment Preview Sheet */}
      <SheetShell
        isOpen={Boolean(activeMoment)}
        onClose={() => setActiveMoment(null)}
        title={activeMoment ? activeMoment.title[lang] : ""}
        subtitle={
          activeMoment
            ? `${QURAN_SURAH_MAP[activeMoment.surahId]?.name ?? ""} · ${activeMoment.verseKey}`
            : undefined
        }
        dir={isUrdu ? "rtl" : "ltr"}
        doneLabel={t.close}
      >
        {activeMoment && (
          <div className="space-y-4">
            {isPrelive && !activeMoment.preliveAvailable ? (
              <p className="text-[12.5px] text-white/60 leading-relaxed">
                Surah {activeMoment.surahId} ({activeMoment.verseKey}) loads live once Production
                Quran Foundation credentials are enabled.
              </p>
            ) : momentLoading ? (
              <div className="flex items-center justify-center py-8 gap-2 text-white/50 text-[12px]">
                <Loader2 className="w-4 h-4 animate-spin text-gold-300" />
                <span>
                  {t.loadingVerse} {activeMoment.verseKey}…
                </span>
              </div>
            ) : momentVerse ? (
              <div className="space-y-3 pb-3 border-b border-[var(--hairline)]">
                <p
                  dir="rtl"
                  lang="ar"
                  className="font-arabic text-right text-[23px] leading-[2.3] text-[#F7EFE0]"
                >
                  {cleanArabic(
                    isUrdu && momentVerse.textIndopakNastaleeq
                      ? momentVerse.textIndopakNastaleeq
                      : momentVerse.textUthmani
                  )}
                </p>
                <p
                  dir={isUrdu ? "rtl" : "ltr"}
                  className={
                    isUrdu
                      ? "urdu-nastaliq text-right text-[15px] text-white/82"
                      : "text-[13.5px] leading-relaxed text-white/80"
                  }
                >
                  {isUrdu ? momentVerse.translations.ur : momentVerse.translations.en}
                </p>
              </div>
            ) : null}

            <div dir={isUrdu ? "rtl" : "ltr"} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/85">
                  {t.whyThisBringsComfort}
                </span>
                <span className="text-[10px] text-[var(--ink-muted)]">
                  {t.draftScholarPending}
                </span>
              </div>
              <p
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[14.5px] text-white/82"
                    : "text-[13.5px] leading-relaxed text-white/78"
                }
              >
                {activeMoment.comfortNote[lang]}
              </p>
            </div>

            {!(isPrelive && !activeMoment.preliveAvailable) && (
              <div dir="ltr" className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const m = activeMoment;
                    setActiveMoment(null);
                    onOpenSurahAyah(m.surahId, m.ayahNumber);
                  }}
                  className="gold-cta flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl px-4 text-[13.5px] font-semibold"
                >
                  <span>{t.openInReader}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const m = activeMoment;
                    setActiveMoment(null);
                    onShareSurahAyah(m.surahId, m.ayahNumber);
                  }}
                  aria-label="Share ayah"
                  className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-2xl border border-[var(--hairline)] bg-white/[0.05] text-gold-200 hover:bg-white/[0.1]"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </SheetShell>
    </div>
  );
}
