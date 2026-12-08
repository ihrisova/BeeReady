/**
 * Pip's on-device brain: a small, deterministic intent engine.
 * It turns what the user says into structured cards (schedules, alternatives,
 * estimates, changes, risk, memory confirmations, inspiration) so the UI never
 * depends on free-form text. Anything it doesn't recognise falls back to the
 * hosted LLM (see knowledge-base/architecture/overview.md).
 *
 * The app speaks Bulgarian, so replies are Bulgarian and the parser understands
 * Bulgarian first (English phrases still work). JavaScript's \b does not treat
 * Cyrillic as word characters, so word matching uses Unicode lookarounds (`word`, `stem`).
 */
import { activitiesFor, detectKind, detectOccasion, KIND, makeActivity, OCCASIONS } from "./activities";
import { g, plural } from "./i18n";
import { activeIndex, addActivity, learnedEstimates, planOptions, project, rebalance, recommendedStart, resizeActivity, skipActivity, completeCurrent } from "./scheduler";
import { fmtClock, fmtDuration, MIN } from "./time";
import type { ActiveSession, AssistantCard, HistoryEntry, MascotState, MemoryCategory, Occasion, PlannedEvent, Profile } from "./types";

export interface BrainContext {
  now: number;
  profile: Profile | null;
  session: ActiveSession | null;
  history: HistoryEntry[];
  events?: PlannedEvent[];
}

export interface BrainResult {
  text: string;
  cards?: AssistantCard[];
  mood: MascotState;
  /** A replacement session when the request changed the live routine. */
  session?: ActiveSession;
  /** True when no on-device intent matched — the caller may ask the LLM instead. */
  fallback?: boolean;
}

/* ---------------- Matching helpers (Cyrillic-safe) ---------------- */

/** Whole word(s): `word("още|more")` matches "още" but not "доще". */
const word = (alts: string) => new RegExp(`(?<!\\p{L})(?:${alts})(?!\\p{L})`, "u");
/** Word starting with a stem: `stem("закъсн")` matches "закъснявам", "закъснях". */
const stem = (alts: string) => new RegExp(`(?<!\\p{L})(?:${alts})`, "u");

const EVENING = stem("довечера|вечер|вечеря|парти|купон|среща|tonight|evening|dinner|party|drinks|date");
const MORNING = stem("сутрин|сутринта|morning");
const TOMORROW = stem("утре|tomorrow");

/* ---------------- Parsing helpers ---------------- */

