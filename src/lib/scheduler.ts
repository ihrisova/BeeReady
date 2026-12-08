import type {
  ActiveSession,
  ActivityTemplate,
  HistoryEntry,
  Occasion,
  PlanOption,
  RiskLevel,
  ScheduleChange,
  ScheduleDelta,
  SessionActivity,
} from "./types";
import { MIN, uid } from "./time";
import { tr } from "./i18n";

export function totalMinutes(acts: { minutes: number }[], buffer = 0): number {
  return acts.reduce((s, a) => s + a.minutes, 0) + buffer;
}

/** When to start getting ready so the user leaves on time. */
export function recommendedStart(eventAt: number, travelMinutes: number, acts: ActivityTemplate[], buffer: number): number {
  return eventAt - travelMinutes * MIN - totalMinutes(acts, buffer) * MIN;
}

/** Plan alternatives: Full (as you like it), Balanced, Express (compressed + optional items dropped). */
export function planOptions(acts: ActivityTemplate[], eventAt: number, travel: number, buffer: number): PlanOption[] {
  const full = acts.map((a) => ({ ...a }));
  const balanced = acts.map((a) => ({ ...a, minutes: Math.max(a.minMinutes, Math.round(a.minutes * 0.82)) }));
  const express = acts
    .filter((a) => !a.optional)
    .map((a) => ({ ...a, minutes: Math.max(a.minMinutes, Math.round(a.minutes * 0.6)) }));
  const mk = (id: string, name: string, blurb: string, list: ActivityTemplate[], buf: number): PlanOption => ({
    id,
    name,
    blurb,
    activities: list,
    bufferMinutes: buf,
    startAt: recommendedStart(eventAt, travel, list, buf),
  });
  return [
    mk("full", tr("Без бързане", "No rush"), tr("Всичко, с обичайното ти темпо.", "Everything, at your usual pace."), full, buffer),
    mk("balanced", tr("Балансирано", "Balanced"), tr("Малко по-стегнато, същите стъпки.", "A little tighter, same steps."), balanced, Math.max(5, Math.round(buffer * 0.7))),
    mk("express", tr("Експресно", "Express"), tr("Само най-важното. За когато времето е малко.", "Just the essentials. For when time is short."), express, 5),
  ];
}

export function toSessionActivities(acts: ActivityTemplate[]): SessionActivity[] {
  return acts.map((a, i) => ({ ...a, plannedMinutes: a.minutes, status: i === 0 ? "active" : "upcoming" }));
}

export function startSession(opts: {
  title: string;
  occasion: Occasion;
  eventAt: number;
  travelMinutes: number;
  activities: ActivityTemplate[];
  bufferMinutes: number;
  eventId?: string;
  now: number;
}): ActiveSession {
  const acts = toSessionActivities(opts.activities);
  if (acts[0]) acts[0].startedAt = opts.now;
  return {
    id: uid("ses"),
    eventId: opts.eventId,
    title: opts.title,
    occasion: opts.occasion,
    eventAt: opts.eventAt,
    leaveAt: opts.eventAt - opts.travelMinutes * MIN,
    startedAt: opts.now,
    bufferMinutes: opts.bufferMinutes,
    activities: acts,
    changes: [],
  };
}

export function activeIndex(s: ActiveSession): number {
  return s.activities.findIndex((a) => a.status === "active");
}

export interface Projection {
  finishAt: number;
  slackMinutes: number;
  risk: RiskLevel;
  /** Fraction of planned prep completed (0..1). */
  progress: number;
  currentElapsedMs: number;
  currentOverMs: number;
  remainingPrepMs: number;
}

export function project(s: ActiveSession, now: number): Projection {
  let remaining = 0;
  let currentElapsedMs = 0;
  let currentOverMs = 0;
  let doneMinutes = 0;
  let totalPlanned = 0;
  for (const a of s.activities) {
    if (a.status === "skipped") continue;
    totalPlanned += a.minutes;
    if (a.status === "done") {
      doneMinutes += a.minutes;
    } else if (a.status === "active") {
      currentElapsedMs = a.startedAt ? now - a.startedAt : 0;
      const plannedMs = a.minutes * MIN;
      // If running over, assume at least one more minute is needed.
      const left = Math.max(plannedMs - currentElapsedMs, currentElapsedMs > plannedMs ? MIN : 0);
      currentOverMs = Math.max(0, currentElapsedMs - plannedMs);
      remaining += left;
      doneMinutes += Math.min(a.minutes, currentElapsedMs / MIN);
    } else {
      remaining += a.minutes * MIN;
    }
  }
  const finishAt = now + remaining;
  const slackMinutes = (s.leaveAt - finishAt) / MIN;
  const risk: RiskLevel = slackMinutes >= Math.min(s.bufferMinutes, 5) ? "calm" : slackMinutes >= 0 ? "tight" : "late";
  return {
    finishAt,
    slackMinutes,
    risk,
    progress: totalPlanned ? Math.min(1, doneMinutes / totalPlanned) : 0,
    currentElapsedMs,
    currentOverMs,
    remainingPrepMs: remaining,
  };
}

