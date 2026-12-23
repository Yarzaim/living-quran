"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { useSettings } from "@/context/SettingsContext";

interface SheetShellProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  fullHeight?: boolean;
  doneLabel?: string;
  dir?: "ltr" | "rtl";
  zIndexClass?: string;
  children: ReactNode;
}

/**
 * Reusable thumb-first bottom-anchored glass sheet:
 * - Uniform full-screen backdrop-blur-md overlay
 * - Top drag handle with Framer Motion swipe-down dismissal
 * - Escape key dismissal + basic focus management (focus dialog on open, restore on close)
 * - Thumb-reachable bottom Done/Close bar
 */
export function SheetShell({
  isOpen,
  onClose,
  title,
  subtitle,
  fullHeight = false,
  doneLabel = "Done",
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

    // Focus dialog container cleanly after mount without fighting autoFocus inputs
    const raf = window.requestAnimationFrame(() => {
      if (
        dialogRef.current &&
        !dialogRef.current.contains(document.activeElement)
      ) {
        dialogRef.current.focus({ preventScroll: true });
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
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
          {/* Uniform Full-Screen Backdrop Blur + Dim */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.22 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/50 backdrop-blur-md"
          />

          {/* Bottom-Anchored Frosted Sheet */}
          <motion.section
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            drag={reduced ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.5 }}
            onDragEnd={handleDragEnd}
            initial={reduced ? { opacity: 0 } : { y: "100%" }}
            animate={reduced ? { opacity: 1 } : { y: 0 }}
            exit={reduced ? { opacity: 0 } : { y: "100%" }}
            transition={
              reduced
                ? { duration: 0.12 }
                : { type: "spring", damping: 32, stiffness: 320 }
            }
            className={`relative z-10 flex flex-col rounded-t-[30px] border-t border-[var(--hairline)] bg-[var(--surface-sheet)] backdrop-blur-2xl shadow-[0_-18px_60px_rgba(0,0,0,0.72)] overflow-hidden focus:outline-none ${
              fullHeight ? "h-[92%]" : "max-h-[84%]"
            }`}
          >
            {/* Swipe Handle + Clean Header */}
            <div className="shrink-0 px-6 pt-3 pb-3.5 border-b border-[var(--hairline)] select-none">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--handle)]" />
              <div dir={dir} className="overflow-visible">
                <h2
                  className={
                    dir === "rtl"
                      ? "urdu-nastaliq text-[18px] font-semibold text-[#F8F3E8]"
                      : "text-[16px] font-semibold tracking-[-0.015em] text-[#F8F3E8]"
                  }
                >
                  {title}
                </h2>
                {subtitle && (
                  <p
                    className={`mt-0.5 truncate ${
                      dir === "rtl"
                        ? "urdu-nastaliq text-[12.5px] text-white/68"
                        : "text-[11.5px] text-white/62"
                    }`}
                  >
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-6 py-4">
              {children}
            </div>

            {/* Thumb-Reachable Bottom Done / Close Bar with Subtle Top Scroll-Fade Lip */}
            <div
              dir="ltr"
              className="relative shrink-0 border-t border-[var(--hairline)] px-5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[var(--surface-elevated)] backdrop-blur-xl"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 -top-6 h-6"
                style={{
                  background: "linear-gradient(to top, var(--surface-sheet) 0%, transparent 100%)",
                }}
              />
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[48px] rounded-2xl bg-white/[0.06] hover:bg-white/[0.11] active:scale-[0.99] text-[13.5px] font-medium text-[#F5EFE2] transition-all"
              >
                {doneLabel}
              </button>
            </div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}
