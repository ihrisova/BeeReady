/**
 * Small Bulgarian language helpers. The app's copy is written in Bulgarian directly;
 * these cover grammar that depends on the person (gender) or on a number (plurals).
 */
import type { Gender } from "./types";

/**
 * Pick the gendered form of a word or phrase ("готова" / "готов").
 * BeeReady is designed mainly for women, so everyone except "man" gets the feminine form.
 */
export function g(gender: Gender | undefined, feminine: string, masculine: string): string {
  return gender === "man" ? masculine : feminine;
}

/** "1 блок" / "3 блока": Bulgarian uses one form for 1 and another for everything else. */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Short relative date for lists: "днес", "вчера", "преди 3 дни", or a date. */
export function agoBg(ms: number, now: number): string {
  const day = 86_400_000;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (ms >= start.getTime()) return `днес, ${new Date(ms).toLocaleTimeString("bg-BG", { hour: "2-digit", minute: "2-digit", hour12: false })}`;
  if (ms >= start.getTime() - day) return "вчера";
  const days = Math.ceil((start.getTime() - ms) / day);
  if (days < 7) return `преди ${days} дни`;
  return new Date(ms).toLocaleDateString("bg-BG", { day: "numeric", month: "short" });
}
