"use client";

import { useSyncExternalStore } from "react";
import type {
  ActiveSession,
  CalendarItem,
  ChatMessage,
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
  settings: { theme: "light", palette: "blossom", mascot: "auto", voiceReplies: true },
};

let state: AppState = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<AppState>) : {};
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
    window.localStorage.setItem(KEY, JSON.stringify({ ...rest, chat }));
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
export function replaceState(saved: Partial<AppState>) {
  load();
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
