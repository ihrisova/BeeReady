"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/api";

/* ---------------- Shared admin types (mirror server/src responses) ---------------- */

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  disabled: boolean;
  createdAt: string;
  lastSeenAt: string | null;
  routinesFinished?: number;
  bugCount?: number;
}
export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
export interface AdminBug {
  id: string;
  userId: string | null;
  title: string;
  description: string;
  severity: "low" | "medium" | "high";
  status: "open" | "in_progress" | "resolved" | "wont_fix";
  page: string | null;
  userAgent: string | null;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
  reporter: { id: string; name: string; email: string } | null;
}
export interface AdminEvent {
  id: string;
  type: string;
  meta: Record<string, unknown> | null;
  createdAt: string;
  user?: { id: string; name: string; email: string } | null;
}

/** Build "path?a=1&b=2", leaving out empty values (the API rejects e.g. severity=""). */
export function withQuery(path: string, params: Record<string, string | number | undefined | null>) {
  const q = Object.entries(params)
    .filter(([, v]) => v !== "" && v !== undefined && v !== null)
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");
  return q ? `${path}?${q}` : path;
}

/* ---------------- Data hook ---------------- */

/** Set by the admin layout once the signed-in user is confirmed as an admin. */
export const AdminReadyContext = createContext(false);

export function useAdminData<T>(rawPath: string | null) {
  const ready = useContext(AdminReadyContext);
  const path = ready ? rawPath : null;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const load = useCallback(async () => {
    if (!path) return;
    const id = ++seq.current;
    setLoading(true);
    try {
      const r = await api<T>(path);
      if (id === seq.current) {
        setData(r);
        setError(null);
      }
    } catch (e) {
      if (id === seq.current) setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  return { data, error, loading, reload: load, setData };
}

/* ---------------- Small UI pieces ---------------- */

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="display text-[36px] leading-none sm:text-[44px]">{title}</h1>
        {subtitle && <p className="mt-2 text-[15px] text-ink-2">{subtitle}</p>}
      </div>
      {actions}
    </header>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`surface-1 rounded-[22px] p-5 ${className}`}>{children}</section>;
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <Card>
      <p className="eyebrow">{label}</p>
      <p className="tabular mt-2 font-display text-[34px] font-bold leading-none tracking-[-0.03em]">{value}</p>
      {sub && <p className="mt-1.5 text-[13px] text-ink-3">{sub}</p>}
    </Card>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <p role="alert" className="rounded-2xl bg-clay/20 px-4 py-3 text-[14px] text-clay-ink">
      {message}{" "}
      {onRetry && (
        <button onClick={onRetry} className="font-semibold underline">
          Retry
        </button>
      )}
    </p>
  );
}

export const STATUS_LABEL: Record<AdminBug["status"], string> = { open: "Open", in_progress: "In progress", resolved: "Resolved", wont_fix: "Won't fix" };
export const STATUS_TONE: Record<AdminBug["status"], string> = {
  open: "bg-honey-soft text-amber-ink",
  in_progress: "bg-mist/40 text-mist-ink",
  resolved: "bg-sage/40 text-sage-ink",
  wont_fix: "bg-ink/10 text-ink-3",
};
export const SEVERITY_TONE: Record<AdminBug["severity"], string> = {
  low: "bg-ink/[0.06] text-ink-2",
  medium: "bg-clay/25 text-clay-ink",
  high: "bg-clay-ink text-white",
};

export function Pill({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${className}`}>{children}</span>;
}

export function Select<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <label className="flex items-center gap-2 text-[13px] text-ink-3">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className="h-10 rounded-full border border-line-strong bg-card px-3 text-[14px] font-medium text-ink focus:outline-none focus:ring-4 focus:ring-honey-soft">
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="mt-4 flex items-center justify-between text-[13px] text-ink-3">
      <span className="tabular">
        {total === 0 ? "0" : `${(page - 1) * pageSize + 1}–${Math.min(total, page * pageSize)}`} of {total}
      </span>
      <div className="flex gap-2">
        <button disabled={page <= 1} onClick={() => onPage(page - 1)} className="h-9 rounded-full border border-line-strong bg-card px-3.5 font-semibold text-ink disabled:opacity-40">
          Previous
        </button>
        <button disabled={page >= pages} onClick={() => onPage(page + 1)} className="h-9 rounded-full border border-line-strong bg-card px-3.5 font-semibold text-ink disabled:opacity-40">
          Next
        </button>
      </div>
    </div>
  );
}

export function ago(iso: string | null): string {
  if (!iso) return "never";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export const EVENT_LABEL: Record<string, string> = {
  signup: "Signed up",
  login: "Signed in",
  routine_started: "Started a routine",
  routine_finished: "Finished a routine",
  bug_reported: "Reported a bug",
  pip_chat: "Chatted with Pip",
};
