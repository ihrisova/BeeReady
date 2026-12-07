/**
 * Onboarding personalisation: which questions and choices a person sees,
 * based on the "About you" step (gender, age range).
 *
 * Premade questions live in the onboarding page; this file decides the order,
 * the defaults and the fallback "Pip asks" pool used when no LLM is configured.
 */
import { OCCASIONS, PICKABLE_KINDS } from "./activities";
import type { ThemeId } from "./themes";
import type { ActivityKind, AgeRange, Gender, Occasion } from "./types";

export const GENDER_OPTIONS: { id: Gender; label: string }[] = [
  { id: "woman", label: "Woman" },
  { id: "man", label: "Man" },
  { id: "nonbinary", label: "Non-binary" },
  { id: "unspecified", label: "Prefer not to say" },
];

export const AGE_OPTIONS: { id: AgeRange; label: string }[] = [
  { id: "under18", label: "Under 18" },
  { id: "18-24", label: "18–24" },
  { id: "25-34", label: "25–34" },
  { id: "35-44", label: "35–44" },
  { id: "45-54", label: "45–54" },
  { id: "55+", label: "55+" },
];

const isMan = (g?: Gender) => g === "man";
const isYoung = (a?: AgeRange) => a === "under18" || a === "18-24";
/** Old enough that "school" usually means the school run, not their own classes. */
const isParentAge = (a?: AgeRange) => a === "35-44" || a === "45-54";

/** Theme picked in "About you": Blossom for women (and the default), Grove for men, Honeycomb (neutral) for non-binary or prefer-not-to-say. Profile can change it. */
export function suggestedTheme(gender?: Gender): ThemeId {
  return isMan(gender) ? "grove" : gender === "woman" || !gender ? "blossom" : "honeycomb";
}

/** Occasions in the order most likely to matter to this person. */
export function occasionOrder(gender?: Gender, age?: AgeRange): Occasion[] {
  let order: Occasion[] = ["work", "date", "dinner", "party", "gym", "school", "interview", "travel", "everyday"];
  if (isMan(gender)) order = ["work", "gym", "date", "interview", "dinner", "party", "school", "travel", "everyday"];
  if (isYoung(age)) order = ["school", ...order.filter((o) => o !== "school")];
  if (age === "55+") order = order.filter((o) => o !== "school");
  return order;
}

export function occasionLabel(o: Occasion, age?: AgeRange): string {
  if (o === "school") {
    if (age === "under18") return "School";
    if (age === "18-24") return "Uni or college";
    if (isParentAge(age)) return "The school run";
  }
  return OCCASIONS[o].label;
}

/** Activities shown up front. The rest sit behind "More options" so nobody is assumed out. */
export function primaryKinds(gender?: Gender): ActivityKind[] {
  if (isMan(gender)) return ["shower", "shave", "skincare", "hair", "outfit", "breakfast", "coffee", "pack", "workout", "tidy"];
  if (gender === "woman") return PICKABLE_KINDS.filter((k) => k !== "shave");
  return PICKABLE_KINDS;
}

export function moreKinds(gender?: Gender): ActivityKind[] {
  const primary = new Set(primaryKinds(gender));
  return PICKABLE_KINDS.filter((k) => !primary.has(k));
}

/** Pre-selected activities for the chosen occasions, limited to what this person sees up front. */
export function suggestedKinds(occasions: Occasion[], gender?: Gender): ActivityKind[] {
  const visible = new Set(primaryKinds(gender));
  const picked = new Set<ActivityKind>();
  occasions.forEach((o) => OCCASIONS[o].kinds.forEach((k) => visible.has(k) && picked.add(k)));
  if (isMan(gender) && occasions.some((o) => ["work", "date", "dinner", "party", "interview"].includes(o))) picked.add("shave");
  if (occasions.includes("gym") && visible.has("workout")) picked.add("workout");
  return PICKABLE_KINDS.filter((k) => picked.has(k));
}

