"use client";

import { activitiesFor, KIND, OCCASIONS } from "./activities";
import { sampleHistory } from "./sample";
import { completeCurrent, plausibleActual, rebalance, sessionToHistory, startSession } from "./scheduler";
import { track } from "./auth";
import { getState, localize, setState } from "./store";
import { MIN, uid } from "./time";
import type { Language, ActiveSession, ActivityTemplate, CalendarItem, ChatMessage, ChatThread, Memory, MemoryCategory, Occasion, PlannedEvent, Profile, Routine } from "./types";
import { tr } from "./i18n";

export function completeOnboarding(profile: Profile, memories: Omit<Memory, "id" | "createdAt">[], now: number) {
  const routines: Routine[] = profile.prepFor.slice(0, 4).map((o) => ({
    id: uid("rtn"),
    name: OCCASIONS[o].label,
    occasion: o,
    activities: activitiesFor(o, profile),
    bufferMinutes: profile.bufferMinutes,
  }));
  setState({
    profile,
    routines,
    events: [],
    history: sampleHistory(profile, now),
    memories: memories.map((m) => ({ ...m, id: uid("mem"), createdAt: now })),
    chat: [],
    chatHistory: [],
  });
}

export function addEvent(input: { title: string; occasion: Occasion; at: number; travelMinutes: number; activities: ActivityTemplate[]; bufferMinutes: number }): PlannedEvent {
  const routine: Routine = {
    id: uid("rtn"),
    name: input.title,
    occasion: input.occasion,
    activities: input.activities,
    bufferMinutes: input.bufferMinutes,
  };
  const event: PlannedEvent = {
    id: uid("evt"),
    title: input.title,
    occasion: input.occasion,
    at: input.at,
    travelMinutes: input.travelMinutes,
    routineId: routine.id,
  };
  setState((s) => ({
    routines: [...s.routines, routine],
    events: [...s.events, event].sort((a, b) => a.at - b.at),
  }));
  return event;
}

export function removeEvent(id: string) {
  setState((s) => ({ events: s.events.filter((e) => e.id !== id) }));
}

export function beginRoutine(input: {
  title: string;
  occasion: Occasion;
  eventAt: number;
  travelMinutes: number;
  activities: ActivityTemplate[];
  bufferMinutes: number;
  eventId?: string;
}) {
  const now = Date.now();
  const session = startSession({ ...input, activities: input.activities.map((a) => ({ ...a, id: uid("act") })), now });
  setState({ session });
  track("routine_started");
  return session;
}

export function beginEvent(eventId: string) {
  const s = getState();
  const event = s.events.find((e) => e.id === eventId);
  if (!event) return null;
  const routine = s.routines.find((r) => r.id === event.routineId);
  return beginRoutine({
    title: event.title,
    occasion: event.occasion,
    eventAt: event.at,
    travelMinutes: event.travelMinutes,
    activities: routine?.activities ?? activitiesFor(event.occasion, s.profile),
    bufferMinutes: routine?.bufferMinutes ?? s.profile?.bufferMinutes ?? 10,
    eventId,
  });
}

export function updateSession(session: ActiveSession | null) {
  setState({ session });
}

/** Complete the active step; auto-rebalance if the user ran over. */
export function completeStep(): { session: ActiveSession; rebalanced: boolean } | null {
  const s = getState().session;
  if (!s) return null;
  const now = Date.now();
  let next = completeCurrent(s, now);
  let rebalanced = false;
  if (!next.completedAt) {
    const r = rebalance(next, now);
    if (r) {
      const done = s.activities.find((a) => a.status === "active");
      const over = done?.startedAt ? Math.round((now - done.startedAt) / MIN - done.minutes) : 0;
      r.change.reason = over > 0 ? tr(`${done?.label} отне ${over} мин повече, затова съкратих оставащото, за да си навреме.`, `${done?.label} took ${over} min longer, so I shortened what's left to keep you on time.`) : r.change.reason;
      next = r.session;
      rebalanced = true;
    }
  }
  setState({ session: next });
  return { session: next, rebalanced };
}

/** Archive the session into history and let Pip learn from it. */
export function finishSession() {
  const s = getState();
  if (!s.session) return;
  const now = Date.now();
  const entry = sessionToHistory(s.session, now);
  track("routine_finished");
  let profile = s.profile;
  const learned: Memory[] = [];
  if (profile) {
    const activities = profile.activities.map((a) => ({ ...a }));
    for (const act of entry.activities) {
      const p = activities.find((x) => x.kind === act.kind);
      if (!p || !plausibleActual(act.planned, act.actual)) continue;
      const smoothed = Math.round(p.minutes * 0.7 + act.actual * 0.3);
      if (Math.abs(act.actual - act.planned) >= 4) {
        learned.push({
          id: uid("mem"),
          text: tr(`${act.label} обикновено ти отнема около ${act.actual} мин, а не ${act.planned}.`, `${act.label} usually takes you about ${act.actual} min, not ${act.planned}.`),
          category: "timing",
          source: "learned",
          createdAt: now,
        });
      }
      p.minutes = smoothed;
    }
    profile = { ...profile, activities };
  }
  setState({
    session: null,
    profile,
    history: [entry, ...s.history],
    events: s.session.eventId ? s.events.filter((e) => e.id !== s.session!.eventId) : s.events,
    memories: [...learned, ...s.memories.filter((m) => !learned.some((l) => l.text === m.text))],
  });
}

