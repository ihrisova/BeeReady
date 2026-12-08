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
import { tr } from "./i18n";

export const GENDER_OPTIONS = (): { id: Gender; label: string }[] => ([
  { id: "woman", label: tr("Жена", "Woman") },
  { id: "man", label: tr("Мъж", "Man") },
  { id: "nonbinary", label: tr("Небинарен", "Non-binary") },
  { id: "unspecified", label: tr("Предпочитам да не казвам", "Prefer not to say") },
]);

export const AGE_OPTIONS = (): { id: AgeRange; label: string }[] => ([
  { id: "under18", label: tr("Под 18", "Under 18") },
  { id: "18-24", label: "18–24" },
  { id: "25-34", label: "25–34" },
  { id: "35-44", label: "35–44" },
  { id: "45-54", label: "45–54" },
  { id: "55+", label: "55+" },
]);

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
    if (age === "under18") return tr("Училище", "School");
    if (age === "18-24") return tr("Университет", "University");
    if (isParentAge(age)) return tr("Децата на училище", "Kids to school");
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
      ["wash-and-go", tr("Подсушаване и тръгвам", "Towel dry and go"), tr("Най-много едно сресване.", "A quick comb at most.")],
      ["styled", tr("Малко продукт", "A little product"), tr("Вакса, глина или бързо сешоар.", "Wax, clay or a quick blow-dry.")],
      ["elaborate", tr("Истинско оформяне", "Proper styling"), tr("Сешоар, продукт, докато стане точно.", "Blow-dryer and product until it's just right.")],
    ];
  return [
    ["wash-and-go", tr("Измивам и тръгвам", "Wash and go"), tr("Четка, ластик, готово.", "Brush, hair tie, done.")],
    ["styled", tr("Оформена", "Styled"), tr("Сешоар или бърза прическа.", "A blow-dry or a quick style.")],
    ["elaborate", tr("Цял проект", "A whole project"), tr("Къдрици, плитки, маша — отнема време.", "Curls, braids, curling iron — it takes time.")],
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

const POOL = (): PoolEntry[] => ([
  { topic: tr("Закъснения", "Running late"), question: tr("Какво обикновено те кара да закъсняваш?", "What usually makes you late?"), options: [tr("Изборът на дрехи", "Choosing clothes"), tr("Отлагам алармата", "Snoozing the alarm"), tr("Телефонът", "My phone"), tr("Не намирам нещата си", "Can't find my things")] },
  { topic: tr("Избор на дрехи", "Picking clothes"), question: tr("Подготвяш ли дрехите си от предната вечер?", "Do you lay out your clothes the night before?"), options: [tr("Винаги", "Always"), tr("Понякога", "Sometimes"), tr("Никога — решавам сутринта", "Never — I decide in the morning")], when: (c) => c.kinds.includes("outfit") },
  { topic: tr("Сутрешно кафе", "Morning coffee"), question: tr("Кафе вкъщи или по пътя?", "Coffee at home or on the way?"), options: [tr("Вкъщи", "At home"), tr("По пътя", "On the way"), tr("Не пия кафе", "I don't drink coffee")], when: (c) => c.kinds.includes("coffee") },
  { topic: tr("Придвижване", "Getting there"), question: tr("Как обикновено стигаш до мястото?", "How do you usually get there?"), options: [tr("С кола", "By car"), tr("С градски транспорт", "Public transport"), tr("Пеша или с колело", "Walk or bike"), tr("Различно", "It varies")] },
  { topic: tr("Време за тренировка", "Workout time"), question: tr("Кога обикновено тренираш?", "When do you usually work out?"), options: [tr("Преди работа", "Before work"), tr("По обяд", "At lunch"), tr("След работа", "After work"), tr("През уикенда", "At the weekend")], when: (c) => c.occasions.includes("gym") },
  { topic: tr("Бръснене", "Shaving"), question: tr("Кога предпочиташ да се бръснеш?", "When do you prefer to shave?"), options: [tr("Под душа", "In the shower"), tr("На мивката", "At the sink"), tr("Предната вечер", "The night before")], when: (c) => c.kinds.includes("shave") },
  { topic: tr("Атмосфера", "Atmosphere"), question: tr("Какво ти харесва да върви, докато се приготвяш?", "What do you like on while you get ready?"), options: [tr("Музика", "Music"), tr("Подкаст", "Podcast"), tr("Тишина", "Silence"), tr("Телевизор на фона", "TV in the background")] },
  { topic: tr("Чанта", "Bag"), question: tr("Подреждаш ли чантата си от предната вечер?", "Do you pack your bag the night before?"), options: [tr("Да, винаги", "Yes, always"), tr("Понякога", "Sometimes"), tr("В последния момент", "At the last minute")], when: (c) => c.kinds.includes("pack") },
  { topic: tr("Важни събития", "Big events"), question: tr("Преди нещо важно искаш ли повече време или спокойно отброяване?", "Before something important, do you want more time or a calm countdown?"), options: [tr("Повече време", "More time"), tr("Спокойно отброяване", "A calm countdown"), tr("И двете", "Both")], when: (c) => c.occasions.includes("interview") || c.occasions.includes("date") },
  { topic: tr("Сутрини преди изпит", "Exam mornings"), question: tr("Забързани ли са сутрините преди изпити или лекции?", "Are mornings before exams or lectures rushed?"), options: [tr("Често", "Often"), tr("Понякога", "Sometimes"), tr("Рядко", "Rarely")], when: (c) => c.age === "under18" || c.age === "18-24" },
  { topic: tr("Кога гримът", "Make-up timing"), question: tr("Гримираш ли се преди или след обличане?", "Do you do make-up before or after getting dressed?"), options: [tr("Преди", "Before"), tr("След", "After"), tr("Зависи", "It depends")], when: (c) => c.kinds.includes("makeup") },
]);

/** Next fallback question not yet asked, or null when the pool runs out. */
export function nextFallbackQuestion(ctx: { gender?: Gender; age?: AgeRange; occasions: Occasion[]; kinds: ActivityKind[] }, askedTopics: string[]): PipQuestion | null {
  const open = POOL().filter((q) => !askedTopics.includes(q.topic));
  // Questions tailored to their answers come before the general ones.
  const found = open.find((q) => q.when?.(ctx)) ?? open.find((q) => !q.when);
  if (!found) return null;
  return { question: found.question, topic: found.topic, options: found.options };
}

/** How many "Pip asks" questions onboarding shows. */
export const PIP_QUESTION_COUNT = 3;
