"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { ChevronRight } from "lucide-react";

/**
 * Shared token-only UI primitives (Phase 1):
 * - 8px spacing grid, 44px minimum touch targets
 * - Gold (--accent) strictly for primary actions and active selections
 * - Zero hardcoded hex colors, zero attribute-selector hacks
 */

interface PrimaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
}

export function PrimaryButton({
  children,
  className = "",
  ...rest
}: PrimaryButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-[14px] font-semibold text-[var(--accent-ink)] transition-opacity hover:opacity-90 active:opacity-85 disabled:opacity-45 ${className}`}
    >
      {children}
    </button>
  );
}

interface SecondaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
}

export function SecondaryButton({
  children,
  className = "",
  ...rest
}: SecondaryButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-4 text-[14px] font-medium text-[var(--text)] transition-colors hover:border-[var(--accent-border)] disabled:opacity-45 ${className}`}
    >
      {children}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  children: ReactNode;
}

export function IconButton({
  label,
  active = false,
  children,
  className = "",
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      {...rest}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-40 ${
        active
          ? "bg-[var(--accent-soft)] text-[var(--accent)]"
          : "text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)]"
      } ${className}`}
    >
      {children}
    </button>
  );
}

interface ListRowProps {
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  showChevron?: boolean;
  disabled?: boolean;
  dir?: "ltr" | "rtl";
  onClick?: () => void;
  className?: string;
}

export function ListRow({
  title,
  subtitle,
  trailing,
  showChevron = true,
  disabled = false,
  dir = "ltr",
  onClick,
  className = "",
}: ListRowProps) {
  const isRtl = dir === "rtl";
  return (
    <button
      type="button"
      dir={dir}
      disabled={disabled}
      onClick={onClick}
      className={`w-full min-h-[52px] flex items-center justify-between gap-3 py-3 text-left transition-opacity disabled:opacity-45 disabled:cursor-not-allowed hover:opacity-85 ${className}`}
    >
      <div className={`min-w-0 flex-1 ${isRtl ? "text-right" : "text-left"}`}>
        <div className="text-[15px] font-medium text-[var(--text)]">{title}</div>
        {subtitle && (
          <div className="mt-0.5 text-[13px] text-[var(--muted)]">{subtitle}</div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {trailing}
        {showChevron && (
          <ChevronRight
            className={`w-4 h-4 text-[var(--muted)] shrink-0 ${isRtl ? "rotate-180" : ""}`}
          />
        )}
      </div>
    </button>
  );
}

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  isUrdu?: boolean;
}

interface SegmentedControlProps<T extends string> {
  ariaLabel: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      dir="ltr"
      className="flex items-center gap-1 rounded-xl bg-[var(--surface)] p-1 border border-[var(--hairline)]"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={`flex-1 min-h-[36px] rounded-lg px-2 text-center font-medium transition-colors overflow-visible ${
              active
                ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            } ${opt.isUrdu ? "font-urdu text-[14px] leading-[1.6]" : "text-[13px]"}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface SectionHeadingProps {
  children: ReactNode;
  dir?: "ltr" | "rtl";
  className?: string;
}

export function SectionHeading({
  children,
  dir = "ltr",
  className = "",
}: SectionHeadingProps) {
  return (
    <h2
      dir={dir}
      className={`text-[13px] font-medium text-[var(--muted)] ${
        dir === "rtl" ? "urdu-nastaliq text-[14px]" : ""
      } ${className}`}
    >
      {children}
    </h2>
  );
}