/** Mark the active step done (recording real time) and start the next one. */
export function completeCurrent(s: ActiveSession, now: number): ActiveSession {
  const idx = activeIndex(s);
  if (idx < 0) return s;
  const activities = s.activities.map((a) => ({ ...a }));
  const cur = activities[idx];
  cur.status = "done";
  cur.completedAt = now;
  const nextIdx = activities.findIndex((a, i) => i > idx && a.status === "upcoming");
  if (nextIdx >= 0) {
    activities[nextIdx].status = "active";
    activities[nextIdx].startedAt = now;
  }
  const next: ActiveSession = { ...s, activities };
  if (nextIdx < 0) next.completedAt = now;
  return next;
}

export function skipActivity(s: ActiveSession, activityId: string, now: number): ActiveSession {
  const activities = s.activities.map((a) => ({ ...a }));
  const idx = activities.findIndex((a) => a.id === activityId);
  if (idx < 0) return s;
  const wasActive = activities[idx].status === "active";
  const from = activities[idx].minutes;
  activities[idx].status = "skipped";
  if (wasActive) {
    const nextIdx = activities.findIndex((a, i) => i > idx && a.status === "upcoming");
    if (nextIdx >= 0) {
      activities[nextIdx].status = "active";
      activities[nextIdx].startedAt = now;
    }
  }
  const change: ScheduleChange = {
    id: uid("chg"),
    at: now,
    summary: tr(`Пропуснато: ${activities[idx].label.toLowerCase()}`, `Skipped: ${activities[idx].label.toLowerCase()}`),
    reason: tr(`Това освобождава ${from} мин.`, `That frees up ${from} min.`),
    deltas: [{ activityId, label: activities[idx].label, from, to: 0 }],
  };
  const next = { ...s, activities, changes: [...s.changes, change] };
  if (!activities.some((a) => a.status === "active" || a.status === "upcoming")) next.completedAt = now;
  return next;
}

export function resizeActivity(s: ActiveSession, activityId: string, minutes: number, now: number, reason?: string): ActiveSession {
  const activities = s.activities.map((a) => ({ ...a }));
  const a = activities.find((x) => x.id === activityId);
  if (!a) return s;
  const from = a.minutes;
  a.minutes = Math.max(1, Math.round(minutes));
  const change: ScheduleChange = {
    id: uid("chg"),
    at: now,
    summary: tr(`${a.label} ${a.minutes > from ? "+" : "−"}${Math.abs(a.minutes - from)} мин`, `${a.label} ${a.minutes > from ? "+" : "−"}${Math.abs(a.minutes - from)} min`),
    reason: reason ?? (a.minutes > from ? tr("Поиска повече време.", "You asked for more time.") : tr("Поиска да ускорим.", "You asked to speed up.")),
    deltas: [{ activityId, label: a.label, from, to: a.minutes }],
  };
  return { ...s, activities, changes: [...s.changes, change] };
}

export function addActivity(s: ActiveSession, act: ActivityTemplate, now: number): ActiveSession {
  const activities = [...s.activities.map((a) => ({ ...a })), { ...act, plannedMinutes: act.minutes, status: "upcoming" as const }];
  const change: ScheduleChange = {
    id: uid("chg"),
    at: now,
    summary: tr(`Добавено: ${act.label.toLowerCase()}`, `Added: ${act.label.toLowerCase()}`),
    reason: tr(`${act.minutes} мин в края.`, `${act.minutes} min at the end.`),
    deltas: [{ activityId: act.id, label: act.label, from: 0, to: act.minutes }],
  };
  return { ...s, activities, changes: [...s.changes, change] };
}

/**
 * If the projection is late, shorten upcoming activities (towards their minimum),
 * longest first, to win back the deficit. Returns null when nothing needs changing.
 */
