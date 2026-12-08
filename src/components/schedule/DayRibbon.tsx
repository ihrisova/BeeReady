"use client";

import { motion } from "motion/react";
import { clockParts, MIN } from "@/lib/time";
import { tr } from "@/lib/i18n";

export interface RibbonItem {
  id: string;
  title: string;
  startAt: number;
  leaveAt: number;
  eventAt: number;
}

/**
 * The next twelve hours as a single ribbon of light: getting-ready windows
 * glow honey, travel is hatched, and the event itself is a pin.
 */
export function DayRibbon({ now, items, hours = 12 }: { now: number; items: RibbonItem[]; hours?: number }) {
  const span = hours * 60 * MIN;
  const x = (t: number) => `${Math.max(0, Math.min(1, (t - now) / span)) * 100}%`;
  const w = (a: number, b: number) => `${Math.max(0, (Math.min(b, now + span) - Math.max(a, now)) / span) * 100}%`;
  const ticks = Array.from({ length: hours / 3 + 1 }, (_, i) => {
    const d = new Date(now + i * 3 * 60 * MIN);
    d.setMinutes(0, 0, 0);
    return d.getTime() + (i === 0 ? 0 : 0);
  }).filter((t) => t >= now && t <= now + span);

  return (
    <div className="relative pt-7" aria-label={tr("Следващите ти 12 часа", "Your next 12 hours")}>
      <div className="relative h-11 overflow-hidden rounded-full bg-ink/[0.045] ring-1 ring-inset ring-line">
        {items.map((it, i) => (
          <div key={it.id}>
            <motion.div
              className="absolute inset-y-1.5 rounded-full"
              style={{ left: x(it.startAt), background: "linear-gradient(90deg, var(--honey-soft), var(--honey-2))", boxShadow: "inset 0 1px 0 rgb(255 255 255 / .7)" }}
              initial={{ width: 0 }}
              animate={{ width: w(it.startAt, it.leaveAt) }}
              transition={{ type: "spring", stiffness: 80, damping: 20, delay: 0.2 + i * 0.1 }}
            />
            <div
              className="absolute inset-y-3 rounded-full opacity-60"
              style={{
                left: x(it.leaveAt),
                width: w(it.leaveAt, it.eventAt),
                backgroundImage: "repeating-linear-gradient(135deg, var(--ink-4) 0 2px, transparent 2px 6px)",
              }}
            />
          </div>
        ))}
        {/* now */}
        <span className="absolute inset-y-0 left-0 w-[3px] bg-ink" />
      </div>
      {items.map((it) => (
        <div key={`${it.id}-pin`} className="absolute top-0 -translate-x-1/2 text-center" style={{ left: x(it.eventAt) }}>
          <span className="block whitespace-nowrap text-[11px] font-semibold text-ink-2">{it.title}</span>
          <span className="mx-auto mt-1 block h-[52px] w-px bg-ink/40" />
        </div>
      ))}
      <div className="tabular relative mt-2 h-4 text-[11px] text-ink-3">
        <span className="absolute left-0 font-semibold text-ink">{tr("Сега", "Now")}</span>
        {ticks.map((t) => {
          const p = clockParts(t);
          return (
            <span key={t} className="absolute -translate-x-1/2" style={{ left: x(t) }}>
              {p.time.replace(":00", "")}
              {p.period}
            </span>
          );
        })}
      </div>
    </div>
  );
}
