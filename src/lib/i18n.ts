/**
 * Language helpers. The app ships in Bulgarian (default) and English.
 *
 * Copy is written inline as pairs: `tr("Нов разговор", "New chat")`. The active language
 * lives in this module and is switched by <LanguageRoot> (src/components/shell/LanguageRoot.tsx),
 * which remounts the tree so every `tr()` call re-runs. It is only changed after hydration,
 * so the server render and the first client render always agree (Bulgarian).
 */
import type { Gender, Language } from "./types";

let current: Language = "bg";

export function getLang(): Language {
  return current;
}

/** Only LanguageRoot should call this (it also remounts the tree). */
export function setLangInternal(lang: Language) {
  current = lang;
}

/** Pick the string for the active language. */
export function tr(bg: string, en: string): string {
  return current === "en" ? en : bg;
}

/** Intl locale for dates and numbers. Both languages use the 24-hour clock. */
export function locale(): string {
  return current === "en" ? "en-GB" : "bg-BG";
}

/** Speech recognition / synthesis language tag. */
export function speechLang(): string {
  return current === "en" ? "en-GB" : "bg-BG";
}

/**
 * Pick the gendered form of a word or phrase ("готова" / "готов").
 * BeeReady is designed mainly for women, so everyone except "man" gets the feminine form.
 * English has no gendered forms, so callers usually wrap this in `tr()`.
 */
export function g(gender: Gender | undefined, feminine: string, masculine: string): string {
  return gender === "man" ? masculine : feminine;
}

/** "1 блок" / "3 блока" (or "1 block" / "3 blocks"): one form for 1, another for everything else. */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Short relative date for lists: "днес, 09:30", "вчера", "преди 3 дни", or a date. */
export function agoBg(ms: number, now: number): string {
  const day = 86_400_000;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (ms >= start.getTime()) return `${tr("днес", "today")}, ${new Date(ms).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", hour12: false })}`;
  if (ms >= start.getTime() - day) return tr("вчера", "yesterday");
  const days = Math.ceil((start.getTime() - ms) / day);
  if (days < 7) return tr(`преди ${days} дни`, `${days} days ago`);
  return new Date(ms).toLocaleDateString(locale(), { day: "numeric", month: "short" });
}
