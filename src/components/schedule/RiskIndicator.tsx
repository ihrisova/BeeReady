"use client";

import { motion } from "motion/react";
import type { RiskLevel } from "@/lib/types";
import { tr } from "@/lib/i18n";

const COPY = (): Record<RiskLevel, { label: string; color: string; ink: string }> => ({
  calm: { label: tr("В график", "On schedule"), color: "var(--sage)", ink: "var(--sage-ink)" },
  tight: { label: tr("На косъм", "Tight"), color: "var(--honey)", ink: "var(--amber-ink)" },
  late: { label: tr("Закъсняваш", "Running late"), color: "var(--clay)", ink: "var(--clay-ink)" },
});

/**
 * Lateness risk as a calm "slack gauge": the fill is how much breathing room
 * is left before you need to leave. No flashing, no red alarms.
 */
export function RiskIndicator({ level, slackMinutes, size = "md", note }: { level: RiskLevel; slackMinutes: number; size?: "sm" | "md" | "lg"; note?: string }) {
  const c = COPY()[level];
  const fill = Math.max(0.06, Math.min(1, (slackMinutes + 5) / 25));
  const big = size === "lg";
  return (
    <div className="flex items-center gap-3" role="status" aria-live="polite">
      <span className={`relative inline-flex ${big ? "h-3 w-24" : "h-2 w-16"} overflow-hidden rounded-full bg-ink/[0.08]`}>
        <motion.span
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ background: c.color }}
          animate={{ width: `${fill * 100}%` }}
          transition={{ type: "spring", stiffness: 80, damping: 18 }}
        />
      </span>
      <span className={`${big ? "text-[17px]" : "text-[14px]"} font-semibold`} style={{ color: c.ink }}>
        {c.label}
      </span>
      <span className={`tabular ${big ? "text-[16px]" : "text-[13px]"} text-ink-3`}>
        {note ?? (slackMinutes >= 0 ? `${Math.round(slackMinutes)} min spare` : `${Math.round(-slackMinutes)} min over`)}
      </span>
    </div>
  );
}

export const riskCopy = () => COPY();
