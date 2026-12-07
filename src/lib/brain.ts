/**
 * Pip's on-device brain: a small, deterministic intent engine.
 * It turns what the user says into structured cards (schedules, alternatives,
 * estimates, changes, risk, memory confirmations, inspiration) so the UI never
 * depends on free-form text. A hosted LLM can replace `think()` later behind
 * the same BrainResult contract (see knowledge-base/architecture/overview.md).
 */
import { activitiesFor, detectKind, detectOccasion, KIND, makeActivity, OCCASIONS } from "./activities";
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

/* ---------------- Parsing helpers ---------------- */

export function parseTime(text: string, now: number): number | null {
  const t = text.toLowerCase();
  const rel = t.match(/in (an?|\d+(?:\.\d+)?) ?(hours?|hrs?|h|minutes?|mins?|m)\b/);
  if (rel) {
    const n = rel[1].startsWith("a") ? 1 : parseFloat(rel[1]);
    const unit = rel[2].startsWith("h") ? 60 : 1;
    return now + n * unit * MIN;
  }
  const abs = t.match(/\b(?:at |for |by )?(\d{1,2})(?::|\.)?(\d{2})? ?(am|pm|a\.m\.|p\.m\.)?\b/);
  const hasCue = /\b(at|for|by|tonight|tomorrow|morning|evening|am|pm|o'?clock)\b/.test(t) || /\d:\d\d/.test(t);
  if (abs && hasCue) {
    let h = parseInt(abs[1], 10);
    const m = abs[2] ? parseInt(abs[2], 10) : 0;
    const period = abs[3]?.replace(/\./g, "");
    if (h > 23 || m > 59) return null;
    if (period === "pm" && h < 12) h += 12;
    if (period === "am" && h === 12) h = 0;
    if (!period && h < 12) {
      // Guess: evening words → pm; small hours in the afternoon → pm.
      if (/tonight|evening|dinner|party|drinks|date/.test(t)) h += 12;
      else if (h <= 6) h += 12;
    }
    const d = new Date(now);
    d.setHours(h, m, 0, 0);
    if (/tomorrow/.test(t) || d.getTime() <= now) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  if (/tonight/.test(t)) {
    const d = new Date(now);
    d.setHours(19, 30, 0, 0);
    return d.getTime() > now ? d.getTime() : null;
  }
  return null;
}

function parseMinutes(text: string): number | null {
  const m = text.toLowerCase().match(/(\d+)\s?(?:more |extra )?(?:min|mins|minutes|m)\b/);
  if (m) return parseInt(m[1], 10);
  if (/half an hour/.test(text)) return 30;
  if (/quarter of an hour/.test(text)) return 15;
  if (/a (few|couple)/.test(text)) return 5;
  return null;
}

function titleFor(occasion: Occasion, text: string): string {
  const named = text.match(/(?:for|to) (?:a |an |my |the )?([a-z' ]{3,28}?)(?: at| in| tonight| tomorrow|$|[,.!?])/i);
  if (named) {
    const words = named[1].trim();
    if (!/^(get ready|leave|be|go|plan|ready)/i.test(words) && words.split(" ").length <= 4) return capitalise(words);
  }
  return capitalise(OCCASIONS[occasion].label.replace(/^A |^An /, ""));
}

function capitalise(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function voice(profile: Profile | null) {
  const tone = profile?.coachTone ?? "gentle";
  return {
    ok: tone === "direct" ? "Done." : tone === "cheerful" ? "Lovely!" : "All set.",
    calm: tone === "direct" ? "You're on track." : tone === "cheerful" ? "You're doing great — right on track." : "You've got time.",
    tight: tone === "direct" ? "It's tight. Keep moving." : "It's a little tight, but very doable.",
    late: tone === "direct" ? "You're behind. Here's the fix." : "We're a touch behind — I've got a plan.",
  };
}

/* ---------------- The brain ---------------- */

export function think(input: string, ctx: BrainContext): BrainResult {
  const text = input.trim();
  const t = text.toLowerCase();
  const v = voice(ctx.profile);
  const s = ctx.session;

  if (!text) return { text: "I'm listening whenever you're ready.", mood: "idle" };

  /* ---- Live routine commands: short answers only ---- */
  if (s && !s.completedAt) {
    const kind = detectKind(t);
    const target = kind ? s.activities.find((a) => a.kind === kind && (a.status === "upcoming" || a.status === "active")) : undefined;
    // Named a step that isn't (or is no longer) in this routine: say so, never touch another step.
    const missingNamed = kind && !target && !/\badd\b/.test(t) ? KIND[kind].label : null;
    if (missingNamed && /\b(skip|drop|forget|no time for|cut|more|extra|longer|another|need)\b/.test(t)) {
      return { text: `${missingNamed} isn't left in this routine, so I haven't changed anything.`, mood: "idle" };
    }

    if (/\b(skip|drop|forget|no time for|cut)\b/.test(t)) {
      const victim = target ?? s.activities[activeIndex(s)];
      if (!victim) return { text: "There's nothing left to skip.", mood: "idle" };
      const next = skipActivity(s, victim.id, ctx.now);
      return { text: `Skipped ${victim.label.toLowerCase()}. ${v.ok}`, mood: "speaking", session: next, cards: [{ type: "change", change: next.changes[next.changes.length - 1] }] };
    }

    if (/\b(more|extra|longer|another|need)\b.*\b(min|minutes|time)\b|\bmore time\b/.test(t)) {
      const victim = target ?? s.activities[activeIndex(s)];
      if (!victim) return { text: "Nothing's running right now.", mood: "idle" };
      const add = parseMinutes(t) ?? 5;
      let next = resizeActivity(s, victim.id, victim.minutes + add, ctx.now, `You asked for ${add} more min on ${victim.label.toLowerCase()}.`);
      const r = rebalance(next, ctx.now, `To make room for ${victim.label.toLowerCase()}, I trimmed later steps.`);
      if (r) next = r.session;
      const p = project(next, ctx.now);
      const change = next.changes[next.changes.length - 1];
      const merged = r ? { ...change, deltas: [...s.activities.filter((a) => a.id === victim.id).map((a) => ({ activityId: a.id, label: a.label, from: a.minutes, to: a.minutes + add })), ...change.deltas] } : change;
      return {
        text: `+${add} min on ${victim.label.toLowerCase()}. ${p.risk === "late" ? "That makes you a bit late." : r ? "I shaved time elsewhere." : v.calm}`,
        mood: p.risk === "late" ? "concern" : "speaking",
        session: next,
        cards: [{ type: "change", change: merged }],
      };
    }

    if (/\b(done|finished|next|ready for the next|move on)\b/.test(t)) {
      const cur = s.activities[activeIndex(s)];
      if (!cur) return { text: "That's everything!", mood: "success" };
      const next = completeCurrent(s, ctx.now);
      const upcoming = next.activities[activeIndex(next)];
      return {
        text: upcoming ? `Nice. Next: ${upcoming.label.toLowerCase()}, ${upcoming.minutes} min.` : "That's everything — you're ready!",
        mood: upcoming ? "speaking" : "success",
        session: next,
      };
    }

    if (/\badd\b/.test(t) && kind) {
      const act = makeActivity(kind, parseMinutes(t) ?? undefined);
      const next = addActivity(s, act, ctx.now);
      const p = project(next, ctx.now);
      return { text: `Added ${act.label.toLowerCase()} — ${act.minutes} min. ${p.risk === "calm" ? v.calm : v.tight}`, mood: "speaking", session: next, cards: [{ type: "change", change: next.changes[next.changes.length - 1] }] };
    }

    if (/\b(late|behind|hurry|rushing|slow)\b/.test(t)) {
      const r = rebalance(s, ctx.now, "You said you're running behind, so I trimmed what's left.");
      const p = project(r?.session ?? s, ctx.now);
      return {
        text: r ? `${v.late} I trimmed ${r.change.deltas.length} step${r.change.deltas.length > 1 ? "s" : ""}.` : p.risk === "calm" ? `Actually, ${v.calm.toLowerCase()}` : "There's not much left to trim — consider skipping something optional.",
        mood: r || p.risk !== "calm" ? "concern" : "speaking",
        session: r?.session,
        cards: [...(r ? [{ type: "change" as const, change: r.change }] : []), riskCard(r?.session ?? s, ctx.now)],
      };
    }

    if (/\b(make it|on time|how am i|how('?s| is) it going|status|time left|how long)\b/.test(t)) {
      const p = project(s, ctx.now);
      const line = p.risk === "calm" ? v.calm : p.risk === "tight" ? v.tight : v.late;
      return { text: `${line} You'll be ready by ${fmtClock(p.finishAt)}.`, mood: p.risk === "late" ? "concern" : "speaking", cards: [riskCard(s, ctx.now)] };
    }
  }

  /* ---- Remember a preference ---- */
  const pref = t.match(/^(?:please )?(?:remember(?: that)?|note that|fyi,?) (.+)/) ?? t.match(/^(i (?:always|never|usually|prefer|like to|hate|need|can't|don't)\b.+)/);
  if (pref) {
    const raw = pref[1].replace(/[.!]+$/, "");
    const fact = /^i /.test(raw) ? `You ${raw.slice(2)}` : capitalise(raw);
    return {
      text: "Want me to remember that?",
      mood: "listening",
      cards: [{ type: "confirm-memory", text: fact.replace(/\bmy\b/g, "your").replace(/\bme\b/g, "you"), category: categorise(raw) }],
    };
  }

  /* ---- Inspiration ---- */
  if (/\b(idea|ideas|inspo|inspiration|pinterest|what should i wear|hairstyle|look for)\b/.test(t)) {
    const occasion = detectOccasion(t) ?? "dinner";
    const mins = parseMinutes(t) ?? 15;
    return {
      text: "Here are a few searches tuned to the time you've got.",
      mood: "speaking",
      cards: [{ type: "inspiration", queries: inspirationQueries(occasion, mins, t) }],
    };
  }

  /* ---- Duration estimate ---- */
  if (/\bhow long\b/.test(t)) {
    const kind = detectKind(t);
    if (kind) {
      const learned = learnedEstimates(ctx.history).find((e) => e.kind === kind);
      const base = ctx.profile?.activities.find((a) => a.kind === kind)?.minutes ?? KIND[kind].minutes;
      const minutes = learned ? learned.actual : base;
      const range: [number, number] = learned ? learned.spread : [Math.round(base * 0.8), Math.round(base * 1.25)];
      return {
        text: `${KIND[kind].label} usually takes you about ${minutes} minutes.`,
        mood: "speaking",
        cards: [{
          type: "estimate",
          label: KIND[kind].label,
          kind,
          minutes,
          range,
          basis: learned ? `Based on your last ${learned.samples} routines.` : "From what you told me during setup.",
        }],
      };
    }
  }

  /* ---- Plan something ---- */
  const at = parseTime(t, ctx.now);
  const occasion = detectOccasion(t);
  if (at || occasion || /\b(plan|get ready|getting ready|schedule|routine)\b/.test(t)) {
    if (!at) {
      return {
        text: occasion ? `${OCCASIONS[occasion].label} — lovely. What time do you need to be there?` : "Happy to plan it. What's the event, and what time do you need to be there?",
        mood: "listening",
      };
    }
    const occ = occasion ?? "everyday";
    const travel = (t.match(/(\d+)\s?(?:min|minute)s?\s(?:drive|walk|commute|away|travel|journey)/)?.[1] ?? OCCASIONS[occ].travel) as number | string;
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
      line = `Your usual routine needs ${fmtDuration((at - startAt) / MIN)}, so it's tight. Here are quicker options.`;
      cards.push({ type: "alternatives", title, occasion: occ, eventAt: at, leaveAt, travelMinutes, options: planOptions(acts, at, travelMinutes, buffer) });
    } else if (lead < 20) {
      line = `Start in ${Math.max(0, Math.round(lead))} min and you'll leave by ${fmtClock(leaveAt)}.`;
    } else {
      line = `Start at ${fmtClock(startAt)} to leave relaxed by ${fmtClock(leaveAt)}.`;
    }
    const clash = ctx.events?.find((e) => e.at > ctx.now && Math.abs(e.at - at) < 2 * 60 * MIN);
    if (clash) line += ` Heads up: that's close to ${clash.title} at ${fmtClock(clash.at)}.`;
    return { text: line, mood: lead < -5 || clash ? "concern" : "speaking", cards };
  }

  /* ---- Small talk ---- */
  if (/^(hi|hey|hello|morning|good (morning|evening|afternoon))\b/.test(t)) {
    const name = ctx.profile?.name ? `, ${ctx.profile.name}` : "";
    return { text: `Hi${name}! Tell me what you're getting ready for and when — I'll handle the timing.`, mood: "speaking" };
  }
  if (/thank/.test(t)) return { text: "Any time.", mood: "success" };

  return {
    text: "I can plan a routine (\"dinner at 8\"), adjust a live one (\"5 more minutes for hair\"), estimate times, or remember preferences.",
    mood: "idle",
    fallback: true,
  };
}

function categorise(text: string): MemoryCategory {
  if (/min|minutes|takes|long|quick|slow|early|late/.test(text)) return "timing";
  if (/wear|outfit|make-?up|hair|nails|style|look/.test(text)) return "style";
  if (/before|after|first|then|always|routine/.test(text)) return "routine";
  if (/work|kid|dog|partner|commute|live/.test(text)) return "life";
  return "preference";
}

export function riskCard(s: ActiveSession, now: number): AssistantCard {
  const p = project(s, now);
  const note =
    p.risk === "calm"
      ? `${Math.round(p.slackMinutes)} min spare before you need to leave.`
      : p.risk === "tight"
        ? `Only ${Math.max(0, Math.round(p.slackMinutes))} min of slack.`
        : `About ${Math.round(-p.slackMinutes)} min over at this pace.`;
  return { type: "risk", level: p.risk, slackMinutes: p.slackMinutes, finishAt: p.finishAt, leaveAt: s.leaveAt, note };
}

export function inspirationQueries(occasion: Occasion, minutes: number, hint = ""): string[] {
  const speed = minutes <= 10 ? "5 minute" : minutes <= 20 ? "quick" : "";
  const occ = OCCASIONS[occasion].label.replace(/^A |^An /, "").toLowerCase();
  const focus = detectKind(hint);
  const base: string[] = [];
  if (!focus || focus === "hair") base.push(`${speed} ${occ} hairstyles`.trim());
  if (!focus || focus === "makeup") base.push(`${speed} ${occ} makeup look`.trim());
  if (!focus || focus === "outfit") base.push(`${occ} outfit ideas ${new Date().toLocaleString("en", { month: "long" }).toLowerCase()}`);
  if (focus === "nails") base.push(`${speed} ${occ} nails`.trim(), "minimal nail art");
  return base.slice(0, 3);
}
