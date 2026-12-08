"use client";

import { motion } from "motion/react";
import { tr } from "@/lib/i18n";
import type { ScheduleChange } from "@/lib/types";

/** Before → after for every step a change touched, so the "why" is visible at a glance. */
export function ScheduleComparison({ change }: { change: ScheduleChange }) {
  const max = Math.max(...change.deltas.flatMap((d) => [d.from, d.to]), 1);
  return (
    <div>
      <p className="text-[15px] font-semibold text-ink">{change.summary}</p>
      <p className="mt-0.5 text-[13.5px] leading-snug text-ink-2">{change.reason}</p>
      <ul className="mt-3 space-y-2.5">
        {change.deltas.map((d, i) => {
          const diff = d.to - d.from;
          return (
            <li key={`${d.activityId}-${i}`} className="grid grid-cols-[5.5rem_1fr_3.2rem] items-center gap-3">
              <span className="truncate text-[13px] text-ink-2">{d.label}</span>
              <span className="relative h-2.5 rounded-full bg-ink/[0.06]">
                <span className="absolute inset-y-0 left-0 rounded-full border border-dashed border-ink/25" style={{ width: `${(d.from / max) * 100}%` }} />
                <motion.span
                  className="absolute inset-y-0 left-0 rounded-full"
                  style={{ background: diff < 0 ? "var(--honey)" : "var(--clay)" }}
                  initial={{ width: `${(d.from / max) * 100}%` }}
                  animate={{ width: `${(d.to / max) * 100}%` }}
                  transition={{ type: "spring", stiffness: 120, damping: 20, delay: 0.15 + i * 0.08 }}
                />
              </span>
              <span className={`tabular text-right text-[13px] font-semibold ${diff < 0 ? "text-amber-ink" : "text-clay-ink"}`}>
                {d.to === 0 ? tr("пропусни", "skip") : `${diff > 0 ? "+" : "−"}${Math.abs(diff)} ${tr("мин", "min")}`}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
