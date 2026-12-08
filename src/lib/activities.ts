import type { ActivityKind, ActivityTemplate, Occasion, Profile } from "./types";
import { uid } from "./time";

interface KindMeta {
  label: string;
  /** CSS colour token for this activity's segment. */
  color: string;
  ink: string;
  minutes: number;
  minMinutes: number;
  verb: string;
}

export const KIND: Record<ActivityKind, KindMeta> = {
  wake: { label: "Бавно събуждане", color: "var(--honey-soft)", ink: "var(--amber-ink)", minutes: 10, minMinutes: 3, verb: "Разсънване" },
  shower: { label: "Душ", color: "var(--mist)", ink: "var(--mist-ink)", minutes: 12, minMinutes: 6, verb: "Под душа" },
  skincare: { label: "Грижа за кожата", color: "#cfe0d4", ink: "var(--sage-ink)", minutes: 8, minMinutes: 3, verb: "Грижа за кожата" },
  makeup: { label: "Грим", color: "var(--rose)", ink: "var(--clay-ink)", minutes: 20, minMinutes: 8, verb: "Гримиране" },
  hair: { label: "Коса", color: "var(--clay)", ink: "var(--clay-ink)", minutes: 20, minMinutes: 8, verb: "Оправяне на косата" },
  outfit: { label: "Обличане", color: "var(--sage)", ink: "var(--sage-ink)", minutes: 10, minMinutes: 5, verb: "Обличане" },
  breakfast: { label: "Закуска", color: "var(--honey-2)", ink: "var(--amber-ink)", minutes: 12, minMinutes: 5, verb: "Закуска" },
  coffee: { label: "Кафе", color: "#d9b38c", ink: "var(--clay-ink)", minutes: 5, minMinutes: 2, verb: "Кафе" },
  pack: { label: "Чанта", color: "#d6cdb8", ink: "var(--ink-2)", minutes: 5, minMinutes: 2, verb: "Подреждане на чантата" },
  nails: { label: "Нокти", color: "#efc3c9", ink: "var(--clay-ink)", minutes: 25, minMinutes: 10, verb: "Нокти" },
  workout: { label: "Загрявка", color: "#bcd0a8", ink: "var(--sage-ink)", minutes: 15, minMinutes: 5, verb: "Движение" },
  shave: { label: "Бръснене", color: "#c9d3d6", ink: "var(--mist-ink)", minutes: 10, minMinutes: 4, verb: "Бръснене" },
  tidy: { label: "Бързо подреждане", color: "#d8d2c4", ink: "var(--ink-2)", minutes: 5, minMinutes: 2, verb: "Подреждане" },
  custom: { label: "Нещо друго", color: "var(--paper-3)", ink: "var(--ink-2)", minutes: 10, minMinutes: 3, verb: "Действам" },
};

export const PICKABLE_KINDS: ActivityKind[] = [
  "shower",
  "skincare",
  "makeup",
  "hair",
  "outfit",
  "breakfast",
  "coffee",
  "pack",
  "nails",
  "workout",
  "tidy",
  "shave",
];

export const OCCASIONS: Record<Occasion, { label: string; kinds: ActivityKind[]; travel: number; emoji: string }> = {
  work: { label: "Работа", kinds: ["shower", "skincare", "outfit", "breakfast", "coffee", "pack"], travel: 25, emoji: "briefcase" },
  date: { label: "Среща", kinds: ["shower", "skincare", "makeup", "hair", "outfit"], travel: 20, emoji: "heart" },
  dinner: { label: "Вечеря навън", kinds: ["shower", "makeup", "hair", "outfit"], travel: 20, emoji: "utensils" },
  gym: { label: "Фитнес", kinds: ["outfit", "coffee", "pack"], travel: 10, emoji: "dumbbell" },
  party: { label: "Парти", kinds: ["shower", "skincare", "makeup", "hair", "outfit", "nails"], travel: 25, emoji: "sparkles" },
  school: { label: "Училище или университет", kinds: ["shower", "outfit", "breakfast", "pack"], travel: 20, emoji: "graduation-cap" },
  interview: { label: "Интервю", kinds: ["shower", "skincare", "makeup", "hair", "outfit", "pack"], travel: 30, emoji: "badge" },
  travel: { label: "Пътуване", kinds: ["shower", "outfit", "coffee", "pack", "tidy"], travel: 40, emoji: "plane" },
  everyday: { label: "Всяка сутрин", kinds: ["shower", "outfit", "breakfast", "coffee"], travel: 15, emoji: "sun" },
};

export function makeActivity(kind: ActivityKind, minutes?: number, label?: string): ActivityTemplate {
  const meta = KIND[kind];
  const mins = minutes ?? meta.minutes;
  return {
    id: uid("act"),
    kind,
    label: label ?? meta.label,
    minutes: mins,
    minMinutes: Math.min(mins, Math.max(meta.minMinutes, Math.round(mins * 0.45))),
    optional: kind === "nails" || kind === "tidy" || kind === "coffee" || kind === "skincare",
  };
}

/** The user's personal estimate for a kind, falling back to the catalogue default. */
export function personalMinutes(profile: Profile | null, kind: ActivityKind): number {
  const found = profile?.activities.find((a) => a.kind === kind);
  return found?.minutes ?? KIND[kind].minutes;
}

