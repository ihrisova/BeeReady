"use client";

import { useSyncExternalStore } from "react";
import { api, ApiError } from "./api";
import { getState, replaceState, subscribeState } from "./store";
import type { AgeRange, Gender } from "./types";

export interface User {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  disabled: boolean;
  gender: Gender | null;
  ageRange: AgeRange | null;
  createdAt: string;
  lastSeenAt: string | null;
}

export type AuthStatus = "loading" | "authed" | "anon" | "offline";
interface AuthState {
  status: AuthStatus;
  user: User | null;
  /** True once the user's saved app state has been pulled from the server. */
  synced: boolean;
}

let auth: AuthState = { status: "loading", user: null, synced: false };
const SERVER_SNAPSHOT: AuthState = auth;
const listeners = new Set<() => void>();
let started = false;

function set(patch: Partial<AuthState>) {
  auth = { ...auth, ...patch };
  listeners.forEach((l) => l());
}

/* ---------------- Server sync of the app state ---------------- */

let unsubscribeSync: (() => void) | null = null;
let pushTimer: ReturnType<typeof setTimeout> | null = null;

function serialisable() {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { hydrated, ...rest } = getState();
  // Photos stay on this device only; archived chats sync as text and cards.
  return {
    ...rest,
    chat: rest.chat.slice(-60).map((m) => (m.images ? { ...m, images: undefined } : m)),
    chatHistory: rest.chatHistory.slice(0, 30).map((t) => ({ ...t, messages: t.messages.slice(-60).map((m) => (m.images ? { ...m, images: undefined } : m)) })),
  };
}

function schedulePush() {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    void api("/me/state", { method: "PUT", json: { data: serialisable() } }).catch(() => {
      /* offline — localStorage still has it; next change retries */
    });
  }, 1200);
}

async function pullState(user: User) {
  try {
    const res = await api<{ data: Record<string, unknown> | null }>("/me/state");
    const local = serialisable();
    const localOwner = typeof window !== "undefined" ? window.localStorage.getItem("beeready:owner") : null;
    if (res.data && Object.keys(res.data).length) {
      replaceState(res.data);
    } else if (localOwner === user.id || (!localOwner && local.profile)) {
      // First sign-in on a device that already had a local profile: keep it and upload it.
      schedulePush();
    } else {
      replaceState({});
    }
    window.localStorage.setItem("beeready:owner", user.id);
  } catch {
    /* keep local state */
  }
  unsubscribeSync?.();
  unsubscribeSync = subscribeState(schedulePush);
  set({ synced: true });
}

function stopSync() {
  unsubscribeSync?.();
  unsubscribeSync = null;
  if (pushTimer) clearTimeout(pushTimer);
}

/* ---------------- Public API ---------------- */

export async function refreshAuth() {
  try {
    const { user } = await api<{ user: User }>("/auth/me");
    set({ status: "authed", user, synced: false });
    await pullState(user);
  } catch (e) {
    stopSync();
    // Status 0 = fetch failed; 5xx = the Next proxy couldn't reach the backend.
    const unreachable = e instanceof ApiError && (e.status === 0 || e.status >= 500);
    set({ status: unreachable ? "offline" : "anon", user: null, synced: false });
  }
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  void refreshAuth();
}

export async function login(email: string, password: string) {
  const { user } = await api<{ user: User }>("/auth/login", { method: "POST", json: { email, password } });
  set({ status: "authed", user, synced: false });
  await pullState(user);
  return user;
}

export async function signup(name: string, email: string, password: string) {
  const { user } = await api<{ user: User }>("/auth/signup", { method: "POST", json: { name, email, password } });
  set({ status: "authed", user, synced: false });
  await pullState(user);
  return user;
}

/** Save gender / age range on the account (asked in onboarding). */
export async function updateAbout(patch: { gender?: Gender; ageRange?: AgeRange }) {
  if (auth.status !== "authed") return;
  try {
    const { user } = await api<{ user: User }>("/auth/me", { method: "PATCH", json: patch });
    set({ user });
  } catch {
    /* offline: the profile still has it and syncs with the app state */
  }
}

export async function logout() {
  if (pushTimer) {
    clearTimeout(pushTimer);
    await api("/me/state", { method: "PUT", json: { data: serialisable() } }).catch(() => {});
  }
  stopSync();
  await api("/auth/logout", { method: "POST" }).catch(() => {});
  replaceState({});
  try {
    window.localStorage.removeItem("beeready:owner");
  } catch {
    /* ignore */
  }
  set({ status: "anon", user: null, synced: false });
}

/**
 * Anonymous usage count for the admin dashboard: only the type is sent, and the server stores it
 * without the person. Skipped when the person turned "Share anonymous usage" off in Profile.
 */
export function track(type: "routine_started" | "routine_finished") {
  if (auth.status !== "authed" || getState().settings.shareUsage === false) return;
  void api("/events", { method: "POST", json: { type } }).catch(() => {});
}

export function useAuth(): AuthState {
  return useSyncExternalStore(
    (l) => {
      start();
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => auth,
    () => SERVER_SNAPSHOT,
  );
}
