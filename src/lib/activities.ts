import type { ActivityKind, ActivityTemplate, Occasion, Profile } from "./types";
import { uid } from "./time";
import { tr } from "./i18n";
import type { Language } from "./types";

interface KindMeta {
  /** [Bulgarian, English] */
  labels: [string, string];
  label: string;
  /** CSS colour token for this activity's segment. */
  color: string;
  ink: string;
  minutes: number;
  minMinutes: number;
  verb: string;
}

/** Label pairs are [Bulgarian, English]; `label` and `verb` read the active language. */
function meta(labels: [string, string], color: string, ink: string, minutes: number, minMinutes: number, verbs: [string, string]): KindMeta {
  return {
    labels,
    color,
    ink,
    minutes,
    minMinutes,
    get label() {
      return tr(labels[0], labels[1]);
    },
    get verb() {
      return tr(verbs[0], verbs[1]);
    },
  };
}

export const KIND: Record<ActivityKind, KindMeta> = {
  wake: meta(["Бавно събуждане", "Wake up slowly"], "var(--honey-soft)", "var(--amber-ink)", 10, 3, ["Разсънване", "Waking up"]),
  shower: meta(["Душ", "Shower"], "var(--mist)", "var(--mist-ink)", 12, 6, ["Под душа", "In the shower"]),
  skincare: meta(["Грижа за кожата", "Skincare"], "#cfe0d4", "var(--sage-ink)", 8, 3, ["Грижа за кожата", "Skincare"]),
  makeup: meta(["Грим", "Make-up"], "var(--rose)", "var(--clay-ink)", 20, 8, ["Гримиране", "Doing make-up"]),
  hair: meta(["Коса", "Hair"], "var(--clay)", "var(--clay-ink)", 20, 8, ["Оправяне на косата", "Doing hair"]),
  outfit: meta(["Обличане", "Get dressed"], "var(--sage)", "var(--sage-ink)", 10, 5, ["Обличане", "Getting dressed"]),
  breakfast: meta(["Закуска", "Breakfast"], "var(--honey-2)", "var(--amber-ink)", 12, 5, ["Закуска", "Breakfast"]),
  coffee: meta(["Кафе", "Coffee"], "#d9b38c", "var(--clay-ink)", 5, 2, ["Кафе", "Coffee"]),
  pack: meta(["Чанта", "Pack your bag"], "#d6cdb8", "var(--ink-2)", 5, 2, ["Подреждане на чантата", "Packing the bag"]),
  nails: meta(["Нокти", "Nails"], "#efc3c9", "var(--clay-ink)", 25, 10, ["Нокти", "Nails"]),
  workout: meta(["Загрявка", "Warm-up"], "#bcd0a8", "var(--sage-ink)", 15, 5, ["Движение", "Moving"]),
  shave: meta(["Бръснене", "Shave & beard"], "#c9d3d6", "var(--mist-ink)", 10, 4, ["Бръснене", "Shaving"]),
  tidy: meta(["Бързо подреждане", "Quick tidy"], "#d8d2c4", "var(--ink-2)", 5, 2, ["Подреждане", "Tidying"]),
  custom: meta(["Нещо друго", "Something else"], "var(--paper-3)", "var(--ink-2)", 10, 3, ["Действам", "On it"]),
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

interface OccasionMeta {
  labels: [string, string];
  label: string;
  kinds: ActivityKind[];
  travel: number;
  emoji: string;
}

function occ(labels: [string, string], rest: { kinds: ActivityKind[]; travel: number; emoji: string }): OccasionMeta {
  return {
    labels,
    ...rest,
    get label() {
      return tr(labels[0], labels[1]);
    },
  };
}

export const OCCASIONS: Record<Occasion, OccasionMeta> = {
  work: occ(["Работа", "Work"], { kinds: ["shower", "skincare", "outfit", "breakfast", "coffee", "pack"], travel: 25, emoji: "briefcase" }),
  date: occ(["Среща", "A date"], { kinds: ["shower", "skincare", "makeup", "hair", "outfit"], travel: 20, emoji: "heart" }),
  dinner: occ(["Вечеря навън", "Dinner out"], { kinds: ["shower", "makeup", "hair", "outfit"], travel: 20, emoji: "utensils" }),
  gym: occ(["Фитнес", "The gym"], { kinds: ["outfit", "coffee", "pack"], travel: 10, emoji: "dumbbell" }),
  party: occ(["Парти", "A party"], { kinds: ["shower", "skincare", "makeup", "hair", "outfit", "nails"], travel: 25, emoji: "sparkles" }),
  school: occ(["Училище или университет", "School or uni"], { kinds: ["shower", "outfit", "breakfast", "pack"], travel: 20, emoji: "graduation-cap" }),
  interview: occ(["Интервю", "An interview"], { kinds: ["shower", "skincare", "makeup", "hair", "outfit", "pack"], travel: 30, emoji: "badge" }),
  travel: occ(["Пътуване", "A trip"], { kinds: ["shower", "outfit", "coffee", "pack", "tidy"], travel: 40, emoji: "plane" }),
  everyday: occ(["Всяка сутрин", "Everyday mornings"], { kinds: ["shower", "outfit", "breakfast", "coffee"], travel: 15, emoji: "sun" }),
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

/* ---------------- Default labels in the active language ---------------- */

const idx = (lang: Language) => (lang === "en" ? 1 : 0);

/** A default activity label (in either language) rewritten in `lang`; anything the person typed stays as it is. */
export function localActivityLabel(label: string, lang: Language): string {
  for (const m of Object.values(KIND)) if (m.labels.includes(label)) return m.labels[idx(lang)];
  return label;
}

/** A routine named after an occasion (in either language) rewritten in `lang`. */
export function localRoutineName(name: string, lang: Language): string {
  for (const m of Object.values(OCCASIONS)) if (m.labels.includes(name)) return m.labels[idx(lang)];
  return name;
}
