"use client";

import { motion } from "motion/react";
import { Check, Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { tr } from "@/lib/i18n";

/** Selectable pill used for choices. Selected state fills with honey wax, not a checkbox. */
export function ChoicePill({ selected, onClick, children, icon }: { selected: boolean; onClick: () => void; children: ReactNode; icon?: ReactNode }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      whileTap={{ scale: 0.95 }}
      transition={{ type: "spring", stiffness: 500, damping: 28 }}
      className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-[15px] transition-colors duration-200 ${
        selected ? "bg-ink text-paper shadow-2" : "text-ink-2 ring-1 ring-inset ring-line-strong hover:bg-ink/[0.04] hover:text-ink"
      }`}
    >
      {icon && <span className={selected ? "text-honey-2" : "text-ink-3"}>{icon}</span>}
      {children}
      {selected && (
        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="-mr-1">
          <Check className="size-4 text-honey-2" />
        </motion.span>
      )}
    </motion.button>
  );
}

/** A larger single-choice option with a description line. */
export function ChoiceRow({ selected, onClick, title, detail, aside }: { selected: boolean; onClick: () => void; title: string; detail?: string; aside?: ReactNode }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      whileTap={{ scale: 0.985 }}
      className={`group relative flex w-full items-center gap-4 rounded-[26px] px-5 py-4 text-left transition-colors duration-200 ${
        selected ? "bg-paper shadow-2 ring-2 ring-honey dark:bg-paper-3" : "ring-1 ring-inset ring-line hover:bg-ink/[0.03]"
      }`}
    >
      <span className={`flex size-5 shrink-0 items-center justify-center rounded-full ring-1 ${selected ? "bg-honey ring-honey-deep" : "ring-line-strong"}`}>
        {selected && <span className="size-2 rounded-full bg-on-honey" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold text-ink">{title}</span>
        {detail && <span className="mt-0.5 block text-[14px] text-ink-3">{detail}</span>}
      </span>
      {aside}
    </motion.button>
  );
}

export function MinuteStepper({ value, onChange, min = 1, max = 120, step = 1, label, compact = false }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; label: string; compact?: boolean }) {
  const btn = compact ? "size-8" : "size-9";
  return (
    <div className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-ink/[0.05] p-1" role="group" aria-label={`${label} duration`}>
      <button type="button" aria-label={tr(`По-малко време за ${label}`, `Less time for ${label}`)} onClick={() => onChange(Math.max(min, value - step))} className={`flex ${btn} items-center justify-center rounded-full text-ink-2 transition hover:bg-paper hover:text-ink`}>
        <Minus className="size-4" />
      </button>
      <motion.span key={value} initial={{ y: -6, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }} className={`tabular text-center font-semibold ${compact ? "w-[3.4rem] text-[14px]" : "w-[4.2rem] text-[15px]"}`} aria-live="polite">
        {value}
        {compact ? tr(" м", " m") : tr(" мин", " min")}
      </motion.span>
      <button type="button" aria-label={tr(`Повече време за ${label}`, `More time for ${label}`)} onClick={() => onChange(Math.min(max, value + step))} className={`flex ${btn} items-center justify-center rounded-full text-ink-2 transition hover:bg-paper hover:text-ink`}>
        <Plus className="size-4" />
      </button>
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors duration-300 ${checked ? "bg-honey" : "bg-ink/15"}`}
    >
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 600, damping: 32 }}
        className={`absolute top-1 size-6 rounded-full bg-white shadow-1 ${checked ? "right-1" : "left-1"}`}
      />
    </button>
  );
}

/** The honeycomb progress — the one place cells line up in a row. */
export function CellProgress({ total, current }: { total: number; current: number }) {
  return (
    <div className="flex items-center gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={current + 1} aria-label={tr("Напредък на настройката", "Setup progress")}>
      {Array.from({ length: total }, (_, i) => (
        <svg key={i} width="14" height="16" viewBox="0 0 14 16" aria-hidden>
          <motion.path
            d="M7 1.2 12.6 4.4v7.2L7 14.8 1.4 11.6V4.4Z"
            initial={false}
            animate={{ fill: i <= current ? "var(--honey)" : "rgba(0,0,0,0)", stroke: i <= current ? "var(--honey-deep)" : "var(--line-strong)" }}
            strokeWidth="1.2"
            strokeLinejoin="round"
            transition={{ duration: 0.35, delay: i === current ? 0.1 : 0 }}
          />
        </svg>
      ))}
    </div>
  );
}
