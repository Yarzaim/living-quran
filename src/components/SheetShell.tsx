"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { X } from "lucide-react";
import { useSettings } from "@/context/SettingsContext";

interface SheetShellProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  fullHeight?: boolean;
  doneLabel?: string;
  showFooter?: boolean;
  dir?: "ltr" | "rtl";
  zIndexClass?: string;
  children: ReactNode;
}

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

/**
 * Accessible bottom sheet (Phase 1 design system):
 * - Token-only styling across Dark, Parchment, and Madani
 * - True keyboard focus trap (Tab / Shift+Tab) + Escape dismissal + focus restore
 * - 44px touch targets, 8px spacing grid, respects reduced motion
 */
export function SheetShell({
  isOpen,
  onClose,
  title,
  subtitle,
  fullHeight = false,
  doneLabel = "Close",
  showFooter = false,
  dir = "ltr",
  zIndexClass = "z-40",
  children,
}: SheetShellProps) {
  const { settings } = useSettings();
  const reduced = settings.reducedMotion;
  const dialogRef = useRef<HTMLElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const raf = window.requestAnimationFrame(() => {
      if (dialogRef.current && !dialogRef.current.contains(document.activeElement)) {
        dialogRef.current.focus({ preventScroll: true });
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }

      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) {
          e.preventDefault();
          dialogRef.current.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || active === dialogRef.current) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", handleKeyDown);
      if (previousFocusRef.current && previousFocusRef.current.isConnected) {
        previousFocusRef.current.focus({ preventScroll: true });
      }
    };
  }, [isOpen, onClose]);

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 500) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className={`absolute inset-0 ${zIndexClass} flex flex-col justify-end`}>
          {/* Scrim Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-[var(--overlay)]"
          />

          {/* Bottom Sheet Surface */}
          <motion.section
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            drag={reduced ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.45 }}
            onDragEnd={handleDragEnd}
            initial={reduced ? { opacity: 0 } : { y: "100%" }}
            animate={reduced ? { opacity: 1 } : { y: 0 }}
            exit={reduced ? { opacity: 0 } : { y: "100%" }}
            transition={
              reduced
                ? { duration: 0.1 }
                : { type: "spring", damping: 34, stiffness: 360 }
            }
            className={`relative z-10 flex flex-col rounded-t-3xl border-t border-[var(--hairline)] bg-[var(--surface-elevated)] text-[var(--text)] overflow-hidden focus:outline-none ${
              fullHeight ? "h-[92%]" : "max-h-[84%]"
            }`}
          >
            {/* Handle + Header (44px close target) */}
            <div className="shrink-0 px-4 pt-2 pb-3 border-b border-[var(--hairline)] select-none">
              <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-[var(--handle)]" />
              <div
                dir={dir}
                className="flex items-center justify-between gap-2 overflow-visible"
              >
                <div className="min-w-0 flex-1 overflow-visible">
                  <h2
                    className={
                      dir === "rtl"
                        ? "urdu-nastaliq text-[18px] font-semibold text-[var(--text)]"
                        : "text-[16px] font-semibold text-[var(--text)] truncate"
                    }
                  >
                    {title}
                  </h2>
                  {subtitle && (
                    <p
                      className={`mt-0.5 ${
                        dir === "rtl"
                          ? "urdu-nastaliq text-[12.5px] text-[var(--muted)]"
                          : "text-[12px] leading-snug text-[var(--muted)]"
                      }`}
                    >
                      {subtitle}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label={doneLabel}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div
              className={`flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 ${
                showFooter ? "" : "pb-[max(1.5rem,env(safe-area-inset-bottom))]"
              }`}
            >
              {children}
            </div>

            {/* Optional Footer */}
            {showFooter && (
              <div
                dir="ltr"
                className="shrink-0 border-t border-[var(--hairline)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[var(--surface-elevated)]"
              >
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full min-h-[44px] rounded-xl bg-[var(--surface)] hover:opacity-90 text-[14px] font-medium text-[var(--text)] transition-opacity"
                >
                  {doneLabel}
                </button>
              </div>
            )}
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}