export function parseTime(text: string, now: number): number | null {
  const t = text.toLowerCase();
  // Relative: "след 2 часа", "след половин час", "след час", "in 20 minutes".
  if (/след половин час|in half an hour/u.test(t)) return now + 30 * MIN;
  const rel =
    t.match(/(?:след|in)\s+(един|една|час|an?|\d+(?:[.,]\d+)?)\s*(часа|час|ч|минути|минута|мин|hours?|hrs?|h|minutes?|mins?|m)?(?!\p{L})/u);
  if (rel && (rel[2] || rel[1] === "час")) {
    const n = /^(един|една|час|a|an)$/.test(rel[1]) ? 1 : parseFloat(rel[1].replace(",", "."));
    const unitWord = rel[2] ?? "час";
    const unit = /^(час|ч|h)/.test(unitWord) ? 60 : 1;
    return now + n * unit * MIN;
  }
  // Absolute: "в 8", "в 20:00", "в 7 и 30", "at 8pm", "8:30".
  const abs = t.match(/(?:(?<!\p{L})(?:в|във|за|до|at|for|by)\s+)?(\d{1,2})(?:[:.](\d{2})|\s+и\s+(\d{1,2}))?\s*(am|pm|a\.m\.|p\.m\.|ч\.?|часа)?(?!\d)/u);
  const hasCue =
    word("в|във|до|at|for|by|am|pm").test(t) || stem("довечера|утре|сутрин|вечер|tonight|tomorrow|morning|evening").test(t) || /\d[:.]\d\d/.test(t) || /\d\s*(ч\.?|часа)(?!\p{L})/u.test(t);
  if (abs && hasCue) {
    let h = parseInt(abs[1], 10);
    const m = abs[2] ? parseInt(abs[2], 10) : abs[3] ? parseInt(abs[3], 10) : 0;
    const period = abs[4]?.replace(/\./g, "");
    if (h > 23 || m > 59) return null;
    if (period === "pm" && h < 12) h += 12;
    if (period === "am" && h === 12) h = 0;
    if ((!period || period.startsWith("ч")) && h < 12) {
      // Guess: evening words → pm; small hours in the afternoon → pm. "сутринта" keeps it am.
      if (MORNING.test(t)) {
        /* keep */
      } else if (EVENING.test(t) || /следобед|afternoon/u.test(t)) h += 12;
      else if (h <= 6) h += 12;
    }
    const d = new Date(now);
    d.setHours(h, m, 0, 0);
    if (TOMORROW.test(t) || d.getTime() <= now) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  if (stem("довечера|tonight").test(t)) {
    const d = new Date(now);
    d.setHours(19, 30, 0, 0);
    return d.getTime() > now ? d.getTime() : null;
  }
  return null;
}

function parseMinutes(text: string): number | null {
  const t = text.toLowerCase();
  const m = t.match(/(\d+)\s?(?:more |extra |още )?(?:минути|минута|мин|min|mins|minutes|m)(?!\p{L})/u) ?? t.match(/още\s+(\d+)/u);
  if (m) return parseInt(m[1], 10);
  if (/половин час|half an hour/u.test(t)) return 30;
  if (/четвърт час|quarter of an hour/u.test(t)) return 15;
  if (/малко|няколко|a (few|couple)/u.test(t)) return 5;
  return null;
}

function titleFor(occasion: Occasion, text: string): string {
  const named = text.match(/(?:(?<!\p{L})за|for|to) (?:a |an |my |the )?([\p{L}' ]{3,28}?)(?: в | след | довечера| утре| at| in| tonight| tomorrow|$|[,.!?])/iu);
  if (named) {
    const words = named[1].trim();
    if (!/^(get ready|leave|be|go|plan|ready|да |тръгна|приготв|колко)/i.test(words) && words.split(" ").length <= 4) return capitalise(words);
  }
  return capitalise(OCCASIONS[occasion].label);
}

function capitalise(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function voice(profile: Profile | null) {
  const tone = profile?.coachTone ?? "gentle";
  return {
    ok: tone === "direct" ? "Готово." : tone === "cheerful" ? "Супер!" : "Всичко е наред.",
    calm: tone === "direct" ? "В график си." : tone === "cheerful" ? "Справяш се чудесно — точно в график!" : "Имаш време.",
    tight: tone === "direct" ? "На косъм е. Продължавай." : "Малко е на косъм, но е напълно постижимо.",
    late: tone === "direct" ? "Изоставаш. Ето решението." : "Леко изоставаме — имам план.",
  };
}

/* ---------------- Intents ---------------- */

const SKIP = stem("пропусн|прескоч|махни|махнете|без |нямам време за|skip|drop|forget|no time for|cut");
const MORE_TIME = /(още|повече|допълнителн|more|extra|longer|another|need).*(мин|време|time|min)|още\s+\d+|more time|повече време/u;
const DONE = stem("готов|готова|свърших|приключих|следващ|напред|done|finished|next|move on");
const ADD = stem("добави|add");
const LATE = stem("закъсн|изоставам|бързам|бавн|не смогвам|late|behind|hurry|rushing|slow");
const STATUS = stem("ще успея|ще смогна|навреме ли|как съм|как върви|колко време остава|колко остава|статус|make it|on time|how am i|how's it going|status|time left");
const INSPO = stem("идея|идеи|вдъхнов|pinterest|какво да облека|прическ|визия|inspo|inspiration|idea|what should i wear|hairstyle|look for");
const HOW_LONG = stem("колко време|колко ми отнема|колко отнема|how long");
const PLAN = stem("планирай|план|приготв|подготов|график|рутина|plan|get ready|getting ready|schedule|routine");
const HELLO = /^(здравей|здрасти|здрасте|здр|хей|привет|добро утро|добър ден|добър вечер|hi|hey|hello|good (morning|evening|afternoon))(?!\p{L})/u;
const THANKS = stem("благодар|мерси|thank");
/** Wants Bibi's eyes on their look: "как изглеждам", "провери тоалета ми", "how do I look". */
const LOOK_CHECK = /как (?:изглеждам|ми стои|стои)|(?:провери|виж|погледни|оцени|одобри)(?: ми)? (?:тоалета|визията|грима|косата|прическата|ноктите|дрехите|как изглеждам)|харесва(?:ш)? ли (?:ти )?(?:тоалета|визията|грима|косата)|how do i look|outfit check|check my (?:outfit|look|hair|make-?up)/u;
/** Wants to show Bibi something: "искам да ти покажа", "ще ти пратя снимка", "снимай графика ми". */
const SHOW = /(?:да ти|ще ти|мога ли да ти) (?:покажа|пратя|изпратя|снимам)|(?:виж|погледни) (?:тази |една )?снимка|(?:снимай|снимка на|от снимка) (?:графика|разписанието|смените)|show you|send you a (?:photo|picture)/u;
const SCHEDULE_WORDS = stem("график|разписани|смени|timetable|rota|schedule");

/* ---------------- The brain ---------------- */

export function think(input: string, ctx: BrainContext): BrainResult {
  const text = input.trim();
  const t = text.toLowerCase();
  const v = voice(ctx.profile);
  const s = ctx.session;
  const ready = g(ctx.profile?.gender, "готова", "готов");

  if (!text) return { text: "Слушам те, когато си готова.", mood: "idle" };

  /* ---- Bibi asks to see a photo ---- */
  if (LOOK_CHECK.test(t)) {
    const step = s && !s.completedAt ? s.activities.find((a) => a.status === "active") : undefined;
    const what = /грим|make-?up/u.test(t) ? "грима ти" : /кос|прическ|hair/u.test(t) ? "косата ти" : /нокт|nails/u.test(t) ? "ноктите ти" : step && ["makeup", "hair", "nails"].includes(step.kind) ? `${step.label.toLowerCase()}` : "тоалета ти";
    return {
      text: `С удоволствие! Покажи ми ${what} и ще ти кажа честно какво мисля.`,
      mood: "listening",
      cards: [{ type: "photo-request", asked: what, purpose: "look" }],
    };
  }
  if (SHOW.test(t)) {
    const schedule = SCHEDULE_WORDS.test(t);
    return {
      text: schedule ? "Супер, снимай графика и ще го добавя в календара ти." : "Давай, покажи ми! Ще погледна и ще помогна.",
      mood: "listening",
      cards: [{ type: "photo-request", asked: schedule ? "графика ти" : "снимката", purpose: schedule ? "schedule" : "any" }],
    };
  }

  /* ---- Live routine commands: short answers only ---- */
  if (s && !s.completedAt) {
    const kind = detectKind(t);
    const target = kind ? s.activities.find((a) => a.kind === kind && (a.status === "upcoming" || a.status === "active")) : undefined;
    // Named a step that isn't (or is no longer) in this routine: say so, never touch another step.
    const missingNamed = kind && !target && !ADD.test(t) ? KIND[kind].label : null;
    if (missingNamed && (SKIP.test(t) || MORE_TIME.test(t))) {
      return { text: `${missingNamed} вече не е в тази рутина, затова не промених нищо.`, mood: "idle" };
    }

    if (SKIP.test(t)) {
      const victim = target ?? s.activities[activeIndex(s)];
      if (!victim) return { text: "Няма какво повече да пропуснем.", mood: "idle" };
      const next = skipActivity(s, victim.id, ctx.now);
      return { text: `Пропуснах ${victim.label.toLowerCase()}. ${v.ok}`, mood: "speaking", session: next, cards: [{ type: "change", change: next.changes[next.changes.length - 1] }] };
    }

    if (MORE_TIME.test(t)) {
      const victim = target ?? s.activities[activeIndex(s)];
      if (!victim) return { text: "В момента нищо не тече.", mood: "idle" };
      const add = parseMinutes(t) ?? 5;
      let next = resizeActivity(s, victim.id, victim.minutes + add, ctx.now, `Поиска още ${add} мин за ${victim.label.toLowerCase()}.`);
      const r = rebalance(next, ctx.now, `За да има време за ${victim.label.toLowerCase()}, съкратих следващите стъпки.`);
      if (r) next = r.session;
      const p = project(next, ctx.now);
      const change = next.changes[next.changes.length - 1];
      const merged = r ? { ...change, deltas: [...s.activities.filter((a) => a.id === victim.id).map((a) => ({ activityId: a.id, label: a.label, from: a.minutes, to: a.minutes + add })), ...change.deltas] } : change;
      return {
        text: `+${add} мин за ${victim.label.toLowerCase()}. ${p.risk === "late" ? "Така ще закъснееш малко." : r ? "Взех време от другаде." : v.calm}`,
        mood: p.risk === "late" ? "concern" : "speaking",
        session: next,
        cards: [{ type: "change", change: merged }],
      };
    }

    if (ADD.test(t) && kind) {
      const act = makeActivity(kind, parseMinutes(t) ?? undefined);
      const next = addActivity(s, act, ctx.now);
      const p = project(next, ctx.now);
      return { text: `Добавих ${act.label.toLowerCase()} — ${act.minutes} мин. ${p.risk === "calm" ? v.calm : v.tight}`, mood: "speaking", session: next, cards: [{ type: "change", change: next.changes[next.changes.length - 1] }] };
    }

    if (STATUS.test(t)) {
      const p = project(s, ctx.now);
      const line = p.risk === "calm" ? v.calm : p.risk === "tight" ? v.tight : v.late;
      return { text: `${line} Ще си ${ready} в ${fmtClock(p.finishAt)}.`, mood: p.risk === "late" ? "concern" : "speaking", cards: [riskCard(s, ctx.now)] };
    }

    if (LATE.test(t)) {
      const r = rebalance(s, ctx.now, "Каза, че изоставаш, затова съкратих оставащото.");
      const p = project(r?.session ?? s, ctx.now);
      return {
        text: r ? `${v.late} Съкратих ${plural(r.change.deltas.length, "стъпка", "стъпки")}.` : p.risk === "calm" ? `Всъщност ${v.calm.charAt(0).toLowerCase()}${v.calm.slice(1)}` : "Няма много за съкращаване — помисли дали да пропуснеш нещо по желание.",
        mood: r || p.risk !== "calm" ? "concern" : "speaking",
        session: r?.session,
        cards: [...(r ? [{ type: "change" as const, change: r.change }] : []), riskCard(r?.session ?? s, ctx.now)],
      };
    }

    if (DONE.test(t)) {
      const cur = s.activities[activeIndex(s)];
      if (!cur) return { text: "Това е всичко!", mood: "success" };
      const next = completeCurrent(s, ctx.now);
      const upcoming = next.activities[activeIndex(next)];
      return {
        text: upcoming ? `Браво. Следва: ${upcoming.label.toLowerCase()}, ${upcoming.minutes} мин.` : `Това е всичко — ${ready} си!`,
        mood: upcoming ? "speaking" : "success",
        session: next,
      };
    }
  }

  /* ---- Remember a preference ---- */
  const pref =
    t.match(/^(?:моля,? )?(?:запомни(?:,? че)?|запиши(?:,? че)?|имай предвид(?:,? че)?) (.+)/u) ??
    t.match(/^(?:please )?(?:remember(?: that)?|note that|fyi,?) (.+)/) ??
    t.match(/^((?:аз )?(?:винаги|никога|обикновено|предпочитам|обичам|мразя|не обичам|трябва ми|не мога|не) .+)/u) ??
    t.match(/^(i (?:always|never|usually|prefer|like to|hate|need|can't|don't)\b.+)/);
  if (pref) {
    const raw = pref[1].replace(/[.!]+$/, "");
    const fact = /^i /.test(raw) ? `You ${raw.slice(2)}` : capitalise(raw.replace(/^аз /u, ""));
    return {
      text: "Да запомня ли това?",
      mood: "listening",
      cards: [{ type: "confirm-memory", text: fact, category: categorise(raw) }],
    };
  }

  /* ---- Inspiration ---- */
  if (INSPO.test(t)) {
    const occasion = detectOccasion(t) ?? "dinner";
    const mins = parseMinutes(t) ?? 15;
    return {
      text: "Ето няколко търсения, съобразени с времето, което имаш.",
      mood: "speaking",
      cards: [{ type: "inspiration", queries: inspirationQueries(occasion, mins, t) }],
    };
  }

  /* ---- Duration estimate ---- */
  if (HOW_LONG.test(t)) {
    const kind = detectKind(t);
    if (kind) {
      const learned = learnedEstimates(ctx.history).find((e) => e.kind === kind);
      const base = ctx.profile?.activities.find((a) => a.kind === kind)?.minutes ?? KIND[kind].minutes;
      const minutes = learned ? learned.actual : base;
      const range: [number, number] = learned ? learned.spread : [Math.round(base * 0.8), Math.round(base * 1.25)];
      return {
        text: `${KIND[kind].label} обикновено ти отнема около ${minutes} минути.`,
        mood: "speaking",
        cards: [{
          type: "estimate",
          label: KIND[kind].label,
          kind,
          minutes,
          range,
          basis: learned ? `Според последните ти ${learned.samples} рутини.` : "Според това, което ми каза при настройката.",
        }],
      };
    }
  }

  /* ---- Plan something ---- */
  const at = parseTime(t, ctx.now);
  const occasion = detectOccasion(t);
  if (at || occasion || PLAN.test(t)) {
    if (!at) {
      return {
        text: occasion ? `${OCCASIONS[occasion].label} — чудесно. В колко часа трябва да си там?` : "С удоволствие ще планирам. Какво е събитието и в колко часа трябва да си там?",
        mood: "listening",
      };
    }
    const occ = occasion ?? "everyday";
    const travel = (t.match(/(\d+)\s?(?:мин|минути|минута|min|minute)s?\.?\s*(?:път|пътуване|разстояние|с кола|пеша|drive|walk|commute|away|travel|journey)/u)?.[1] ??
      t.match(/(?:път|пътуване|на)\s+(\d+)\s?(?:мин|минути)/u)?.[1] ??
      OCCASIONS[occ].travel) as number | string;
    const travelMinutes = Number(travel);
    const acts = activitiesFor(occ, ctx.profile);
    const buffer = ctx.profile?.bufferMinutes ?? 10;
    const startAt = recommendedStart(at, travelMinutes, acts, buffer);
    const leaveAt = at - travelMinutes * MIN;
    const title = titleFor(occ, text);
    const lead = (startAt - ctx.now) / MIN;
    const cards: AssistantCard[] = [{ type: "schedule", title, occasion: occ, eventAt: at, leaveAt, travelMinutes, activities: acts, bufferMinutes: buffer, startAt }];
    let line: string;
    if (lead < -5) {
      line = `Обичайната ти рутина отнема ${fmtDuration((at - startAt) / MIN)}, така че е на косъм. Ето по-бързи варианти.`;
      cards.push({ type: "alternatives", title, occasion: occ, eventAt: at, leaveAt, travelMinutes, options: planOptions(acts, at, travelMinutes, buffer) });
    } else if (lead < 20) {
      line = `Започни след ${Math.max(0, Math.round(lead))} мин и ще тръгнеш в ${fmtClock(leaveAt)}.`;
    } else {
      line = `Започни в ${fmtClock(startAt)}, за да тръгнеш спокойно в ${fmtClock(leaveAt)}.`;
    }
    const clash = ctx.events?.find((e) => e.at > ctx.now && Math.abs(e.at - at) < 2 * 60 * MIN);
    if (clash) line += ` Внимание: това е близо до ${clash.title} в ${fmtClock(clash.at)}.`;
    return { text: line, mood: lead < -5 || clash ? "concern" : "speaking", cards };
  }

  /* ---- Small talk ---- */
  if (HELLO.test(t)) {
    const name = ctx.profile?.name ? `, ${ctx.profile.name}` : "";
    return { text: `Здравей${name}! Кажи ми за какво се приготвяш и кога — аз ще се погрижа за времето.`, mood: "speaking" };
  }
  if (THANKS.test(t)) return { text: "Винаги!", mood: "success" };

  return {
    text: "Мога да планирам рутина („вечеря в 20:00“), да променя текущата („още 5 минути за косата“), да преценя колко време отнема нещо или да запомня предпочитанията ти.",
    mood: "idle",
    fallback: true,
  };
}

function categorise(text: string): MemoryCategory {
  if (/min|minutes|takes|long|quick|slow|early|late|мин|отнема|бързо|бавно|рано|късно|закъсн/u.test(text)) return "timing";
  if (/wear|outfit|make-?up|hair|nails|style|look|облич|дрех|грим|коса|нокт|стил|визия/u.test(text)) return "style";
  if (/before|after|first|then|always|routine|преди|след|първо|после|винаги|рутина/u.test(text)) return "routine";
  if (/work|kid|dog|partner|commute|live|работ|дете|деца|куче|котка|партньор|живея/u.test(text)) return "life";
  return "preference";
}

export function riskCard(s: ActiveSession, now: number): AssistantCard {
  const p = project(s, now);
  const note =
    p.risk === "calm"
      ? `${Math.round(p.slackMinutes)} мин резерва, преди да тръгнеш.`
      : p.risk === "tight"
        ? `Само ${Math.max(0, Math.round(p.slackMinutes))} мин резерва.`
        : `Около ${Math.round(-p.slackMinutes)} мин закъснение с това темпо.`;
  return { type: "risk", level: p.risk, slackMinutes: p.slackMinutes, finishAt: p.finishAt, leaveAt: s.leaveAt, note };
}

/** Pinterest searches stay in English: that is where the most results are. */
const OCCASION_EN: Record<Occasion, string> = {
  work: "work", date: "date", dinner: "dinner out", gym: "gym", party: "party", school: "school", interview: "interview", travel: "travel", everyday: "everyday",
};

export function inspirationQueries(occasion: Occasion, minutes: number, hint = ""): string[] {
  const speed = minutes <= 10 ? "5 minute" : minutes <= 20 ? "quick" : "";
  const occ = OCCASION_EN[occasion];
  const focus = detectKind(hint);
  const base: string[] = [];
  if (!focus || focus === "hair") base.push(`${speed} ${occ} hairstyles`.trim());
  if (!focus || focus === "makeup") base.push(`${speed} ${occ} makeup look`.trim());
  if (!focus || focus === "outfit") base.push(`${occ} outfit ideas ${new Date().toLocaleString("en", { month: "long" }).toLowerCase()}`);
  if (focus === "nails") base.push(`${speed} ${occ} nails`.trim(), "minimal nail art");
  return base.slice(0, 3);
}
