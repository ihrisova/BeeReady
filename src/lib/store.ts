"use client";

import { useSyncExternalStore } from "react";
import { bgActivityLabel, bgRoutineName } from "./activities";
import type {
  ActiveSession,
  CalendarItem,
  ChatMessage,
  ChatThread,
  HistoryEntry,
  Memory,
  PlannedEvent,
  Profile,
  Routine,
  Settings,
} from "./types";

export interface AppState {
  hydrated: boolean;
  profile: Profile | null;
  routines: Routine[];
  events: PlannedEvent[];
  calendar: CalendarItem[];
  session: ActiveSession | null;
  history: HistoryEntry[];
  memories: Memory[];
  chat: ChatMessage[];
  /** Earlier conversations, newest first. */
  chatHistory: ChatThread[];
  settings: Settings;
}

const KEY = "beeready:v1";

const EMPTY: AppState = {
  hydrated: false,
  profile: null,
  routines: [],
  events: [],
  calendar: [],
  session: null,
  history: [],
  memories: [],
  chat: [],
  chatHistory: [],
  settings: { theme: "light", palette: "blossom", mascot: "auto", voiceReplies: true },
};

/** English titles from the sample data shipped before the app switched to Bulgarian. */
const OLD_TITLES: Record<string, string> = {
  "Work morning": "Работна сутрин", "Dinner with friends": "Вечеря с приятели", "Gym before work": "Фитнес преди работа",
  "Date night": "Вечер на среща", "Birthday drinks": "Рожден ден", "Morning routine": "Сутрешна рутина",
  "Travel to university": "Път до университета", Lectures: "Лекции", "Lunch & free time": "Обяд и почивка",
  "Study session": "Учене", "Study mathematics": "Математика", Gym: "Фитнес", "Free time": "Свободно време",
  "Brunch with friends": "Брънч с приятели", "Getting ready": "Приготвяне", "Main building": "Ректорат", Library: "Библиотека",
};
const bgTitle = (t: string) => OLD_TITLES[t] ?? t;

/** Saved data from before the Bulgarian switch: swap default English labels for Bulgarian ones. */
function migrate(saved: Partial<AppState>): Partial<AppState> {
  const acts = <T extends { label: string }>(list: T[] | undefined) => list?.map((a) => ({ ...a, label: bgActivityLabel(a.label) }));
  const out: Partial<AppState> = {
    ...saved,
    profile: saved.profile ? { ...saved.profile, activities: acts(saved.profile.activities) ?? [] } : saved.profile,
    routines: saved.routines?.map((r) => ({ ...r, name: bgTitle(bgRoutineName(r.name)), activities: acts(r.activities) ?? [] })),
    events: saved.events?.map((e) => ({ ...e, title: bgTitle(e.title) })),
    session: saved.session ? { ...saved.session, title: bgTitle(saved.session.title), activities: acts(saved.session.activities) ?? [] } : saved.session,
    history: saved.history?.map((h) => ({ ...h, title: bgTitle(h.title), activities: acts(h.activities) ?? [] })),
    calendar: saved.calendar?.map((c) => (c.source === "sample" ? { ...c, title: bgTitle(c.title), location: c.location ? bgTitle(c.location) : c.location } : c)),
  };
  // Drop keys missing from older saves so they don't overwrite EMPTY's defaults with undefined.
  for (const k of Object.keys(out) as (keyof AppState)[]) if (out[k] === undefined) delete out[k];
  return out;
}

let state: AppState = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    const saved = migrate(raw ? (JSON.parse(raw) as Partial<AppState>) : {});
    state = { ...EMPTY, ...saved, settings: { ...EMPTY.settings, ...saved.settings }, hydrated: true };
  } catch {
    state = { ...EMPTY, hydrated: true };
  }
}

function persist() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { hydrated, ...rest } = state;
    // Keep chat light: only the newest 60 messages, and image thumbnails only on the last 12.
    const chat = rest.chat.slice(-60).map((m, i, all) => (m.images && i < all.length - 12 ? { ...m, images: undefined } : m));
    // Archived chats keep text and cards, never photos, and at most 30 threads.
    const chatHistory = rest.chatHistory.slice(0, 30).map((t) => ({ ...t, messages: t.messages.slice(-60).map((m) => (m.images ? { ...m, images: undefined } : m)) }));
    window.localStorage.setItem(KEY, JSON.stringify({ ...rest, chat, chatHistory }));
  } catch {
    /* storage unavailable (private mode / quota) — keep working in memory */
  }
}

export function getState(): AppState {
  load();
  return state;
}

export function setState(update: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  load();
  const patch = typeof update === "function" ? update(state) : update;
  state = { ...state, ...patch };
  persist();
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      loaded = false;
      load();
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

/** Replace everything except `hydrated` (used when loading a signed-in user's saved state). */
export function replaceState(incoming: Partial<AppState>) {
  load();
  const saved = migrate(incoming);
  state = { ...EMPTY, ...saved, settings: { ...EMPTY.settings, ...saved.settings }, hydrated: true };
  persist();
  listeners.forEach((l) => l());
}

/** Listen to in-app state changes (not cross-tab storage events). */
export function subscribeState(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useApp(): AppState {
  return useSyncExternalStore(subscribe, getState, () => EMPTY);
}

export function resetAll() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  state = { ...EMPTY, hydrated: true };
  listeners.forEach((l) => l());
}

/* ---------------- A ticking clock shared by every component ---------------- */

let now = 0;
const clockListeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function clockSubscribe(l: () => void) {
  clockListeners.add(l);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      clockListeners.forEach((fn) => fn());
    }, 1000);
  }
  return () => {
    clockListeners.delete(l);
    if (!clockListeners.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

function clockSnapshot() {
  if (!now) now = Date.now();
  return now;
}

/** Current time in ms, updated every second. Returns 0 during server render. */
export function useNow(): number {
  return useSyncExternalStore(clockSubscribe, clockSnapshot, () => 0);
}