export function abandonSession() {
  setState({ session: null });
}

export function addMemory(text: string, category: MemoryCategory, source: Memory["source"] = "you") {
  setState((s) => ({ memories: [{ id: uid("mem"), text, category, source, createdAt: Date.now() }, ...s.memories] }));
}

export function updateMemory(id: string, patch: Partial<Memory>) {
  setState((s) => ({ memories: s.memories.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));
}

export function forgetMemory(id: string) {
  setState((s) => ({ memories: s.memories.filter((m) => m.id !== id) }));
}

export function pushMessage(m: Omit<ChatMessage, "id" | "at">): ChatMessage {
  const msg: ChatMessage = { ...m, id: uid("msg"), at: Date.now() };
  setState((s) => ({ chat: [...s.chat, msg] }));
  return msg;
}

export function patchMessage(id: string, patch: (m: ChatMessage) => ChatMessage) {
  setState((s) => ({ chat: s.chat.map((m) => (m.id === id ? patch(m) : m)) }));
}

/** Title for an archived chat: the person's first message, shortened. */
function threadTitle(chat: ChatMessage[]): string {
  const first = chat.find((m) => m.role === "user")?.text ?? chat[0]?.text ?? tr("Разговор", "Chat");
  const t = first.replace(/\s+/g, " ").trim();
  return t.length > 60 ? `${t.slice(0, 57).trimEnd()}…` : t;
}

function archive(chat: ChatMessage[]): ChatThread | null {
  if (!chat.some((m) => m.role === "user")) return null;
  return {
    id: uid("thr"),
    title: threadTitle(chat),
    startedAt: chat[0].at,
    updatedAt: chat[chat.length - 1].at,
    messages: chat.map((m) => (m.images ? { ...m, images: undefined } : m)),
  };
}

/** Start a new conversation; the current one is kept in chat history. */
export function newChat() {
  setState((s) => {
    const t = archive(s.chat);
    return { chat: [], chatHistory: t ? [t, ...s.chatHistory].slice(0, 30) : s.chatHistory };
  });
}

/** Re-open an earlier conversation. The current one goes into history first. */
export function openChat(id: string) {
  setState((s) => {
    const pick = s.chatHistory.find((t) => t.id === id);
    if (!pick) return {};
    const current = archive(s.chat);
    const rest = s.chatHistory.filter((t) => t.id !== id);
    return { chat: pick.messages, chatHistory: current ? [current, ...rest].slice(0, 30) : rest };
  });
}

export function deleteChat(id: string) {
  setState((s) => ({ chatHistory: s.chatHistory.filter((t) => t.id !== id) }));
}

/** Clear the current conversation without keeping it. */
export function clearChat() {
  setState({ chat: [] });
}

export function updateProfile(patch: Partial<Profile>) {
  setState((s) => (s.profile ? { profile: { ...s.profile, ...patch } } : {}));
}

export function setActivityEstimate(kind: ActivityTemplate["kind"], minutes: number) {
  setState((s) => {
    if (!s.profile) return {};
    const exists = s.profile.activities.some((a) => a.kind === kind);
    const activities = exists
      ? s.profile.activities.map((a) => (a.kind === kind ? { ...a, minutes } : a))
      : [...s.profile.activities, { id: uid("act"), kind, label: KIND[kind].label, minutes, minMinutes: KIND[kind].minMinutes }];
    return { profile: { ...s.profile, activities } };
  });
}

/* ---------------- Calendar ---------------- */

export function addCalendarItems(items: CalendarItem[]) {
  setState((s) => ({ calendar: [...s.calendar, ...items] }));
}

export function updateCalendarItem(id: string, patch: Partial<CalendarItem>) {
  setState((s) => ({ calendar: s.calendar.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
}

export function removeCalendarItem(id: string) {
  setState((s) => ({ calendar: s.calendar.filter((c) => c.id !== id) }));
}

/** Tick a block off (or un-tick it) for one date. */
export function toggleCalendarDone(id: string, key: string) {
  setState((s) => ({
    calendar: s.calendar.map((c) => {
      if (c.id !== id) return c;
      const done = new Set(c.doneOn ?? []);
      if (done.has(key)) done.delete(key);
      else done.add(key);
      return { ...c, doneOn: [...done].slice(-120) };
    }),
  }));
}

export function removeSampleCalendar() {
  setState((s) => ({ calendar: s.calendar.filter((c) => c.source !== "sample") }));
}

/* ---------------- Language ---------------- */

/** Switch the app language; default labels and sample titles saved as text follow along. */
export function setLanguage(lang: Language) {
  setState((s) => ({ ...localize(s, lang), settings: { ...s.settings, language: lang } }));
}
