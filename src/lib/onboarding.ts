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
  { id: "woman", label: "Жена" },
  { id: "man", label: "Мъж" },
  { id: "nonbinary", label: "Небинарен" },
  { id: "unspecified", label: "Предпочитам да не казвам" },
];

export const AGE_OPTIONS: { id: AgeRange; label: string }[] = [
  { id: "under18", label: "Под 18" },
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
    if (age === "under18") return "Училище";
    if (age === "18-24") return "Университет";
    if (isParentAge(age)) return "Децата на училище";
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
      ["wash-and-go", "Подсушаване и тръгвам", "Най-много едно сресване."],
      ["styled", "Малко продукт", "Вакса, глина или бързо сешоар."],
      ["elaborate", "Истинско оформяне", "Сешоар, продукт, докато стане точно."],
    ];
  return [
    ["wash-and-go", "Измивам и тръгвам", "Четка, ластик, готово."],
    ["styled", "Оформена", "Сешоар или бърза прическа."],
    ["elaborate", "Цял проект", "Къдрици, плитки, маша — отнема време."],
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
  { topic: "Закъснения", question: "Какво обикновено те кара да закъсняваш?", options: ["Изборът на дрехи", "Отлагам алармата", "Телефонът", "Не намирам нещата си"] },
  { topic: "Избор на дрехи", question: "Подготвяш ли дрехите си от предната вечер?", options: ["Винаги", "Понякога", "Никога — решавам сутринта"], when: (c) => c.kinds.includes("outfit") },
  { topic: "Сутрешно кафе", question: "Кафе вкъщи или по пътя?", options: ["Вкъщи", "По пътя", "Не пия кафе"], when: (c) => c.kinds.includes("coffee") },
  { topic: "Придвижване", question: "Как обикновено стигаш до мястото?", options: ["С кола", "С градски транспорт", "Пеша или с колело", "Различно"] },
  { topic: "Време за тренировка", question: "Кога обикновено тренираш?", options: ["Преди работа", "По обяд", "След работа", "През уикенда"], when: (c) => c.occasions.includes("gym") },
  { topic: "Бръснене", question: "Кога предпочиташ да се бръснеш?", options: ["Под душа", "На мивката", "Предната вечер"], when: (c) => c.kinds.includes("shave") },
  { topic: "Атмосфера", question: "Какво ти харесва да върви, докато се приготвяш?", options: ["Музика", "Подкаст", "Тишина", "Телевизор на фона"] },
  { topic: "Чанта", question: "Подреждаш ли чантата си от предната вечер?", options: ["Да, винаги", "Понякога", "В последния момент"], when: (c) => c.kinds.includes("pack") },
  { topic: "Важни събития", question: "Преди нещо важно искаш ли повече време или спокойно отброяване?", options: ["Повече време", "Спокойно отброяване", "И двете"], when: (c) => c.occasions.includes("interview") || c.occasions.includes("date") },
  { topic: "Сутрини преди изпит", question: "Забързани ли са сутрините преди изпити или лекции?", options: ["Често", "Понякога", "Рядко"], when: (c) => c.age === "under18" || c.age === "18-24" },
  { topic: "Кога гримът", question: "Гримираш ли се преди или след обличане?", options: ["Преди", "След", "Зависи"], when: (c) => c.kinds.includes("makeup") },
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
