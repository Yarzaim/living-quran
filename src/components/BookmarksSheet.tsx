"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Bookmark,
  BookText,
  Check,
  Clock,
  Lock,
  PencilLine,
  Share2,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { SheetShell } from "./SheetShell";
import {
  useBookmarks,
  type BookmarkRecord,
} from "@/context/BookmarksContext";
import { useJournal, type JournalEntry } from "@/context/JournalContext";
import { useSettings } from "@/context/SettingsContext";
import { getUiStrings } from "@/lib/i18n";
import type { LanguageCode } from "@/types/surah";

type SheetTab = "bookmarks" | "journal";
type SortMode = "recent" | "surah";

interface BookmarksSheetProps {
  isOpen: boolean;
  lang: LanguageCode;
  onClose: () => void;
  onJumpToAyah: (surahId: number, ayahNumber: number) => void;
  onShareBookmark: (surahId: number, ayahNumber: number) => void;
}

function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestampMs).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function cleanArabicSnippet(raw: string): string {
  return raw.replace(/[\uE000-\uF8FF\u06DD]/g, "").replace(/\s+/g, " ").trim();
}

export function BookmarksSheet({
  isOpen,
  lang,
  onClose,
  onJumpToAyah,
  onShareBookmark,
}: BookmarksSheetProps) {
  const {
    bookmarks,
    lastRead,
    removeBookmark,
    restoreBookmark,
    updateBookmarkNote,
  } = useBookmarks();
  const { entries: journalEntries, saveEntry, removeEntry, restoreEntry } = useJournal();
  const { settings } = useSettings();

  const [activeTab, setActiveTab] = useState<SheetTab>("bookmarks");
  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [undoBookmark, setUndoBookmark] = useState<BookmarkRecord | null>(null);
  const [undoJournal, setUndoJournal] = useState<JournalEntry | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEditingKey(null);
      setNoteDraft("");
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  const sortedBookmarks = useMemo(() => {
    const list = [...bookmarks];
    if (sortMode === "surah") {
      list.sort((a, b) =>
        a.surahId !== b.surahId ? a.surahId - b.surahId : a.ayahNumber - b.ayahNumber
      );
    } else {
      list.sort((a, b) => b.createdAt - a.createdAt);
    }
    return list;
  }, [bookmarks, sortMode]);

  const handleRemoveBookmark = (ayahKey: string) => {
    const removed = removeBookmark(ayahKey);
    if (!removed) return;
    setUndoJournal(null);
    setUndoBookmark(removed);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndoBookmark(null), 4500);
  };

  const handleRemoveJournal = (ayahKey: string) => {
    const removed = removeEntry(ayahKey);
    if (!removed) return;
    setUndoBookmark(null);
    setUndoJournal(removed);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndoJournal(null), 4500);
  };

  const handleUndo = () => {
    if (undoBookmark) {
      restoreBookmark(undoBookmark);
      setUndoBookmark(null);
    } else if (undoJournal) {
      restoreEntry(undoJournal);
      setUndoJournal(null);
    }
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  };

  const t = getUiStrings(lang);
  const title = t.savedAndJournalTitle;
  const closeLabel = t.close;

  return (
    <SheetShell
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={`${bookmarks.length} bookmarks · ${journalEntries.length} private reflections`}
      dir={lang === "ur" ? "rtl" : "ltr"}
      doneLabel={closeLabel}
      fullHeight={bookmarks.length > 2 || journalEntries.length > 2}
    >
      <div dir="ltr" className="space-y-4">
        {/* Clean Internal Tabs: Bookmarks | Journal */}
        <div className="grid grid-cols-2 gap-1 rounded-2xl border border-white/[0.09] bg-white/[0.03] p-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab("bookmarks");
              setEditingKey(null);
            }}
            className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl text-[12.5px] font-medium transition-colors ${
              activeTab === "bookmarks"
                ? "bg-[#E3C27A]/16 border border-[#E3C27A]/45 text-gold-100"
                : "border border-transparent text-white/55 hover:text-white"
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>
              {t.bookmarksTab} ({bookmarks.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("journal");
              setEditingKey(null);
            }}
            className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl text-[12.5px] font-medium transition-colors ${
              activeTab === "journal"
                ? "bg-[#E3C27A]/16 border border-[#E3C27A]/45 text-gold-100"
                : "border border-transparent text-white/55 hover:text-white"
            }`}
          >
            <BookText className="w-3.5 h-3.5" />
            <span>
              {t.journalTab} ({journalEntries.length})
            </span>
          </button>
        </div>

        {/* Shared Undo Toast */}
        <AnimatePresence>
          {(undoBookmark || undoJournal) && (
            <motion.div
              initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: settings.reducedMotion ? 0 : 0.16 }}
              className="flex items-center justify-between gap-3 rounded-xl border border-gold-300/25 bg-gold-400/[0.08] px-3.5 py-2 text-[12px]"
            >
              <span className="text-white/80">
                {t.removedLabel}{" "}
                <span className="font-semibold text-gold-200">
                  {undoBookmark?.ayahKey ?? undoJournal?.ayahKey}
                </span>
              </span>
              <button
                type="button"
                onClick={handleUndo}
                className="inline-flex items-center gap-1 rounded-full bg-gold-400/20 px-2.5 py-1 text-[11.5px] font-semibold text-gold-100 hover:bg-gold-400/30"
              >
                <Undo2 className="w-3 h-3" />
                <span>{t.undo}</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* TAB 1: BOOKMARKS + LAST READ */}
        {activeTab === "bookmarks" ? (
          <div className="space-y-5">
            {lastRead && (
              <section className="space-y-2">
                <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/85">
                  {t.lastRead}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onJumpToAyah(lastRead.surahId, lastRead.ayahNumber);
                  }}
                  className="w-full rounded-2xl border border-white/[0.1] bg-white/[0.035] px-4 py-3.5 text-left transition-colors hover:bg-white/[0.06]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[14px] font-semibold text-[#F5EFE2] truncate">
                          {lastRead.surahName}
                        </span>
                        <span className="text-[12px] font-semibold tabular-nums text-gold-300 shrink-0">
                          {lastRead.ayahKey}
                        </span>
                      </div>
                      <p className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] text-white/48">
                        <Clock className="w-3 h-3" />
                        <span>{formatRelativeTime(lastRead.updatedAt)}</span>
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-gold-200 shrink-0">
                      <span>{t.resumeReading}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              </section>
            )}

            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/85">
                  {t.savedBookmarksHeading}
                </h3>
                {bookmarks.length > 1 && (
                  <div className="inline-flex items-center rounded-full border border-white/[0.1] bg-white/[0.04] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSortMode("recent")}
                      className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                        sortMode === "recent"
                          ? "bg-gold-400/20 text-gold-100"
                          : "text-white/55 hover:text-white/85"
                      }`}
                    >
                      {t.sortRecent}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSortMode("surah")}
                      className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                        sortMode === "surah"
                          ? "bg-gold-400/20 text-gold-100"
                          : "text-white/55 hover:text-white/85"
                      }`}
                    >
                      {t.sortSurahOrder}
                    </button>
                  </div>
                )}
              </div>

              {sortedBookmarks.length === 0 ? (
                <div className="py-10 text-center space-y-2 border-t border-white/[0.08]">
                  <Bookmark className="mx-auto w-5 h-5 text-gold-300/70" />
                  <p className="text-[13.5px] font-medium text-[#F5EFE2]">{t.noBookmarksTitle}</p>
                  <p className="text-[12px] text-white/50">{t.noBookmarksHint}</p>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.08] border-t border-white/[0.08]">
                  {sortedBookmarks.map((item) => {
                    const isEditing = editingKey === `bm-${item.ayahKey}`;
                    return (
                      <div key={item.ayahKey} className="py-3.5 space-y-2">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onJumpToAyah(item.surahId, item.ayahNumber);
                          }}
                          className="w-full text-left space-y-1.5 group focus:outline-none"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[#F5EFE2] group-hover:text-gold-200 truncate">
                              {item.surahName}
                            </span>
                            <span className="text-[11.5px] font-semibold tabular-nums text-gold-300 shrink-0">
                              {item.ayahKey}
                            </span>
                          </div>
                          <p
                            dir="rtl"
                            lang="ar"
                            className="font-arabic text-right text-[18px] leading-[2.1] text-[#F7EFE0]/92 line-clamp-2 overflow-visible"
                          >
                            {cleanArabicSnippet(item.arabicSnippet)}
                          </p>
                          {item.translationSnippet && (
                            <p className="text-[12px] leading-relaxed text-white/58 line-clamp-2">
                              {item.translationSnippet}
                            </p>
                          )}
                        </button>

                        {isEditing ? (
                          <div className="flex items-center gap-1.5 pt-0.5">
                            <input
                              type="text"
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  updateBookmarkNote(item.ayahKey, noteDraft);
                                  setEditingKey(null);
                                }
                                if (e.key === "Escape") setEditingKey(null);
                              }}
                              maxLength={140}
                              placeholder="Add a brief bookmark note…"
                              autoFocus
                              className="flex-1 min-w-0 rounded-xl border border-gold-300/35 bg-white/[0.05] px-3 py-1.5 text-[12px] text-[#F5EFE2] placeholder:text-white/35 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                updateBookmarkNote(item.ayahKey, noteDraft);
                                setEditingKey(null);
                              }}
                              aria-label="Save note"
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-gold-400/20 text-gold-200"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingKey(null)}
                              aria-label="Cancel note"
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-white/55"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          item.note && (
                            <p className="text-[11.5px] italic text-gold-200/80 pl-2.5 border-l border-gold-300/35">
                              {item.note}
                            </p>
                          )
                        )}

                        <div className="flex items-center justify-between pt-0.5 text-[11px] text-white/48">
                          <span>{formatRelativeTime(item.createdAt)}</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingKey(`bm-${item.ayahKey}`);
                                setNoteDraft(item.note ?? "");
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 text-white/65 hover:bg-white/[0.06] hover:text-gold-200"
                            >
                              <PencilLine className="w-3 h-3" />
                              <span>{item.note ? t.editNote : t.addNote}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onShareBookmark(item.surahId, item.ayahNumber);
                              }}
                              aria-label={`Share ${item.ayahKey}`}
                              className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-full text-white/65 hover:bg-white/[0.06] hover:text-gold-200"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveBookmark(item.ayahKey)}
                              aria-label={`Remove bookmark ${item.ayahKey}`}
                              className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-full text-white/50 hover:bg-white/[0.06] hover:text-amber-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : (
          /* TAB 2: PRIVATE AYAH JOURNAL */
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-[11px] text-white/48">
              <Lock className="w-3 h-3 text-gold-300/75" />
              <span>{t.privateDeviceOnly}</span>
            </div>

            {journalEntries.length === 0 ? (
              <div className="py-10 text-center space-y-2 border-t border-white/[0.08]">
                <BookText className="mx-auto w-5 h-5 text-gold-300/70" />
                <p className="text-[13.5px] font-medium text-[#F5EFE2]">
                  {t.journalEmptyTitle}
                </p>
                <p className="text-[12px] text-white/50">{t.journalEmptyHint}</p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.08] border-t border-white/[0.08]">
                {journalEntries.map((entry) => {
                  const isEditing = editingKey === `jr-${entry.ayahKey}`;
                  return (
                    <div key={entry.ayahKey} className="py-3.5 space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onJumpToAyah(entry.surahId, entry.ayahNumber);
                        }}
                        className="w-full flex items-center justify-between gap-2 text-left group"
                      >
                        <span className="text-[13px] font-semibold text-[#F5EFE2] group-hover:text-gold-200 truncate">
                          {entry.surahName}
                        </span>
                        <span className="text-[11.5px] font-semibold tabular-nums text-gold-300 shrink-0">
                          {entry.ayahKey}
                        </span>
                      </button>

                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                saveEntry({
                                  ayahKey: entry.ayahKey,
                                  surahId: entry.surahId,
                                  ayahNumber: entry.ayahNumber,
                                  surahName: entry.surahName,
                                  text: noteDraft,
                                });
                                setEditingKey(null);
                              }
                              if (e.key === "Escape") setEditingKey(null);
                            }}
                            maxLength={280}
                            autoFocus
                            className="flex-1 min-w-0 rounded-xl border border-gold-300/35 bg-white/[0.05] px-3 py-1.5 text-[12.5px] text-[#F5EFE2] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              saveEntry({
                                ayahKey: entry.ayahKey,
                                surahId: entry.surahId,
                                ayahNumber: entry.ayahNumber,
                                surahName: entry.surahName,
                                text: noteDraft,
                              });
                              setEditingKey(null);
                            }}
                            aria-label="Save reflection"
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-gold-400/20 text-gold-200"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingKey(null)}
                            aria-label="Cancel"
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-white/55"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <p className="text-[13px] leading-relaxed text-white/82">
                          {entry.text}
                        </p>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-white/45">
                        <span>{formatRelativeTime(entry.updatedAt)}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingKey(`jr-${entry.ayahKey}`);
                              setNoteDraft(entry.text);
                            }}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 text-white/65 hover:bg-white/[0.06] hover:text-gold-200"
                          >
                            <PencilLine className="w-3 h-3" />
                            <span>{t.edit}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveJournal(entry.ayahKey)}
                            aria-label={`Delete journal ${entry.ayahKey}`}
                            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-full text-white/50 hover:bg-white/[0.06] hover:text-amber-300"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </SheetShell>
  );
}
