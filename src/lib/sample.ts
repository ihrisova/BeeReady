import type { ActivityKind, HistoryEntry, Occasion, Profile } from "./types";
import { KIND } from "./activities";
import { uid } from "./time";
import { tr } from "./i18n";

/**
 * A believable sample fortnight so History & Insights isn't empty on day one.
 * Every entry is flagged `sample: true` and shown as such in the UI; real
 * routines replace them as they accumulate.
 */
export function sampleHistory(profile: Profile, now: number): HistoryEntry[] {
  const plan = (kind: ActivityKind) => profile.activities.find((a) => a.kind === kind)?.minutes ?? KIND[kind].minutes;
  // Deterministic pseudo-random so the sample is stable.
  let seed = 7;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const drift: Partial<Record<ActivityKind, number>> = { hair: 0.45, makeup: 0.3, outfit: 0.4, breakfast: -0.1, shower: 0.08 };
  const templates: { title: string; occasion: Occasion; kinds: ActivityKind[] }[] = [
    { title: tr("Работна сутрин", "Work morning"), occasion: "work", kinds: ["shower", "outfit", "breakfast", "coffee", "pack"] },
    { title: tr("Вечеря с приятели", "Dinner with friends"), occasion: "dinner", kinds: ["shower", "makeup", "hair", "outfit"] },
    { title: tr("Работна сутрин", "Work morning"), occasion: "work", kinds: ["shower", "hair", "outfit", "coffee", "pack"] },
    { title: tr("Фитнес преди работа", "Gym before work"), occasion: "gym", kinds: ["outfit", "coffee", "pack"] },
    { title: tr("Вечер на среща", "Date night"), occasion: "date", kinds: ["shower", "skincare", "makeup", "hair", "outfit"] },
    { title: tr("Работна сутрин", "Work morning"), occasion: "work", kinds: ["shower", "outfit", "breakfast", "pack"] },
    { title: tr("Рожден ден", "Birthday drinks"), occasion: "party", kinds: ["shower", "makeup", "hair", "outfit"] },
    { title: tr("Работна сутрин", "Work morning"), occasion: "work", kinds: ["shower", "hair", "outfit", "breakfast", "coffee"] },
  ];
  const allowed = new Set(profile.activities.map((a) => a.kind));
  return templates.map((t, i) => {
    const kinds = allowed.size > 2 ? t.kinds.filter((k) => allowed.has(k) || k === "outfit" || k === "pack") : t.kinds;
    const activities = kinds.map((kind) => {
      const planned = plan(kind);
      const learning = 1 - i / templates.length; // drift shrinks as Pip learns
      const d = (drift[kind] ?? 0.08) * learning + (rnd() - 0.45) * 0.2;
      return { kind, label: KIND[kind].label, planned, actual: Math.max(1, Math.round(planned * (1 + d))) };
    });
    const over = activities.reduce((s, a) => s + a.actual - a.planned, 0);
    const daysAgo = (templates.length - i) * 1.7;
    return {
      id: uid("his"),
      title: t.title,
      occasion: t.occasion,
      date: now - daysAgo * 86_400_000,
      activities,
      marginMinutes: Math.round(profile.bufferMinutes * 0.5 - over + (rnd() - 0.4) * 8),
      adjustments: over > 4 ? 1 + Math.round(rnd()) : 0,
      sample: true,
    };
  });
}
