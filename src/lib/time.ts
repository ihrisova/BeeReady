import { locale, tr } from "./i18n";

export const MIN = 60_000;

/** The person's IANA time zone as the browser reports it (e.g. "Europe/Sofia"). */
export function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Sofia";
  } catch {
    return "Europe/Sofia";
  }
}

export function fmtDate(ms: number, opts: Intl.DateTimeFormatOptions): string {
  return new Date(ms).toLocaleDateString(locale(), opts);
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
}

/** 24-hour local clock, "07:45". */
export function fmtClock(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * Clock split into parts. Both languages use the 24-hour clock, so `period` is always empty;
 * it is kept so existing layouts that typeset it smaller keep working.
 */
export function clockParts(ms: number): { time: string; period: string } {
  return { time: fmtClock(ms), period: "" };
}

export function fmtDuration(minutes: number): string {
  const m = Math.round(minutes);
  const mn = tr("мин", "min");
  const hr = tr("ч", "h");
  if (m < 60) return `${m} ${mn}`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} ${hr} ${r} ${mn}` : `${h} ${hr}`;
}

/** Countdown parts for a span in ms; negative spans are shown as overtime. */
export function countdownParts(ms: number): { sign: "" | "+"; h: number; m: string; s: string } {
  const sign = ms < 0 ? "+" : "";
  const total = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return { sign, h, m: m.toString().padStart(2, "0"), s: s.toString().padStart(2, "0") };
}

export function fmtElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function partOfDay(ms: number): "morning" | "afternoon" | "evening" | "night" {
  const h = new Date(ms).getHours();
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 17) return "afternoon";
  if (h >= 17 && h < 22) return "evening";
  return "night";
}

export function isSameDay(a: number, b: number): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
}

export function relativeDay(ms: number, now: number): string {
  if (isSameDay(ms, now)) return tr("Днес", "Today");
  if (isSameDay(ms, now + 86_400_000)) return tr("Утре", "Tomorrow");
  if (isSameDay(ms, now - 86_400_000)) return tr("Вчера", "Yesterday");
  return new Date(ms).toLocaleDateString(locale(), { weekday: "long" });
}

/** Next occurrence of hh:mm from `now` (today if still ahead, else tomorrow). */
export function nextAt(hours: number, minutes: number, now: number): number {
  const d = new Date(now);
  d.setHours(hours, minutes, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}
