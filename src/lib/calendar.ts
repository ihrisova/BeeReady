/**
 * Calendar helpers: local date keys, expanding weekly items onto days,
 * merging in BeeReady's own getting-ready blocks, and a sample week.
 */
import { activitiesFor } from "./activities";
import { recommendedStart } from "./scheduler";
import { MIN, uid } from "./time";
import type { CalendarItem, CalendarKind, ImportedBlock, PlannedEvent, Profile, Routine } from "./types";
import { tr } from "./i18n";

export interface KindMeta {
  label: string;
  /** Which theme tint (1–6) the block uses. */
  tint: 1 | 2 | 3 | 4 | 5 | 6;
}

/** `label` reads the active language each time. */
const kind = (bg: string, en: string, tint: KindMeta["tint"]): KindMeta => ({
  get label() {
    return tr(bg, en);
  },
  tint,
});

export const CAL_KIND: Record<CalendarKind, KindMeta> = {
  class: kind("Час", "Class", 3),
  work: kind("Работа", "Work", 3),
  study: kind("Учене", "Study", 1),
  workout: kind("Тренировка", "Workout", 3),
  meal: kind("Хранене", "Meal", 4),
  free: kind("Свободно", "Free", 6),
  travel: kind("Път", "Travel", 2),
  social: kind("Среща", "Social", 1),
  appointment: kind("Час при…", "Appointment", 5),
  errand: kind("Задача", "Errand", 2),
  routine: kind("Рутина", "Routine", 1),
  other: kind("Друго", "Other", 6),
};

export const CAL_KINDS = Object.keys(CAL_KIND) as CalendarKind[];

