"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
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
import { QURAN_SURAH_MAP } from "@/data/quran-index";
import namazData from "@/data/namaz-refresher.json";
import momentsData from "@/data/life-moments.json";
import { SheetShell } from "./SheetShell";
import {
  IconButton,
  ListRow,
  PrimaryButton,
  SecondaryButton,
  SectionHeading,
} from "./ui/Primitives";
import { apiUrl } from "@/lib/api-url";
import { checkForAppUpdate, type AppUpdateCheckResult } from "@/lib/app-updater";
import { getNativePlugin } from "@/lib/native-bridge";
import { readOfflineSingleVerse } from "@/lib/offline-sync-db";
import { getUiStrings } from "@/lib/i18n";
import type { ApiVerseItem, LocalizedText, SurahApiResponse } from "@/types/surah";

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
  onOpenSurahPicker: () => void;
  onOpenSearch: () => void;
  onOpenBookmarks: () => void;
  onOpenSettings: () => void;
}

function getLast7DateKeys(): Set<string> {
  const keys = new Set<string>();
  const today = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    keys.add(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`
    );
  }
  return keys;
}

function getDateSeedIndex(length: number): number {
  if (length <= 0) return 0;
  const now = new Date();
  const key = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return hash % length;
}

function cleanArabic(raw: string): string {
  return raw.replace(/[\uE000-\uF8FF\u06DD]/g, "").replace(/\s+/g, " ").trim();
}

export function HomeView({
  apiEnvironment,
  onOpenSurahAyah,
  onListenSurahAyah,
  onShareSurahAyah,
  onOpenSurahPicker,
  onOpenSearch,
  onOpenBookmarks,
  onOpenSettings,
}: HomeViewProps) {
  const { settings } = useSettings();
  const { bookmarks, lastRead } = useBookmarks();
  const { entries: journalEntries } = useJournal();
  const { progress } = useProgress();

  const [isSalahOpen, setIsSalahOpen] = useState(false);
  const [isMomentsOpen, setIsMomentsOpen] = useState(false);
  const [expandedNamazId, setExpandedNamazId] = useState<string | null>("thana");

  // Ayah for today (live fetch)
  const [todayVerse, setTodayVerse] = useState<ApiVerseItem | null>(null);
  const [todayLoading, setTodayLoading] = useState(false);

  // Moment preview state inside Moments sheet
  const [activeMoment, setActiveMoment] = useState<MomentItem | null>(null);
  const [momentVerse, setMomentVerse] = useState<ApiVerseItem | null>(null);
  const [momentLoading, setMomentLoading] = useState(false);

  // Quiet Android app-update banner (shown only when a newer signed release exists)
  const [updateBanner, setUpdateBanner] = useState<AppUpdateCheckResult | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);

  useEffect(() => {
    if (!getNativePlugin()) return;
    let cancelled = false;
    checkForAppUpdate()
      .then((res) => {
        if (!cancelled && res.hasUpdate && res.canInstall) {
          setUpdateBanner(res);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const lang = settings.lang;
  const t = getUiStrings(lang);
  const isUrdu = lang === "ur";
  const isPrelive = apiEnvironment === "prelive";
  const useIndoPak =
    settings.arabicScript === "indopak" || (settings.arabicScript === "auto" && isUrdu);

  const phrases = namazData.phrases as NamazPhrase[];
  const moments = momentsData.moments as MomentItem[];
  const shortSurahs = useMemo(
    () =>
      (namazData.shortSurahIds as number[])
        .map((id) => QURAN_SURAH_MAP[id])
        .filter(Boolean),
    []
  );

  // Pick one Ayah for today by local date from loadable surahs in life-moments.json
  const todayMoment = useMemo(() => {
    const loadable = moments.filter((m) => !isPrelive || m.preliveAvailable);
    if (loadable.length === 0) return null;
    return loadable[getDateSeedIndex(loadable.length)];
  }, [isPrelive, moments]);

  // Fetch live verse for "Ayah for today"
  useEffect(() => {
    if (!todayMoment) {
      setTodayVerse(null);
      setTodayLoading(false);
      return;
    }
    let cancelled = false;
    setTodayLoading(true);

    const page = Math.ceil(todayMoment.ayahNumber / 50);
    const params = new URLSearchParams({
      page: String(page),
      per_page: "50",
    });
    if (settings.enTranslationId) params.set("en_tr_id", String(settings.enTranslationId));
    if (settings.urTranslationId) params.set("ur_tr_id", String(settings.urTranslationId));

    const loadToday = async () => {
      try {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          const offlineVerse = await readOfflineSingleVerse(
            todayMoment.surahId,
            todayMoment.ayahNumber
          );
          if (!cancelled && offlineVerse) {
            setTodayVerse(offlineVerse);
            return;
          }
        }
        const res = await fetch(apiUrl(`/api/surah/${todayMoment.surahId}?${params.toString()}`));
        const json = res.ok ? ((await res.json()) as SurahApiResponse) : null;
        if (!cancelled && json?.verses) {
          const found = json.verses.find((v) => v.number === todayMoment.ayahNumber) ?? null;
          if (found) {
            setTodayVerse(found);
            return;
          }
        }
        const fallback = await readOfflineSingleVerse(
          todayMoment.surahId,
          todayMoment.ayahNumber
        );
        if (!cancelled && fallback) setTodayVerse(fallback);
      } catch {
        const fallback = await readOfflineSingleVerse(
          todayMoment.surahId,
          todayMoment.ayahNumber
        );
        if (!cancelled && fallback) setTodayVerse(fallback);
      } finally {
        if (!cancelled) setTodayLoading(false);
      }
    };

    void loadToday();

    return () => {
      cancelled = true;
    };
  }, [settings.enTranslationId, settings.urTranslationId, todayMoment]);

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

    fetch(apiUrl(`/api/surah/${activeMoment.surahId}?${params.toString()}`))
      .then((r) => (r.ok ? r.json() : null))
      .then((json: SurahApiResponse | null) => {
        if (cancelled || !json?.verses) return;
        const found = json.verses.find((v) => v.number === activeMoment.ayahNumber) ?? null;
        setMomentVerse(found);
      })
      .catch(() => {
        // Handled quietly in UI
      })
      .finally(() => {
        if (!cancelled) setMomentLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeMoment, isPrelive, settings.enTranslationId, settings.urTranslationId]);

  // Continue / Start reading card state
  const isFirstVisit = !lastRead;
  const heroSurahId = lastRead?.surahId ?? 1;
  const heroAyahNumber = lastRead?.ayahNumber ?? 1;
  const heroSurahMeta = QURAN_SURAH_MAP[heroSurahId] ?? QURAN_SURAH_MAP[1];
  const heroCanListen = !(isPrelive && !heroSurahMeta?.preliveAvailable);

  // Days read in the last 7 days (hidden when 0)
  const daysThisWeek = useMemo(() => {
    const windowKeys = getLast7DateKeys();
    return progress.activeDates.filter((d) => windowKeys.has(d)).length;
  }, [progress.activeDates]);

  const savedTotal = bookmarks.length + journalEntries.length;

  const todayArabic = todayVerse
    ? cleanArabic(
        useIndoPak && todayVerse.textIndopakNastaleeq
          ? todayVerse.textIndopakNastaleeq
          : todayVerse.textUthmani
      )
    : "";

  const todayTranslation = todayVerse
    ? isUrdu
      ? todayVerse.translations.ur
      : todayVerse.translations.en
    : "";

  const todaySurahMeta = todayMoment ? QURAN_SURAH_MAP[todayMoment.surahId] : null;

  return (
    <div className="relative flex flex-1 min-h-0 flex-col bg-[var(--bg)] text-[var(--text)]">
      {/* 1. Header: App Name + Settings only */}
      <header
        dir="ltr"
        className="shrink-0 flex h-14 items-center justify-between gap-2 px-4 select-none"
      >
        <span
          dir={isUrdu ? "rtl" : "ltr"}
          className={
            isUrdu
              ? "urdu-nastaliq text-[17px] font-semibold text-[var(--text)] truncate"
              : "text-[16px] font-semibold text-[var(--text)] truncate"
          }
        >
          {t.appName}
        </span>

        <IconButton label={t.settingsTitle} onClick={onOpenSettings}>
          <Settings className="w-5 h-5" />
        </IconButton>
      </header>

      {/* Single Calm Scroll (No Tabs) */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pb-10 space-y-6">
        {updateBanner?.hasUpdate && updateBanner.latest && !updateBannerDismissed && (
          <div
            dir="ltr"
            className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--accent-border)] bg-[var(--surface)] px-3.5 py-2.5 text-[12.5px]"
          >
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex-1 text-left text-[var(--text)] truncate"
            >
              <span className="font-medium text-[var(--accent)]">
                Update available (v{updateBanner.latest.versionName})
              </span>
              <span className="text-[var(--muted)]"> · Tap to install</span>
            </button>
            <button
              type="button"
              onClick={() => setUpdateBannerDismissed(true)}
              aria-label="Dismiss update banner"
              className="px-1.5 text-[var(--muted)] hover:text-[var(--text)]"
            >
              ×
            </button>
          </div>
        )}

        {/* 2. Continue / Start Reading Card */}
        <section
          dir={isUrdu ? "rtl" : "ltr"}
          className="rounded-2xl bg-[var(--surface)] border border-[var(--hairline)] p-4 space-y-4"
        >
          <div className="space-y-1">
            <p
              className={
                isUrdu
                  ? "urdu-nastaliq text-[13px] text-[var(--muted)]"
                  : "text-[13px] text-[var(--muted)]"
              }
            >
              {isFirstVisit ? t.startReading : t.continueReadingHeading}
            </p>

            <div className="flex items-baseline justify-between gap-2">
              <h1
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[19px] font-semibold text-[var(--text)]"
                    : "text-[18px] font-semibold text-[var(--text)]"
                }
              >
                {isUrdu
                  ? heroSurahMeta?.urduName ?? ""
                  : heroSurahMeta?.name ?? ""}
              </h1>

              {!isFirstVisit && (
                <span className="text-[13px] text-[var(--muted)] shrink-0">
                  {isUrdu ? (
                    <span className="font-urdu text-[13px] leading-[1.7]">
                      {t.ayahWord}{" "}
                      <bdi dir="ltr" className="font-sans tabular-nums text-[13px]">
                        {heroAyahNumber}
                      </bdi>
                    </span>
                  ) : (
                    <span className="tabular-nums">
                      {t.ayahWord} {heroAyahNumber}
                    </span>
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PrimaryButton
              onClick={() => onOpenSurahAyah(heroSurahId, heroAyahNumber)}
              className="flex-1"
            >
              <span className={isUrdu ? "font-urdu text-[14px] leading-[1.7]" : ""}>
                {isFirstVisit ? t.startReading : t.resumePrefix}
              </span>
              <ArrowRight className={`w-4 h-4 shrink-0 ${isUrdu ? "rotate-180" : ""}`} />
            </PrimaryButton>

            {heroCanListen && onListenSurahAyah && (
              <SecondaryButton
                onClick={() => onListenSurahAyah(heroSurahId, heroAyahNumber)}
                className="shrink-0"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span className={isUrdu ? "font-urdu text-[14px] leading-[1.7]" : ""}>
                  {t.listen}
                </span>
              </SecondaryButton>
            )}
          </div>
        </section>

        {/* 3. One Search Field */}
        <button
          type="button"
          onClick={onOpenSearch}
          dir={isUrdu ? "rtl" : "ltr"}
          className="w-full min-h-[44px] flex items-center gap-3 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-4 text-left text-[var(--muted)] hover:border-[var(--accent-border)] hover:text-[var(--text)] transition-colors"
        >
          <Search className="w-4 h-4 shrink-0" />
          <span
            className={
              isUrdu
                ? "urdu-nastaliq text-[13.5px] truncate"
                : "text-[14px] truncate"
            }
          >
            {t.searchPlaceholderHome}
          </span>
        </button>

        {/* 4. Three Destination Rows */}
        <section className="divide-y divide-[var(--hairline)] border-t border-b border-[var(--hairline)]">
          <ListRow
            dir={isUrdu ? "rtl" : "ltr"}
            title={
              <span className={isUrdu ? "urdu-nastaliq text-[15px]" : ""}>
                {t.allSurahsAndJuz}
              </span>
            }
            onClick={onOpenSurahPicker}
          />
          <ListRow
            dir={isUrdu ? "rtl" : "ltr"}
            title={
              <span className={isUrdu ? "urdu-nastaliq text-[15px]" : ""}>
                {t.understandYourSalah}
              </span>
            }
            onClick={() => setIsSalahOpen(true)}
          />
          <ListRow
            dir={isUrdu ? "rtl" : "ltr"}
            title={
              <span className={isUrdu ? "urdu-nastaliq text-[15px]" : ""}>
                {t.findByMoment}
              </span>
            }
            onClick={() => setIsMomentsOpen(true)}
          />
        </section>

        {/* 5. Saved and Notes */}
        <section className="border-b border-[var(--hairline)]">
          <ListRow
            dir={isUrdu ? "rtl" : "ltr"}
            title={
              <span className={isUrdu ? "urdu-nastaliq text-[15px]" : ""}>
                {t.savedAndNotes}
              </span>
            }
            trailing={
              savedTotal > 0 ? (
                <span className="text-[13px] tabular-nums text-[var(--muted)]">
                  {savedTotal}
                </span>
              ) : undefined
            }
            onClick={onOpenBookmarks}
          />
        </section>

        {/* 6. Ayah for Today (Date-Picked from Loadable Surahs, Arabic Above Translation, Never Truncated) */}
        {todayMoment && (
          <section dir={isUrdu ? "rtl" : "ltr"} className="space-y-2">
            <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>{t.ayahForToday}</SectionHeading>

            <button
              type="button"
              onClick={() => onOpenSurahAyah(todayMoment.surahId, todayMoment.ayahNumber)}
              className="w-full rounded-2xl bg-[var(--surface)] border border-[var(--hairline)] p-4 text-left space-y-3 hover:border-[var(--accent-border)] transition-colors"
            >
              {todayLoading ? (
                <div className="flex items-center justify-center py-4 gap-2 text-[13px] text-[var(--muted)]">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
                  <span>{t.loadingVerse}</span>
                </div>
              ) : (
                <>
                  {todayArabic && (
                    <p
                      dir="rtl"
                      lang="ar"
                      className="font-arabic text-right text-[22px] leading-[2.2] text-[var(--text)] overflow-visible"
                    >
                      {todayArabic}
                    </p>
                  )}

                  {todayTranslation && (
                    <p
                      dir={isUrdu ? "rtl" : "ltr"}
                      lang={isUrdu ? "ur" : "en"}
                      className={
                        isUrdu
                          ? "urdu-nastaliq text-right text-[15px] text-[var(--muted)] overflow-visible"
                          : "text-[14px] leading-[1.65] text-left text-[var(--muted)]"
                      }
                    >
                      {todayTranslation}
                    </p>
                  )}

                  <div
                    dir={isUrdu ? "rtl" : "ltr"}
                    className="flex items-center justify-between gap-2 pt-1 text-[13px] text-[var(--muted)]"
                  >
                    <span className={isUrdu ? "font-urdu text-[13px] leading-[1.6]" : ""}>
                      {isUrdu
                        ? todaySurahMeta?.urduName ?? ""
                        : todaySurahMeta?.name ?? ""}{" "}
                      ·{" "}
                      <bdi dir="ltr" className="font-sans tabular-nums text-[var(--accent)]">
                        {todayMoment.verseKey}
                      </bdi>
                    </span>
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 text-[var(--muted)] ${
                        isUrdu ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </>
              )}
            </button>
          </section>
        )}

        {/* 7. Quiet Weekly Line (Hidden when zero) */}
        {daysThisWeek > 0 && (
          <p
            dir={isUrdu ? "rtl" : "ltr"}
            className={
              isUrdu
                ? "urdu-nastaliq text-[13px] text-[var(--muted)] text-center pt-1"
                : "text-[13px] text-[var(--muted)] text-center pt-1"
            }
          >
            {isUrdu ? (
              <>
                {t.readOnPrefix}{" "}
                <bdi dir="ltr" className="font-sans tabular-nums">
                  {daysThisWeek}
                </bdi>{" "}
                {daysThisWeek === 1 ? t.dayThisWeek : t.daysThisWeek}
              </>
            ) : (
              <>
                {t.readOnPrefix} {daysThisWeek}{" "}
                {daysThisWeek === 1 ? t.dayThisWeek : t.daysThisWeek}
              </>
            )}
          </p>
        )}
      </div>

      {/* Understand Your Salah Sheet */}
      <SheetShell
        isOpen={isSalahOpen}
        onClose={() => setIsSalahOpen(false)}
        title={t.understandYourSalah}
        subtitle={t.namazSubheading}
        dir={isUrdu ? "rtl" : "ltr"}
        doneLabel={t.close}
        fullHeight
      >
        <div className="space-y-6">
          {namazData.needsScholarReview && (
            <p
              dir={isUrdu ? "rtl" : "ltr"}
              className={
                isUrdu
                  ? "urdu-nastaliq text-[12px] text-[var(--muted)]"
                  : "text-[12px] text-[var(--muted)]"
              }
            >
              {t.notYetScholarReviewed}
            </p>
          )}

          {/* Al-Fatihah Row */}
          <button
            type="button"
            dir={isUrdu ? "rtl" : "ltr"}
            onClick={() => {
              setIsSalahOpen(false);
              onOpenSurahAyah(1, 1);
            }}
            className="w-full flex items-center justify-between gap-3 rounded-2xl border border-[var(--accent-border)] bg-[var(--surface)] p-4 text-left hover:opacity-90 transition-opacity"
          >
            <div className={`min-w-0 ${isUrdu ? "text-right" : "text-left"}`}>
              <p
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[12.5px] text-[var(--accent)]"
                    : "text-[12px] font-medium text-[var(--accent)]"
                }
              >
                {t.recitedEveryRakah}
              </p>
              <p
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[16px] font-semibold text-[var(--text)]"
                    : "mt-0.5 text-[15px] font-semibold text-[var(--text)]"
                }
              >
                {isUrdu
                  ? QURAN_SURAH_MAP[1]?.urduName ?? ""
                  : QURAN_SURAH_MAP[1]?.name ?? ""}{" "}
                ·{" "}
                <bdi dir="ltr" className="font-sans tabular-nums">
                  {QURAN_SURAH_MAP[1]?.ayahCount ?? 7}
                </bdi>{" "}
                {t.ayahs}
              </p>
            </div>
            <ArrowRight
              className={`w-4 h-4 shrink-0 text-[var(--accent)] ${isUrdu ? "rotate-180" : ""}`}
            />
          </button>

          {/* Core Salah Phrases */}
          <section className="space-y-2">
            <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>{t.coreSalahPhrases}</SectionHeading>
            <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
              {phrases.map((phrase) => {
                const open = expandedNamazId === phrase.id;
                return (
                  <div key={phrase.id} className="py-3">
                    <button
                      type="button"
                      dir={isUrdu ? "rtl" : "ltr"}
                      onClick={() => setExpandedNamazId(open ? null : phrase.id)}
                      className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left"
                    >
                      <div className={`min-w-0 ${isUrdu ? "text-right" : "text-left"}`}>
                        <p
                          className={
                            isUrdu
                              ? "urdu-nastaliq text-[15px] font-medium text-[var(--text)]"
                              : "text-[14px] font-medium text-[var(--text)]"
                          }
                        >
                          {phrase.title[lang]}
                        </p>
                        <p
                          className={
                            isUrdu
                              ? "urdu-nastaliq text-[12px] text-[var(--muted)]"
                              : "text-[12px] text-[var(--muted)]"
                          }
                        >
                          {phrase.posture[lang]}
                        </p>
                      </div>
                      {open ? (
                        <ChevronUp className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--muted)] shrink-0" />
                      )}
                    </button>

                    {open && (
                      <div className="mt-3 space-y-3 pt-3 border-t border-[var(--hairline)]">
                        <p
                          dir="rtl"
                          lang="ar"
                          className="font-arabic text-right text-[21px] leading-[2.2] text-[var(--text)]"
                        >
                          {phrase.arabic}
                        </p>
                        <p
                          dir={isUrdu ? "rtl" : "ltr"}
                          className={
                            isUrdu
                              ? "urdu-nastaliq text-right text-[14.5px] text-[var(--text)]"
                              : "text-[14px] leading-relaxed text-[var(--text)]"
                          }
                        >
                          {phrase.meaning[lang]}
                        </p>
                        <p
                          dir={isUrdu ? "rtl" : "ltr"}
                          className={
                            isUrdu
                              ? "urdu-nastaliq text-right text-[13.5px] text-[var(--muted)] border-r-2 border-[var(--accent-border)] pr-3"
                              : "text-[13px] leading-relaxed text-[var(--muted)] border-l-2 border-[var(--accent-border)] pl-3"
                          }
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

          {/* Last 10 Short Surahs */}
          <section className="space-y-2">
            <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>{t.last10ShortSurahs}</SectionHeading>
            <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
              {shortSurahs.map((s) => {
                const locked = isPrelive && !s.preliveAvailable;
                return (
                  <ListRow
                    key={s.id}
                    dir="ltr"
                    disabled={locked}
                    showChevron={!locked}
                    onClick={() => {
                      setIsSalahOpen(false);
                      onOpenSurahAyah(s.id, 1);
                    }}
                    title={
                      <span className={isUrdu ? "urdu-nastaliq text-[14.5px]" : ""}>
                        <bdi dir="ltr" className="font-sans tabular-nums">
                          {s.id}.
                        </bdi>{" "}
                        {isUrdu ? s.urduName : s.name}
                      </span>
                    }
                    subtitle={
                      locked ? (
                        t.comingSoon
                      ) : (
                        <span className="tabular-nums">
                          {s.ayahCount} {t.ayahs}
                        </span>
                      )
                    }
                    trailing={
                      <span
                        dir="rtl"
                        lang="ar"
                        className="font-arabic text-[17px] text-[var(--muted)] shrink-0"
                      >
                        {s.arabicName}
                      </span>
                    }
                  />
                );
              })}
            </div>
          </section>
        </div>
      </SheetShell>

      {/* Find by Moment Sheet */}
      <SheetShell
        isOpen={isMomentsOpen}
        onClose={() => {
          setIsMomentsOpen(false);
          setActiveMoment(null);
        }}
        title={activeMoment ? activeMoment.title[lang] : t.findByMoment}
        subtitle={
          activeMoment
            ? `${
                isUrdu
                  ? QURAN_SURAH_MAP[activeMoment.surahId]?.urduName ?? ""
                  : QURAN_SURAH_MAP[activeMoment.surahId]?.name ?? ""
              } · ${activeMoment.verseKey}`
            : t.momentsSubheading
        }
        dir={isUrdu ? "rtl" : "ltr"}
        doneLabel={t.close}
        fullHeight
      >
        {activeMoment ? (
          <div className="space-y-5">
            <button
              type="button"
              onClick={() => setActiveMoment(null)}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-[14px] font-medium text-[var(--accent)]"
            >
              <span>{t.backLabel}</span>
            </button>

            {isPrelive && !activeMoment.preliveAvailable ? (
              <p className="text-[14px] text-[var(--muted)]">{t.comingSoon}</p>
            ) : momentLoading ? (
              <div className="flex items-center justify-center py-8 gap-2 text-[13px] text-[var(--muted)]">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
                <span>{t.loadingVerse}</span>
              </div>
            ) : momentVerse ? (
              <div className="space-y-3 pb-4 border-b border-[var(--hairline)]">
                <p
                  dir="rtl"
                  lang="ar"
                  className="font-arabic text-right text-[23px] leading-[2.3] text-[var(--text)]"
                >
                  {cleanArabic(
                    useIndoPak && momentVerse.textIndopakNastaleeq
                      ? momentVerse.textIndopakNastaleeq
                      : momentVerse.textUthmani
                  )}
                </p>
                <p
                  dir={isUrdu ? "rtl" : "ltr"}
                  className={
                    isUrdu
                      ? "urdu-nastaliq text-right text-[15px] text-[var(--text)]"
                      : "text-[14px] leading-relaxed text-[var(--text)]"
                  }
                >
                  {isUrdu ? momentVerse.translations.ur : momentVerse.translations.en}
                </p>
              </div>
            ) : null}

            <div dir={isUrdu ? "rtl" : "ltr"} className="space-y-1.5">
              <SectionHeading dir={isUrdu ? "rtl" : "ltr"}>
                {t.whyThisBringsComfort}
              </SectionHeading>
              <p
                className={
                  isUrdu
                    ? "urdu-nastaliq text-[14.5px] text-[var(--muted)]"
                    : "text-[14px] leading-relaxed text-[var(--muted)]"
                }
              >
                {activeMoment.comfortNote[lang]}
              </p>
              {momentsData.needsScholarReview && (
                <p
                  className={
                    isUrdu
                      ? "urdu-nastaliq text-[12px] text-[var(--muted)] pt-1"
                      : "text-[12px] text-[var(--muted)] pt-1"
                  }
                >
                  {t.notYetScholarReviewed}
                </p>
              )}
            </div>

            {!(isPrelive && !activeMoment.preliveAvailable) && (
              <div dir="ltr" className="flex items-center gap-2 pt-2">
                <PrimaryButton
                  onClick={() => {
                    const m = activeMoment;
                    setActiveMoment(null);
                    setIsMomentsOpen(false);
                    onOpenSurahAyah(m.surahId, m.ayahNumber);
                  }}
                  className="flex-1"
                >
                  <span>{t.openInReader}</span>
                  <ArrowRight className="w-4 h-4" />
                </PrimaryButton>
                <IconButton
                  label={t.shareLabel}
                  onClick={() => {
                    const m = activeMoment;
                    setActiveMoment(null);
                    setIsMomentsOpen(false);
                    onShareSurahAyah(m.surahId, m.ayahNumber);
                  }}
                  className="border border-[var(--hairline)] bg-[var(--surface)]"
                >
                  <Share2 className="w-4 h-4" />
                </IconButton>
              </div>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
            {moments.map((m) => {
              const locked = isPrelive && !m.preliveAvailable;
              return (
                <ListRow
                  key={m.id}
                  dir={isUrdu ? "rtl" : "ltr"}
                  disabled={locked}
                  showChevron={!locked}
                  onClick={() => setActiveMoment(m)}
                  title={
                    <span className={isUrdu ? "urdu-nastaliq text-[15px]" : ""}>
                      {m.title[lang]}
                    </span>
                  }
                  subtitle={
                    <span className={isUrdu ? "urdu-nastaliq text-[13px]" : ""}>
                      {locked ? t.comingSoon : m.subtitle[lang]}
                    </span>
                  }
                  trailing={
                    !locked ? (
                      <bdi
                        dir="ltr"
                        className="font-sans text-[12px] tabular-nums text-[var(--accent)]"
                      >
                        {m.verseKey}
                      </bdi>
                    ) : undefined
                  }
                />
              );
            })}
          </div>
        )}
      </SheetShell>
    </div>
  );
}
