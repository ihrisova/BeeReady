"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { PinterestSearch, StepIdeas } from "@/components/inspiration/Ideas";
import { activitiesFor, OCCASIONS } from "@/lib/activities";
import { useApp, useNow } from "@/lib/store";
import { MIN } from "@/lib/time";
import type { ActivityKind, Occasion } from "@/lib/types";

const TIMES = [
  { m: 5, label: "5 min" },
  { m: 15, label: "15 min" },
  { m: 30, label: "30 min+" },
];

/** Steps where pictures help. Order = how they appear on the page. */
const VISUAL: ActivityKind[] = ["outfit", "makeup", "hair", "nails", "skincare"];

export default function Inspiration() {
  const { profile } = useApp();
  const now = useNow();
  // Reads the clock, so render only on the client once the store is ready.
  if (!profile || !now) return null;
  return <InspirationView now={now} />;
}

function InspirationView({ now }: { now: number }) {
  const { events, profile } = useApp();
  const next = events.find((e) => e.at > now);
  const [minutes, setMinutes] = useState(15);
  const [occasion, setOccasion] = useState<Occasion>(next?.occasion ?? profile?.prepFor.find((o) => o !== "work" && o !== "gym") ?? "dinner");
  const until = next ? Math.round((next.at - now) / MIN) : null;

  // Predict for the visual steps this person actually does for this occasion.
  const steps = activitiesFor(occasion, profile).filter((a) => VISUAL.includes(a.kind));
  const kinds = VISUAL.filter((k) => steps.some((s) => s.kind === k));
  const shown = kinds.length ? kinds : (["outfit"] as ActivityKind[]);
  const eventTitle = next?.occasion === occasion ? next.title : OCCASIONS[occasion].label;

  return (
    <div className="mx-auto max-w-[1000px]">
      <p className="eyebrow">Inspiration</p>
      <h1 className="display mt-3 text-[44px] leading-[1] sm:text-[60px]">
        Find the look,
        <br />
        <span className="italic">keep the time.</span>
      </h1>
      <p className="mt-4 max-w-[34rem] text-[17px] text-ink-2">
        {next && until !== null && until < 24 * 60
          ? `${next.title} is in ${until > 90 ? `${Math.round(until / 60)} hours` : `${until} minutes`}. Pip picked ideas that fit the time you've got.`
          : "Pip predicts what to search for from the occasion, your style and the time you've got."}
      </p>

      <div className="mt-6">
        <PinterestSearch />
      </div>

      <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2">
          <span className="text-[14px] text-ink-3">Time</span>
          <div className="flex rounded-full border border-line-strong bg-card p-1">
            {TIMES.map((t) => (
              <button key={t.m} onClick={() => setMinutes(t.m)} aria-pressed={minutes === t.m} className={`relative h-9 rounded-full px-3.5 text-[14px] font-medium ${minutes === t.m ? "text-on-honey" : "text-ink-2"}`}>
                {minutes === t.m && <motion.span layoutId="time-pill" className="absolute inset-0 rounded-full border border-ink bg-honey" transition={{ type: "spring", stiffness: 500, damping: 34 }} />}
                <span className="relative">{t.label}</span>
              </button>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-[14px] text-ink-3">
          For
          <select value={occasion} onChange={(e) => setOccasion(e.target.value as Occasion)} className="h-11 rounded-full border border-line-strong bg-card px-4 text-[14px] font-medium text-ink focus:outline-none focus:ring-4 focus:ring-honey-soft">
            {(Object.keys(OCCASIONS) as Occasion[]).map((o) => (
              <option key={o} value={o}>
                {OCCASIONS[o].label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-8 space-y-12">
        {shown.map((k) => {
          const step = steps.find((s) => s.kind === k);
          return (
            <StepIdeas
              key={`${k}-${occasion}-${minutes}`}
              input={{ kind: k, label: step?.label ?? k, occasion, eventTitle, minutes: Math.min(minutes, step?.minutes ?? minutes) }}
            />
          );
        })}
      </div>

      <p className="mt-14 text-[13px] text-ink-4">Results come from Pinterest&apos;s official API and open on pinterest.com. BeeReady doesn&apos;t access your Pinterest account.</p>
    </div>
  );
}
