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
  wake: { label: "Wake up slowly", color: "var(--honey-soft)", ink: "var(--amber-ink)", minutes: 10, minMinutes: 3, verb: "Easing in" },
  shower: { label: "Shower", color: "var(--mist)", ink: "var(--mist-ink)", minutes: 12, minMinutes: 6, verb: "Showering" },
  skincare: { label: "Skincare", color: "#cfe0d4", ink: "var(--sage-ink)", minutes: 8, minMinutes: 3, verb: "Skincare" },
  makeup: { label: "Make-up", color: "var(--rose)", ink: "var(--clay-ink)", minutes: 20, minMinutes: 8, verb: "Doing make-up" },
  hair: { label: "Hair", color: "var(--clay)", ink: "var(--clay-ink)", minutes: 20, minMinutes: 8, verb: "Doing hair" },
  outfit: { label: "Get dressed", color: "var(--sage)", ink: "var(--sage-ink)", minutes: 10, minMinutes: 5, verb: "Getting dressed" },
  breakfast: { label: "Breakfast", color: "var(--honey-2)", ink: "var(--amber-ink)", minutes: 12, minMinutes: 5, verb: "Eating" },
  coffee: { label: "Coffee", color: "#d9b38c", ink: "var(--clay-ink)", minutes: 5, minMinutes: 2, verb: "Coffee" },
  pack: { label: "Pack your bag", color: "#d6cdb8", ink: "var(--ink-2)", minutes: 5, minMinutes: 2, verb: "Packing" },
  nails: { label: "Nails", color: "#efc3c9", ink: "var(--clay-ink)", minutes: 25, minMinutes: 10, verb: "Nails" },
  workout: { label: "Warm-up", color: "#bcd0a8", ink: "var(--sage-ink)", minutes: 15, minMinutes: 5, verb: "Moving" },
  shave: { label: "Shave & beard", color: "#c9d3d6", ink: "var(--mist-ink)", minutes: 10, minMinutes: 4, verb: "Shaving" },
  tidy: { label: "Quick tidy", color: "#d8d2c4", ink: "var(--ink-2)", minutes: 5, minMinutes: 2, verb: "Tidying" },
  custom: { label: "Something else", color: "var(--paper-3)", ink: "var(--ink-2)", minutes: 10, minMinutes: 3, verb: "On it" },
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
  work: { label: "Work", kinds: ["shower", "skincare", "outfit", "breakfast", "coffee", "pack"], travel: 25, emoji: "briefcase" },
  date: { label: "A date", kinds: ["shower", "skincare", "makeup", "hair", "outfit"], travel: 20, emoji: "heart" },
  dinner: { label: "Dinner out", kinds: ["shower", "makeup", "hair", "outfit"], travel: 20, emoji: "utensils" },
  gym: { label: "The gym", kinds: ["outfit", "coffee", "pack"], travel: 10, emoji: "dumbbell" },
  party: { label: "A party", kinds: ["shower", "skincare", "makeup", "hair", "outfit", "nails"], travel: 25, emoji: "sparkles" },
  school: { label: "School or uni", kinds: ["shower", "outfit", "breakfast", "pack"], travel: 20, emoji: "graduation-cap" },
  interview: { label: "An interview", kinds: ["shower", "skincare", "makeup", "hair", "outfit", "pack"], travel: 30, emoji: "badge" },
  travel: { label: "A trip", kinds: ["shower", "outfit", "coffee", "pack", "tidy"], travel: 40, emoji: "plane" },
  everyday: { label: "Everyday mornings", kinds: ["shower", "outfit", "breakfast", "coffee"], travel: 15, emoji: "sun" },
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
    [/shower|bath|wash my body/, "shower"],
    [/skin ?care|moistur|serum|spf|face wash/, "skincare"],
    [/make ?-?up|makeup|foundation|mascara|lipstick|eyeliner/, "makeup"],
    [/hair|blow ?dry|curl|straighten|braid/, "hair"],
    [/outfit|dress|clothes|get dressed|change/, "outfit"],
    [/breakfast|eat|food|toast|cereal/, "breakfast"],
    [/coffee|tea|espresso|latte/, "coffee"],
    [/pack|bag|keys|wallet/, "pack"],
    [/nail|manicure|polish/, "nails"],
    [/shav|beard|trim my|razor/, "shave"],
    [/workout|stretch|warm ?up|yoga|run/, "workout"],
    [/tidy|clean|dishes|bed/, "tidy"],
  ];
  for (const [re, k] of pairs) if (re.test(t)) return k;
  return null;
}

export function detectOccasion(text: string): Occasion | null {
  const t = text.toLowerCase();
  const pairs: [RegExp, Occasion][] = [
    [/interview/, "interview"],
    [/date|tinder|hinge/, "date"],
    [/dinner|restaurant|brunch|lunch/, "dinner"],
    [/party|wedding|club|birthday|concert|gig/, "party"],
    [/gym|workout|class|pilates|yoga/, "gym"],
    [/school|uni|class|lecture|exam/, "school"],
    [/flight|airport|train|trip|travel/, "travel"],
    [/work|office|meeting|shift/, "work"],
  ];
  for (const [re, o] of pairs) if (re.test(t)) return o;
  return null;
}
