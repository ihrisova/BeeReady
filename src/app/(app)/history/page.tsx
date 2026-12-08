"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown } from "lucide-react";
import { KIND } from "@/lib/activities";
import { learnedEstimates, predictionAccuracy, type LearnedEstimate } from "@/lib/scheduler";
import { useApp, useNow } from "@/lib/store";
import { relativeDay } from "@/lib/time";
import type { ActivityKind, HistoryEntry } from "@/lib/types";
import { MemoryCard } from "@/components/memory/MemoryCard";

export default function History() {
  const { history, memories } = useApp();
  const now = useNow();
  const [detail, setDetail] = useState(false);
  if (!now) return null;

  const sorted = [...history].sort((a, b) => b.date - a.date);
  const recent = sorted.slice(0, 8);
  const onTime = recent.filter((h) => h.marginMinutes >= 0).length;
  const estimates = learnedEstimates(history);
  const delayed = estimates.filter((e) => e.drift >= 2).slice(0, 2);
  const chrono = [...history].sort((a, b) => a.date - b.date);
  const half = Math.floor(chrono.length / 2);
  const accEarly = predictionAccuracy(chrono.slice(0, half));
  const accLate = predictionAccuracy(chrono.slice(half));
  const accAll = predictionAccuracy(history);
  const avgMargin = recent.length ? recent.reduce((s, h) => s + h.marginMinutes, 0) / recent.length : 0;
  const hasSample = history.some((h) => h.sample);

  if (!history.length) {
    return (
      <div className="mx-auto max-w-[760px] pt-10">
        <h1 className="display text-[48px] leading-none">Историята ти започва тук.</h1>
        <p className="mt-4 text-[17px] text-ink-2">Завърши една рутина и ще ти покажа колко време наистина отнемат нещата — и ще планирам все по-добре за теб.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[900px]">
      <p className="eyebrow">История и изводи</p>
      <h1 className="display mt-3 text-[44px] leading-[1] sm:text-[58px]">
        Навреме <span className="italic">{onTime}</span> от последните {recent.length} пъти.
      </h1>
      <p className="mt-4 max-w-[34rem] text-[17px] leading-relaxed text-ink-2">
        {avgMargin >= 0 ? `Обикновено излизаш с около ${Math.round(avgMargin)} мин резерва.` : `Средно излизаш с около ${Math.round(-avgMargin)} мин закъснение.`}{" "}
        {accLate > accEarly ? `И преценките ми стават по-точни — ${Math.round(accLate * 100)}% вече са близо, при ${Math.round(accEarly * 100)}% преди.` : `${Math.round(accAll * 100)}% от преценките ми са точни до няколко минути.`}
      </p>
      {hasSample && (
        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-honey-soft/60 px-3 py-1 text-[12.5px] font-medium text-amber-ink">
          Включва примерни две седмици — истинските рутини ги заменят с времето.
        </p>
      )}

      {/* Какво обикновено отнема повече */}
      {delayed.length > 0 && (
        <section className="mt-14">
          <h2 className="eyebrow mb-4">Какво обикновено отнема повече</h2>
          <div className="grid gap-6 sm:grid-cols-2">
            {delayed.map((e) => (
              <div key={e.kind}>
                <p className="tabular text-[64px] font-extralight leading-none tracking-tight">
                  +{Math.round(e.drift)}
                  <span className="ml-1 text-[18px] font-medium text-ink-3">мин</span>
                </p>
                <p className="mt-2 text-[16px] text-ink-2">
                  <b className="font-semibold text-ink">{e.label}</b> takes about {e.actual} min — you tend to plan {e.planned}. I now plan for {e.actual}.
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Planned vs actual, per activity */}
      <section className="mt-14">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="eyebrow">Планирано срещу реално</h2>
          <span className="flex items-center gap-3 text-[12px] text-ink-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full border-2 border-ink-3" /> планирано
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-ink" /> реално
            </span>
          </span>
        </div>
        <DriftChart estimates={estimates} />
      </section>

      {/* Progressive disclosure */}
      <section className="mt-10">
        <button onClick={() => setDetail((d) => !d)} aria-expanded={detail} className="inline-flex items-center gap-2 text-[14px] font-semibold text-ink-2 hover:text-ink">
          {detail ? "Скрий числата" : "Покажи числата"}
          <motion.span animate={{ rotate: detail ? 180 : 0 }}>
            <ChevronDown className="size-4" />
          </motion.span>
        </button>
        <AnimatePresence initial={false}>
          {detail && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-4">
                <Stat label="Точност на прогнозите" value={`${Math.round(accAll * 100)}%`} hint="в рамките на ±20% или 2 мин" />
                <Stat label="Среден резерв" value={`${avgMargin >= 0 ? "+" : "−"}${Math.abs(avgMargin).toFixed(1)} мин`} hint="последните 8 рутини" />
                <Stat label="Промени в плана" value={String(history.reduce((s, h) => s + h.adjustments, 0))} hint="промени на живо от Биби" />
                <Stat label="Проследени стъпки" value={String(history.reduce((s, h) => s + h.activities.length, 0))} hint={`${history.length} рутини`} />
              </dl>
              <table className="mt-8 w-full text-left text-[14px]">
                <thead className="text-[11px] uppercase tracking-[0.12em] text-ink-3">
                  <tr>
                    <th className="pb-2 font-semibold">Стъпка</th>
                    <th className="pb-2 text-right font-semibold">Планирано</th>
                    <th className="pb-2 text-right font-semibold">Реално</th>
                    <th className="pb-2 text-right font-semibold">Диапазон</th>
                    <th className="pb-2 text-right font-semibold">Проби</th>
                  </tr>
                </thead>
                <tbody className="tabular divide-y divide-line">
                  {estimates.map((e) => (
                    <tr key={e.kind}>
                      <td className="py-2">{e.label}</td>
                      <td className="py-2 text-right text-ink-2">{e.planned}m</td>
                      <td className="py-2 text-right font-semibold">{e.actual}m</td>
                      <td className="py-2 text-right text-ink-3">
                        {e.spread[0]}–{e.spread[1]}m
                      </td>
                      <td className="py-2 text-right text-ink-3">{e.samples}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Timeline of routines */}
      <section className="mt-16">
        <h2 className="eyebrow mb-6">Предишни рутини</h2>
        <ol className="relative ml-2 border-l border-line-strong">
          {sorted.map((h, i) => (
            <RoutineEntry key={h.id} h={h} now={now} index={i} />
          ))}
        </ol>
      </section>

      {/* Learned preferences */}
      {memories.length > 0 && (
        <section className="mt-16">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="eyebrow">Какво научих за теб</h2>
            <Link href="/profile" className="text-[13px] font-semibold text-ink-2 hover:text-ink">
              Управлявай спомените
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {memories.slice(0, 4).map((m) => (
              <MemoryCard key={m.id} memory={m} compact />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div>
      <dt className="text-[12px] text-ink-3">{label}</dt>
      <dd className="tabular mt-1 text-[32px] font-light leading-none">{value}</dd>
      <dd className="mt-1 text-[12px] text-ink-4">{hint}</dd>
    </div>
  );
}

function DriftChart({ estimates }: { estimates: LearnedEstimate[] }) {
  const max = Math.max(10, ...estimates.flatMap((e) => [e.planned, e.actual, e.spread[1]])) * 1.1;
  const pct = (v: number) => `${(v / max) * 100}%`;
  return (
    <ul className="space-y-4">
      {estimates.map((e, i) => {
        const color = KIND[e.kind as ActivityKind]?.color ?? "var(--honey)";
        const lo = Math.min(e.planned, e.actual);
        const hi = Math.max(e.planned, e.actual);
        return (
          <li key={e.kind} className="grid grid-cols-[6.5rem_1fr_3.5rem] items-center gap-4">
            <span className="truncate text-[14px] text-ink-2">{e.label}</span>
            <span className="relative h-6">
              <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
              {/* typical range */}
              <span className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full opacity-40" style={{ left: pct(e.spread[0]), width: `calc(${pct(e.spread[1])} - ${pct(e.spread[0])})`, background: color }} />
              <motion.span
                className="absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full"
                style={{ left: pct(lo), background: e.drift > 0 ? "var(--clay)" : "var(--sage)" }}
                initial={{ width: 0 }}
                whileInView={{ width: `calc(${pct(hi)} - ${pct(lo)})` }}
                viewport={{ once: true }}
                transition={{ delay: 0.1 + i * 0.06, type: "spring", stiffness: 90, damping: 18 }}
              />
              <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink-3 bg-paper" style={{ left: pct(e.planned) }} />
              <motion.span
                className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-2 ring-paper"
                initial={{ left: pct(e.planned) }}
                whileInView={{ left: pct(e.actual) }}
                viewport={{ once: true }}
                transition={{ delay: 0.1 + i * 0.06, type: "spring", stiffness: 90, damping: 18 }}
              />
            </span>
            <span className={`tabular text-right text-[14px] font-semibold ${e.drift > 1 ? "text-clay-ink" : e.drift < -1 ? "text-sage-ink" : "text-ink-3"}`}>
              {Math.round(e.drift) > 0 ? "+" : Math.round(e.drift) < 0 ? "−" : "±"}
              {Math.abs(Math.round(e.drift))}m
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function RoutineEntry({ h, now, index }: { h: HistoryEntry; now: number; index: number }) {
  const [open, setOpen] = useState(false);
  const planned = h.activities.reduce((s, a) => s + a.planned, 0);
  const actual = h.activities.reduce((s, a) => s + a.actual, 0);
  const max = Math.max(planned, actual);
  const early = h.marginMinutes >= 0;
  return (
    <motion.li initial={{ opacity: 0, x: -8 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: Math.min(index, 6) * 0.04 }} className="relative pb-8 pl-7">
      <span className={`absolute -left-[7px] top-1.5 size-3.5 rounded-full ring-4 ring-paper ${early ? "bg-sage" : "bg-clay"}`} />
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="w-full text-left">
        <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span>
            <span className="text-[13px] text-ink-3">
              {relativeDay(h.date, now)} · {new Date(h.date).toLocaleDateString("bg-BG", { day: "numeric", month: "short" })}
            </span>
            <span className="block text-[18px] font-semibold">{h.title}</span>
          </span>
          <span className={`tabular text-[14px] font-semibold ${early ? "text-sage-ink" : "text-clay-ink"}`}>
            {early ? `${h.marginMinutes} min early` : `${-h.marginMinutes} min late`}
            {h.adjustments > 0 && <span className="ml-2 font-normal text-ink-3">· {h.adjustments} adjustment{h.adjustments > 1 ? "s" : ""}</span>}
          </span>
        </span>
        <span className="mt-3 block space-y-1.5">
          <span className="flex h-2 gap-[2px]" style={{ width: `${(planned / max) * 100}%` }} title="Планирано">
            {h.activities.map((a, i) => (
              <span key={i} className="rounded-full opacity-45" style={{ flex: a.planned, background: KIND[a.kind].color }} />
            ))}
          </span>
          <span className="flex h-2 gap-[2px]" style={{ width: `${(actual / max) * 100}%` }} title="Реално">
            {h.activities.map((a, i) => (
              <span key={i} className="rounded-full" style={{ flex: a.actual, background: KIND[a.kind].color }} />
            ))}
          </span>
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="tabular mt-3 overflow-hidden text-[14px]">
            {h.activities.map((a, i) => (
              <li key={i} className="flex justify-between py-1 text-ink-2">
                <span>{a.label}</span>
                <span>
                  {a.planned}m planned → <b className={a.actual > a.planned ? "text-clay-ink" : "text-ink"}>{a.actual}m</b>
                </span>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </motion.li>
  );
}
