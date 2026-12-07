export const MIN = 60_000;

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
}

export function fmtClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/** "7:45" + "am" split so the period can be typeset smaller. */
export function clockParts(ms: number): { time: string; period: string } {
  const d = new Date(ms);
  let h = d.getHours();
  const m = d.getMinutes();
  const period = h >= 12 ? "pm" : "am";
  h = h % 12 || 12;
  return { time: `${h}:${m.toString().padStart(2, "0")}`, period };
}

export function fmtDuration(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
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
  if (isSameDay(ms, now)) return "Today";
  if (isSameDay(ms, now + 86_400_000)) return "Tomorrow";
  if (isSameDay(ms, now - 86_400_000)) return "Yesterday";
  return new Date(ms).toLocaleDateString([], { weekday: "long" });
}

/** Next occurrence of hh:mm from `now` (today if still ahead, else tomorrow). */
export function nextAt(hours: number, minutes: number, now: number): number {
  const d = new Date(now);
  d.setHours(hours, minutes, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}