export function tintVars(kind: CalendarKind | "prep"): { "--t": string; "--t-ink": string } {
  const t = kind === "prep" ? 1 : CAL_KIND[kind].tint;
  return { "--t": `var(--tint-${t})`, "--t-ink": `var(--tint-${t}-ink)` };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** YYYY-MM-DD for a local time. */
export function dateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight for a date key. */
export function keyToMs(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
}

export function addDays(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return dateKey(new Date(y, m - 1, d + days).getTime());
}

export function weekday(key: string): number {
  return new Date(keyToMs(key)).getDay();
}

/** Monday of the week containing `key`. */
export function weekStart(key: string): string {
  const wd = weekday(key);
  return addDays(key, wd === 0 ? -6 : 1 - wd);
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function fromMinutes(min: number): string {
  const m = Math.max(0, Math.min(24 * 60 - 1, Math.round(min)));
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** Epoch ms of HH:MM on a date key. */
export function atTime(key: string, hhmm: string): number {
  return keyToMs(key) + toMinutes(hhmm) * MIN;
}

export function occursOn(item: CalendarItem, key: string): boolean {
  if (key < item.date) return false;
  if (item.until && key > item.until) return false;
  if (!item.repeat?.length) return item.date === key;
  return item.repeat.includes(weekday(key));
}

/** A block shown on a day: a calendar item, or BeeReady's own getting-ready block for a planned event. */
export type DayBlock =
  | { type: "item"; id: string; item: CalendarItem; start: number; end: number; done: boolean }
  | { type: "prep"; id: string; event: PlannedEvent; start: number; end: number; steps: string[] }
  | { type: "event"; id: string; event: PlannedEvent; start: number; end: number };

export function blocksOn(
  key: string,
  calendar: CalendarItem[],
  events: PlannedEvent[],
  routines: Routine[],
  profile: Profile | null,
): DayBlock[] {
  const out: DayBlock[] = [];
  for (const item of calendar) {
    if (!occursOn(item, key)) continue;
    const start = atTime(key, item.start);
    let end = atTime(key, item.end);
    if (end <= start) end = start + 30 * MIN;
    out.push({ type: "item", id: `${item.id}@${key}`, item, start, end, done: !!item.doneOn?.includes(key) });
  }
  if (profile) {
    for (const e of events) {
      if (dateKey(e.at) !== key) continue;
      const r = routines.find((x) => x.id === e.routineId);
      const acts = r?.activities ?? activitiesFor(e.occasion, profile);
      const buffer = r?.bufferMinutes ?? profile.bufferMinutes;
      const startAt = recommendedStart(e.at, e.travelMinutes, acts, buffer);
      const leaveAt = e.at - e.travelMinutes * MIN;
      out.push({ type: "prep", id: `prep-${e.id}`, event: e, start: startAt, end: leaveAt, steps: acts.slice(0, 3).map((a) => a.label) });
      out.push({ type: "event", id: `ev-${e.id}`, event: e, start: e.at, end: e.at + 60 * MIN });
    }
  }
  return out.sort((a, b) => a.start - b.start || a.end - b.end);
}

/** Free minutes between 8:00 and 22:00 not covered by any block. */
export function freeMinutes(key: string, blocks: DayBlock[]): number {
  const dayStart = atTime(key, "08:00");
  const dayEnd = atTime(key, "22:00");
  let free = 0;
  let cursor = dayStart;
  for (const b of [...blocks].sort((a, c) => a.start - c.start)) {
    const s = Math.max(b.start, dayStart);
    const e = Math.min(b.end, dayEnd);
    if (e <= cursor) continue;
    if (s > cursor) free += s - cursor;
    cursor = Math.max(cursor, e);
  }
  if (dayEnd > cursor) free += dayEnd - cursor;
  return Math.round(free / MIN);
}

export function newItem(input: Omit<CalendarItem, "id" | "createdAt">): CalendarItem {
  return { ...input, id: uid("cal"), createdAt: Date.now() };
}

/** Turn blocks Pip read from a photo into calendar items starting this week. */
export function itemsFromImport(blocks: ImportedBlock[], todayKey: string): CalendarItem[] {
  const monday = weekStart(todayKey);
  return blocks.map((b) => {
    const weekly = b.weekdays?.filter((d) => d >= 0 && d <= 6) ?? [];
    return newItem({
      title: b.title,
      kind: b.kind,
      date: b.date ?? (weekly.length ? monday : todayKey),
      start: b.start,
      end: b.end,
      repeat: !b.date && weekly.length ? weekly : undefined,
      location: b.location,
      source: "photo",
    });
  });
}

/** A believable student week so a new account can see the calendar working. */
export function sampleWeek(todayKey: string): CalendarItem[] {
  const monday = weekStart(todayKey);
  const mk = (title: string, kind: CalendarKind, start: string, end: string, repeat: number[], location?: string) =>
    newItem({ title, kind, date: monday, start, end, repeat, location, source: "sample" });
  return [
    mk(tr("Сутрешна рутина", "Morning routine"), "routine", "07:00", "07:40", [1, 2, 3, 4, 5]),
    mk(tr("Път до университета", "Travel to university"), "travel", "08:20", "08:40", [1, 2, 3, 4, 5]),
    mk(tr("Лекции", "Lectures"), "class", "09:00", "12:00", [1, 2, 3, 4, 5], tr("Ректорат", "Main building")),
    mk(tr("Обяд и почивка", "Lunch & free time"), "meal", "12:00", "13:00", [1, 2, 3, 4, 5]),
    mk(tr("Учене", "Study session"), "study", "13:00", "15:00", [1, 3, 5], tr("Библиотека", "Library")),
    mk(tr("Математика", "Study mathematics"), "study", "15:00", "16:00", [2, 4]),
    mk(tr("Фитнес", "Gym"), "workout", "16:20", "17:20", [1, 3, 5]),
    mk(tr("Свободно време", "Free time"), "free", "17:20", "18:20", [1, 2, 3, 4, 5]),
    mk(tr("Брънч с приятели", "Brunch with friends"), "social", "11:00", "13:00", [6]),
  ];
}

/** 24h "HH:MM" for a time (calendar blocks read best on a 24h rail). */
export function fmtHM(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
