"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Search, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { getState } from "@/lib/store";
import type { ActivityKind, Occasion } from "@/lib/types";
import { pinterestUrl } from "./pinterest";
import { tr } from "@/lib/i18n";

/**
 * Pinterest ideas that come to you. For a step (make-up for a date, 10 min)
 * the backend predicts Pinterest search phrases (LLM when configured, rules
 * otherwise) and runs them through Pinterest's official search API. Without
 * API access, Pip's predicted searches are shown as tiles that open Pinterest.
 */

export interface Pin {
  id: string;
  title: string | null;
  description: string | null;
  imageUrl: string;
  width: number | null;
  height: number | null;
  dominantColor: string | null;
  link: string;
}
interface SearchResult {
  configured: boolean;
  query: string;
  pins: Pin[];
  searchUrl: string;
  error?: string;
}
interface IdeasResult {
  queries: string[];
  source: "llm" | "rules";
  relevant: boolean;
}
export interface IdeaInput {
  kind: ActivityKind;
  label: string;
  occasion?: Occasion;
  eventTitle?: string;
  minutes?: number;
}

/* ---------------- Data (module caches so revisits are instant) ---------------- */

const ideaCache = new Map<string, Promise<IdeasResult>>();
const searchCache = new Map<string, Promise<SearchResult>>();

function predict(input: IdeaInput): Promise<IdeasResult> {
  const s = getState();
  const body = {
    ...input,
    style: s.profile ? { makeupStyle: s.profile.makeupStyle, hairEffort: s.profile.hairEffort } : undefined,
    memories: s.memories
      .filter((m) => m.category === "style" || m.category === "preference")
      .slice(0, 8)
      .map((m) => m.text.slice(0, 200)),
  };
  const key = JSON.stringify(body);
  let p = ideaCache.get(key);
  if (!p) {
    p = api<IdeasResult>("/inspiration/ideas", { method: "POST", json: body }).catch((e) => {
      ideaCache.delete(key);
      throw e;
    });
    ideaCache.set(key, p);
  }
  return p;
}

export function searchPins(q: string): Promise<SearchResult> {
  const key = q.trim().toLowerCase();
  let p = searchCache.get(key);
  if (!p) {
    p = api<SearchResult>(`/inspiration/search?q=${encodeURIComponent(q.trim())}&limit=24`).catch((e) => {
      searchCache.delete(key);
      throw e;
    });
    searchCache.set(key, p);
  }
  return p;
}