export function rebalance(s: ActiveSession, now: number, cause?: string): { session: ActiveSession; change: ScheduleChange } | null {
  const p = project(s, now);
  const target = Math.min(s.bufferMinutes, 3);
  let deficit = Math.ceil(target - p.slackMinutes);
  if (deficit <= 0) return null;
  const activities = s.activities.map((a) => ({ ...a }));
  const candidates = activities
    .filter((a) => a.status === "upcoming" && a.minutes > a.minMinutes)
    .sort((a, b) => b.minutes - b.minMinutes - (a.minutes - a.minMinutes));
  if (!candidates.length) return null;
  const deltas: ScheduleDelta[] = [];
  const room = candidates.reduce((sum, a) => sum + (a.minutes - a.minMinutes), 0);
  for (const a of candidates) {
    if (deficit <= 0) break;
    const share = Math.max(1, Math.round(((a.minutes - a.minMinutes) / room) * deficit));
    const cut = Math.min(a.minutes - a.minMinutes, share, deficit);
    if (cut <= 0) continue;
    deltas.push({ activityId: a.id, label: a.label, from: a.minutes, to: a.minutes - cut });
    a.minutes -= cut;
    deficit -= cut;
  }
  if (!deltas.length) return null;
  const saved = deltas.reduce((sum, d) => sum + d.from - d.to, 0);
  const change: ScheduleChange = {
    id: uid("chg"),
    at: now,
    summary: tr(
      `Съкратих ${deltas.length === 1 ? deltas[0].label.toLowerCase() : `${deltas.length} стъпки`} с ${saved} мин`,
      `Shortened ${deltas.length === 1 ? deltas[0].label.toLowerCase() : `${deltas.length} steps`} by ${saved} min`,
    ),
    reason: cause ?? tr(`Изоставаш с ${Math.round(Math.abs(p.slackMinutes))} мин, затова съкратих оставащото.`, `You're ${Math.round(Math.abs(p.slackMinutes))} min behind, so I shortened what's left.`),
    deltas,
  };
  return { session: { ...s, activities, changes: [...s.changes, change] }, change };
}

export function sessionToHistory(s: ActiveSession, now: number): HistoryEntry {
  const finished = s.completedAt ?? now;
  return {
    id: uid("his"),
    title: s.title,
    occasion: s.occasion,
    date: s.startedAt,
    activities: s.activities
      .filter((a) => a.status === "done")
      .map((a) => ({
        kind: a.kind,
        label: a.label,
        planned: a.plannedMinutes,
        actual: a.startedAt && a.completedAt ? Math.max(1, Math.round((a.completedAt - a.startedAt) / MIN)) : a.minutes,
      })),
    marginMinutes: Math.round((s.leaveAt - finished) / MIN),
    adjustments: s.changes.length,
  };
}

/* ---------------- Learning from history ---------------- */

export interface LearnedEstimate {
  kind: string;
  label: string;
  planned: number;
  actual: number;
  samples: number;
  /** Average overrun in minutes (positive = takes longer than planned). */
  drift: number;
  spread: [number, number];
}

/** An actual time worth learning from — not tapped straight through, not left running. */
export function plausibleActual(planned: number, actual: number): boolean {
  return actual >= Math.max(2, planned * 0.35) && actual <= Math.max(planned * 2.5, planned + 20);
}

export function learnedEstimates(history: HistoryEntry[]): LearnedEstimate[] {
  const map = new Map<string, { label: string; p: number[]; a: number[] }>();
  for (const h of history) {
    for (const a of h.activities) {
      if (!plausibleActual(a.planned, a.actual)) continue;
      const e = map.get(a.kind) ?? { label: a.label, p: [], a: [] };
      e.p.push(a.planned);
      e.a.push(a.actual);
      map.set(a.kind, e);
    }
  }
  const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
  return [...map.entries()]
    .map(([kind, e]) => {
      const planned = avg(e.p);
      const actual = avg(e.a);
      return {
        kind,
        label: e.label,
        planned: Math.round(planned),
        actual: Math.round(actual),
        samples: e.a.length,
        drift: Math.round((actual - planned) * 10) / 10,
        spread: [Math.min(...e.a), Math.max(...e.a)] as [number, number],
      };
    })
    .sort((a, b) => b.drift - a.drift);
}

/** Share of activities whose actual time landed within ±20% (min 2 min) of plan. */
export function predictionAccuracy(history: HistoryEntry[]): number {
  let hit = 0;
  let n = 0;
  for (const h of history)
    for (const a of h.activities) {
      if (!plausibleActual(a.planned, a.actual)) continue;
      n++;
      if (Math.abs(a.actual - a.planned) <= Math.max(2, a.planned * 0.2)) hit++;
    }
  return n ? hit / n : 0;
}