export function activitiesFor(occasion: Occasion, profile: Profile | null): ActivityTemplate[] {
  let kinds = OCCASIONS[occasion].kinds.slice();
  if (profile) {
    if (profile.makeupStyle === "none") kinds = kinds.filter((k) => k !== "makeup");
    else if (!kinds.includes("makeup") && (occasion === "work" || occasion === "school") && profile.makeupStyle !== "minimal")
      kinds.splice(Math.max(0, kinds.indexOf("outfit")), 0, "makeup");
    if (!kinds.includes("hair") && profile.hairEffort !== "wash-and-go" && occasion !== "gym")
      kinds.splice(Math.max(0, kinds.indexOf("outfit")), 0, "hair");
    const shaves = profile.activities.some((a) => a.kind === "shave");
    if (shaves && !kinds.includes("shave") && ["work", "date", "dinner", "party", "interview", "everyday"].includes(occasion) && profile.shaveStyle !== "beard")
      kinds.splice(Math.max(0, kinds.indexOf("outfit")), 0, "shave");
    // Only include things the user told us they actually do, if they told us.
    const known = new Set(profile.activities.map((a) => a.kind));
    if (known.size > 2) kinds = kinds.filter((k) => known.has(k) || k === "pack" || k === "outfit");
  }
  return kinds.map((k) => makeActivity(k, personalMinutes(profile, k)));
}

export function detectKind(text: string): ActivityKind | null {
  const t = text.toLowerCase();
  const pairs: [RegExp, ActivityKind][] = [
    // English and Bulgarian keywords (no \b: it doesn't work with Cyrillic).
    [/shower|bath|wash my body|душ|вана|къпан|изкъп/, "shower"],
    [/skin ?care|moistur|serum|spf|face wash|кожа|крем|серум|лице/, "skincare"],
    [/make ?-?up|makeup|foundation|mascara|lipstick|eyeliner|грим|спирал|червил|фон дьо тен|очна линия/, "makeup"],
    [/hair|blow ?dry|curl|straighten|braid|коса|косата|сешоар|къдр|преса|плитк/, "hair"],
    [/outfit|dress|clothes|get dressed|change|облич|дрех|тоалет|рокл|преоблич/, "outfit"],
    [/breakfast|eat|food|toast|cereal|закуск|ям|храна|филия/, "breakfast"],
    [/coffee|tea|espresso|latte|кафе|чай|еспресо|лате/, "coffee"],
    [/pack|bag|keys|wallet|чант|ключ|портфейл|багаж|раниц/, "pack"],
    [/nail|manicure|polish|нокт|маникюр|лак/, "nails"],
    [/shav|beard|trim my|razor|бръсн|брад/, "shave"],
    [/workout|stretch|warm ?up|yoga|run|тренир|разтяг|загрявк|йога|бяга/, "workout"],
    [/tidy|clean|dishes|bed|подред|чист|чини|легл/, "tidy"],
  ];
  for (const [re, k] of pairs) if (re.test(t)) return k;
  return null;
}

export function detectOccasion(text: string): Occasion | null {
  const t = text.toLowerCase();
  const pairs: [RegExp, Occasion][] = [
    [/interview|интервю|събеседван/, "interview"],
    [/date|tinder|hinge|среща с|свиждане|романтич/, "date"],
    [/dinner|restaurant|brunch|lunch|вечеря|вечери|ресторант|брънч|обяд/u, "dinner"],
    [/party|wedding|club|birthday|concert|gig|парти|сватб|клуб|рожден|концерт|купон/, "party"],
    [/gym|workout|class|pilates|yoga|фитнес|тренировк|пилатес|йога|зала/, "gym"],
    [/school|uni|class|lecture|exam|училищ|университет|лекци|изпит|час по/, "school"],
    [/flight|airport|train|trip|travel|полет|летищ|влак|пътуван|екскурз/, "travel"],
    [/work|office|meeting|shift|работа|офис|среща в офиса|смяна|на работа/, "work"],
  ];
  for (const [re, o] of pairs) if (re.test(t)) return o;
  return null;
}

/* ---------------- Migrating saved English labels to Bulgarian ---------------- */

const OLD_KIND_LABELS: Record<string, ActivityKind> = {
  "Wake up slowly": "wake", Shower: "shower", Skincare: "skincare", "Make-up": "makeup", Hair: "hair", "Get dressed": "outfit",
  Breakfast: "breakfast", Coffee: "coffee", "Pack your bag": "pack", Nails: "nails", "Warm-up": "workout", "Shave & beard": "shave",
  "Quick tidy": "tidy", "Something else": "custom",
};
const OLD_OCCASION_LABELS: Record<string, Occasion> = {
  Work: "work", "A date": "date", "Dinner out": "dinner", "The gym": "gym", "A party": "party", "School or uni": "school",
  "An interview": "interview", "A trip": "travel", "Everyday mornings": "everyday",
};

/** Activity label in Bulgarian: default English labels saved before the switch are swapped for today's. */
export function bgActivityLabel(label: string): string {
  const k = OLD_KIND_LABELS[label];
  return k ? KIND[k].label : label;
}

/** Routine name in Bulgarian, for routines named after an occasion before the switch. */
export function bgRoutineName(name: string): string {
  const o = OLD_OCCASION_LABELS[name];
  return o ? OCCASIONS[o].label : name;
}