/** Copy for the hair question, so it fits short and long hair alike. */
export function hairOptions(gender?: Gender): [("wash-and-go" | "styled" | "elaborate"), string, string][] {
  if (isMan(gender))
    return [
      ["wash-and-go", "Towel-dry and go", "A quick comb at most."],
      ["styled", "A bit of product", "Wax, clay or a quick blow-dry."],
      ["elaborate", "Proper styling", "Blow-dry, product, getting it just right."],
    ];
  return [
    ["wash-and-go", "Wash and go", "Brush, tie, done."],
    ["styled", "Styled", "Blow-dry or a quick style."],
    ["elaborate", "It's a project", "Curls, braids, heat tools — it takes a while."],
  ];
}

/** Whether to ask who else is getting ready in the morning. */
export function asksHousehold(age?: AgeRange) {
  return !!age && age !== "under18" && age !== "18-24";
}

/* ---------------- "Pip asks": fallback pool ---------------- */

export interface PipQuestion {
  question: string;
  /** Short label, used to write the memory ("Morning coffee: oat latte."). */
  topic: string;
  options: string[];
}

interface PoolEntry extends PipQuestion {
  when?: (c: { gender?: Gender; age?: AgeRange; occasions: Occasion[]; kinds: ActivityKind[] }) => boolean;
}

const POOL: PoolEntry[] = [
  { topic: "Running late", question: "What usually makes you run late?", options: ["Picking an outfit", "Snoozing", "Phone scrolling", "Can't find things"] },
  { topic: "Outfit decisions", question: "Do you plan your outfit the night before?", options: ["Always", "Sometimes", "Never — I decide on the day"], when: (c) => c.kinds.includes("outfit") },
  { topic: "Morning coffee", question: "Coffee at home or on the way?", options: ["At home", "On the way", "No coffee for me"], when: (c) => c.kinds.includes("coffee") },
  { topic: "Commute", question: "How do you usually get where you're going?", options: ["Drive", "Public transport", "Walk or cycle", "It varies"] },
  { topic: "Gym timing", question: "When do you usually train?", options: ["Before work", "Lunchtime", "After work", "Weekends"], when: (c) => c.occasions.includes("gym") },
  { topic: "Shaving", question: "When do you prefer to shave?", options: ["In the shower", "At the sink", "Night before"], when: (c) => c.kinds.includes("shave") },
  { topic: "Getting ready vibe", question: "What do you like on while getting ready?", options: ["Music", "A podcast", "Quiet", "TV in the background"] },
  { topic: "Packing", question: "Do you pack your bag the night before?", options: ["Yes, always", "Sometimes", "Last minute, honestly"], when: (c) => c.kinds.includes("pack") },
  { topic: "Big-event nerves", question: "Before something important, do you want extra time or a calm countdown?", options: ["Extra time", "Calm countdown", "Both, please"], when: (c) => c.occasions.includes("interview") || c.occasions.includes("date") },
  { topic: "Exam mornings", question: "Do mornings before exams or lectures feel rushed?", options: ["Often", "Sometimes", "Rarely"], when: (c) => c.age === "under18" || c.age === "18-24" },
  { topic: "Make-up timing", question: "Do you do make-up before or after getting dressed?", options: ["Before", "After", "It depends"], when: (c) => c.kinds.includes("makeup") },
];

/** Next fallback question not yet asked, or null when the pool runs out. */
export function nextFallbackQuestion(ctx: { gender?: Gender; age?: AgeRange; occasions: Occasion[]; kinds: ActivityKind[] }, askedTopics: string[]): PipQuestion | null {
  const open = POOL.filter((q) => !askedTopics.includes(q.topic));
  // Questions tailored to their answers come before the general ones.
  const found = open.find((q) => q.when?.(ctx)) ?? open.find((q) => !q.when);
  if (!found) return null;
  return { question: found.question, topic: found.topic, options: found.options };
}

/** How many "Pip asks" questions onboarding shows. */
export const PIP_QUESTION_COUNT = 3;