export function usePredictedQueries(input: IdeaInput | null) {
  const [state, setState] = useState<{ key: string; data: IdeasResult | null; failed: boolean } | null>(null);
  const key = input ? JSON.stringify(input) : "";
  useEffect(() => {
    if (!input) return;
    let alive = true;
    predict(input)
      .then((d) => alive && setState({ key, data: d, failed: false }))
      .catch(() => alive && setState({ key, data: null, failed: true }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state?.key === key ? state : null;
}

export function usePinSearch(q: string | null) {
  const [state, setState] = useState<{ q: string; data: SearchResult | null; failed: boolean } | null>(null);
  useEffect(() => {
    if (!q) return;
    let alive = true;
    searchPins(q)
      .then((d) => alive && setState({ q, data: d, failed: false }))
      .catch(() => alive && setState({ q, data: null, failed: true }));
    return () => {
      alive = false;
    };
  }, [q]);
  return state?.q === q ? state : null;
}

/* ---------------- UI ---------------- */

/** Ideas for the step you're on. Appears by itself; renders nothing for non-visual steps. */
export function StepIdeas({ input, compact = false, className = "" }: { input: IdeaInput; compact?: boolean; className?: string }) {
  const predicted = usePredictedQueries(input);
  const queries = predicted?.data?.relevant ? predicted.data.queries : [];
  const [picked, setPicked] = useState<string | null>(null);
  const q = picked && queries.includes(picked) ? picked : (queries[0] ?? null);
  const search = usePinSearch(q);

  if (!predicted) return compact ? null : <IdeasSkeleton className={className} />;
  if (predicted.failed || !predicted.data?.relevant || !queries.length) return null;

  const pins = search?.data?.pins ?? [];
  const showPins = pins.length > 0;

  return (
    <section aria-label={tr(`Идеи за ${input.label.toLowerCase()}`, `Ideas for ${input.label.toLowerCase()}`)} className={className}>
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow flex items-center gap-1.5">
          <Sparkles className="size-3.5 text-honey-deep" /> {tr(`Идеи за ${input.label.toLowerCase()}`, `Ideas for ${input.label.toLowerCase()}`)}
        </p>
        {q && (
          <a href={search?.data?.searchUrl ?? pinterestUrl(q)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-[12.5px] font-semibold text-amber-ink">
            Pinterest <ArrowUpRight className="size-3.5" />
          </a>
        )}
      </div>
      {queries.length > 1 && (
        <div className="rail -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {queries.map((x) => (
            <button
              key={x}
              onClick={() => setPicked(x)}
              aria-pressed={x === q}
              className={`shrink-0 rounded-full border px-3 py-1 text-[13px] font-medium transition ${x === q ? "border-ink bg-honey text-on-honey" : "border-line-strong bg-card text-ink-2 hover:bg-paper-2"}`}
            >
              {x}
            </button>
          ))}
        </div>
      )}
      <div className="mt-3">
        {!search ? (
          <PinStripSkeleton compact={compact} />
        ) : showPins ? (
          compact ? <PinStrip pins={pins.slice(0, 12)} /> : <PinGrid pins={pins} />
        ) : (
          <QueryTiles queries={queries} compact={compact} />
        )}
      </div>
    </section>
  );
}

/** Horizontal scroller of pins (live screen). */
export function PinStrip({ pins }: { pins: Pin[] }) {
  return (
    <ul className="rail -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-2">
      {pins.map((p) => (
        <li key={p.id} className="w-[132px] shrink-0">
          <PinCard pin={p} />
        </li>
      ))}
    </ul>
  );
}

/** Masonry grid of pins (Inspiration page). */
export function PinGrid({ pins }: { pins: Pin[] }) {
  return (
    <ul className="columns-2 gap-3 sm:columns-3 xl:columns-4 [&>li]:mb-3 [&>li]:break-inside-avoid">
      {pins.map((p) => (
        <li key={p.id}>
          <PinCard pin={p} />
        </li>
      ))}
    </ul>
  );
}

function PinCard({ pin }: { pin: Pin }) {
  const ratio = pin.width && pin.height ? pin.height / pin.width : 1.4;
  return (
    <a href={pin.link} target="_blank" rel="noopener noreferrer" className="group block">
      <span className="block overflow-hidden rounded-[18px] border border-line-strong" style={{ background: pin.dominantColor ?? "var(--paper-2)", aspectRatio: `1 / ${Math.min(2, Math.max(0.7, ratio))}` }}>
        {/* Pinterest-hosted image; next/image would need every pinimg host whitelisted. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={pin.imageUrl} alt={pin.title ?? pin.description ?? tr("Идея от Pinterest", "Idea from Pinterest")} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
      </span>
      {pin.title && <span className="mt-1.5 line-clamp-2 block text-[12.5px] leading-snug text-ink-2">{pin.title}</span>}
    </a>
  );
}

/** When Pinterest search isn't available: Pip's predicted searches, one tap to open. */
function QueryTiles({ queries, compact }: { queries: string[]; compact: boolean }) {
  return (
    <ul className={compact ? "rail -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-2" : "grid grid-cols-2 gap-3 sm:grid-cols-4"}>
      {queries.map((q, i) => (
        <li key={q} className={compact ? "w-[150px] shrink-0" : ""}>
          <a
            href={pinterestUrl(q)}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-[18px] border border-line-strong p-3"
            style={{ background: ["var(--honey-soft)", "var(--paper-3)", "var(--wax)", "var(--paper-2)"][i % 4] }}
          >
            <span aria-hidden className="comb-pattern absolute inset-0 opacity-70" />
            <span className="relative font-display text-[16px] font-bold leading-tight tracking-[-0.02em]">{q}</span>
            <span className="relative mt-1.5 flex items-center gap-1 text-[12px] font-semibold text-amber-ink">
              Open on Pinterest <ArrowUpRight className="size-3.5 transition group-hover:translate-x-0.5" />
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function PinStripSkeleton({ compact }: { compact: boolean }) {
  const n = compact ? 4 : 8;
  return (
    <ul className={compact ? "flex gap-2.5 overflow-hidden" : "grid grid-cols-2 gap-3 sm:grid-cols-4"} aria-label={tr("Зареждам идеи", "Loading ideas")}>
      {Array.from({ length: n }, (_, i) => (
        <li key={i} className={`${compact ? "w-[132px] shrink-0" : ""} aspect-[3/4] animate-pulse rounded-[18px] bg-paper-3/60`} />
      ))}
    </ul>
  );
}

function IdeasSkeleton({ className = "" }: { className?: string }) {
  return (
    <div className={className}>
      <div className="h-4 w-40 animate-pulse rounded-full bg-paper-3/70" />
      <div className="mt-3">
        <PinStripSkeleton compact={false} />
      </div>
    </div>
  );
}

/** Free search inside the app (Inspiration page). */
export function PinterestSearch({ initial = "" }: { initial?: string }) {
  const [draft, setDraft] = useState(initial);
  const [q, setQ] = useState<string | null>(initial || null);
  const res = usePinSearch(q);
  const data = res?.data;
  const message = useMemo(() => {
    if (!q || !res) return null;
    if (res.failed) return tr("Търсенето не е достъпно в момента.", "Search isn't available right now.");
    if (data && !data.configured) return tr("Резултатите от Pinterest в приложението изискват Pinterest API ключ на сървъра. Можеш да отвориш търсенето директно в Pinterest.", "Pinterest results in the app need a Pinterest API key on the server. You can open the search directly in Pinterest.");
    if (data?.error) return tr(`Pinterest отговори: ${data.error}`, `Pinterest replied: ${data.error}`);
    if (data && !data.pins.length) return tr("Няма резултати. Опитай с други думи.", "No results. Try other words.");
    return null;
  }, [q, res, data]);

  return (
    <div>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) setQ(draft.trim());
        }}
        className="surface-2 flex items-center gap-2 rounded-full p-1.5 pl-5"
      >
        <Search className="size-5 shrink-0 text-ink-3" />
        <label htmlFor="pin-q" className="sr-only">
          {tr("Търси в Pinterest", "Search Pinterest")}
        </label>
        <input id="pin-q" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={tr("Потърси визия в Pinterest…", "Search Pinterest for a look…")} className="h-12 min-w-0 flex-1 bg-transparent text-[16px] text-ink placeholder:text-ink-4 focus:outline-none" />
        <button type="submit" disabled={!draft.trim()} className="btn-honey inline-flex h-12 items-center rounded-full px-5 text-[15px] font-semibold disabled:opacity-50">
          {tr("Търси", "Search")}
        </button>
      </form>
      {q && (
        <div className="mt-5">
          {!res ? (
            <PinStripSkeleton compact={false} />
          ) : data?.pins.length ? (
            <PinGrid pins={data.pins} />
          ) : (
            <p className="rounded-[18px] border border-dashed border-line-strong px-4 py-5 text-[14px] text-ink-2">
              {message}{" "}
              <a href={data?.searchUrl ?? pinterestUrl(q)} target="_blank" rel="noopener noreferrer" className="font-semibold text-amber-ink underline decoration-honey decoration-2 underline-offset-4">
                {tr(`Отвори „${q}“ в Pinterest`, `Open “${q}” in Pinterest`)}
              </a>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
