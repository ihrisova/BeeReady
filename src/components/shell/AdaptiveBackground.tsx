"use client";

import { useEffect } from "react";
import { project } from "@/lib/scheduler";
import { useApp, useNow } from "@/lib/store";
import { partOfDay } from "@/lib/time";
import { DEFAULT_THEME } from "@/lib/themes";
import { GroveBackdropArt } from "@/components/theme/Ornaments";

export type Atmosphere = "morning" | "afternoon" | "evening" | "night" | "late" | "celebrate";

export function useAtmosphere(): Atmosphere {
  const { session } = useApp();
  const now = useNow();
  if (!now) return "morning";
  if (session?.completedAt) return "celebrate";
  if (session && project(session, now).risk === "late") return "late";
  return partOfDay(now);
}

/**
 * The backdrop: a soft wash in the theme's colours plus the theme's motif
 * (blossom branches for Blossom, honeycomb for Honeycomb, contour lines for Grove). Motifs are toggled
 * in CSS by `data-palette`, so there is no flash before hydration.
 * Changing `data-atmosphere` on <html> nudges the tint (cross-fades via @property).
 */
export function AdaptiveBackground() {
  const atmosphere = useAtmosphere();
  const { settings, hydrated } = useApp();

  useEffect(() => {
    document.documentElement.dataset.atmosphere = atmosphere;
  }, [atmosphere]);

  useEffect(() => {
    if (!hydrated) return;
    // Dark is strictly opt-in; legacy "auto" now means light.
    const next = settings.theme === "dark" ? "dark" : "light";
    if (document.documentElement.dataset.theme !== next) document.documentElement.dataset.theme = next;
    const palette = settings.palette ?? DEFAULT_THEME;
    if (document.documentElement.dataset.palette !== palette) document.documentElement.dataset.palette = palette;
  }, [settings.theme, settings.palette, hydrated]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* Warm wash */}
      <div
        className="absolute inset-0 transition-[background] duration-[2400ms]"
        style={{
          background:
            "radial-gradient(70vmax 50vmax at 100% 0%, var(--glow-1), transparent 60%), radial-gradient(60vmax 50vmax at 0% 100%, var(--glow-3), transparent 65%), var(--paper)",
          opacity: "var(--glow-strength)",
        }}
      />
      {/* Blossom motif: a faint comb plus blossom sprigs in two corners */}
      <div data-motif="blossom" className="absolute inset-0">
        <div className="absolute inset-0" style={{ maskImage: CORNER_MASK, WebkitMaskImage: CORNER_MASK, opacity: 0.7 }}>
          <div className="comb-pattern absolute inset-0" />
        </div>
        <svg className="absolute -right-10 -top-6 hidden w-[300px] opacity-90 sm:block" viewBox="0 0 300 260">
          <Sprig />
        </svg>
        <svg className="absolute -bottom-10 -left-12 w-[200px] rotate-180 opacity-75 sm:w-[260px]" viewBox="0 0 300 260">
          <Sprig />
        </svg>
      </div>
      {/* Honeycomb motif, strongest in the corners, fading out behind content */}
      <div data-motif="honeycomb" className="absolute inset-0">
      <div
        className="absolute inset-0"
        style={{
          maskImage: "radial-gradient(60vmax 45vmax at 100% 0%, #000 0%, transparent 70%), radial-gradient(55vmax 45vmax at 0% 100%, #000 0%, transparent 70%)",
          WebkitMaskImage: "radial-gradient(60vmax 45vmax at 100% 0%, #000 0%, transparent 70%), radial-gradient(55vmax 45vmax at 0% 100%, #000 0%, transparent 70%)",
        }}
      >
        <div className="comb-pattern absolute inset-0" />
      </div>
      {/* A few filled cells, like honey drops in the comb */}
      <svg className="absolute -right-6 top-24 hidden w-[160px] opacity-90 sm:block" viewBox="0 0 112 130">
        <Cell x={28} y={0} fill="var(--honey-soft)" />
        <Cell x={56} y={48.5} fill="var(--honey-2)" />
        <Cell x={0} y={48.5} fill="var(--paper-3)" />
      </svg>
      <svg className="absolute -left-4 bottom-28 w-[110px] opacity-80" viewBox="0 0 112 130">
        <Cell x={0} y={0} fill="var(--honey-soft)" />
        <Cell x={28} y={48.5} fill="var(--paper-3)" />
      </svg>
      </div>
      {/* Grove motif: contour rings in the corners, a faint pine line along the bottom */}
      <div data-motif="grove" className="absolute inset-0">
        <svg className="absolute right-0 top-0 w-[340px] opacity-90 sm:w-[460px]" viewBox="0 0 300 160">
          <GroveBackdropArt />
        </svg>
        <svg className="absolute bottom-0 left-0 w-[260px] rotate-180 opacity-70 sm:w-[360px]" viewBox="0 0 300 160">
          <GroveBackdropArt />
        </svg>
        <div className="absolute inset-x-0 bottom-0 h-[220px] opacity-[0.5]" style={{ background: "linear-gradient(to top, var(--glow-1), transparent)" }} />
      </div>
    </div>
  );
}

function Cell({ x, y, fill }: { x: number; y: number; fill: string }) {
  return <path transform={`translate(${x} ${y})`} d="M28 2 L54 17 L54 47.5 L28 62.5 L2 47.5 L2 17 Z" fill={fill} stroke="var(--line-strong)" strokeWidth="1.2" strokeLinejoin="round" />;
}

const CORNER_MASK = "radial-gradient(60vmax 45vmax at 100% 0%, #000 0%, transparent 70%), radial-gradient(55vmax 45vmax at 0% 100%, #000 0%, transparent 70%)";

/** A cherry-blossom branch reaching in from the top-right corner. */
function Sprig() {
  return (
    <g>
      <path d="M300 18 C250 30 214 52 180 84 C150 112 120 128 74 140" stroke="var(--ink-2)" strokeOpacity="0.35" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M214 56 C204 82 206 104 218 130" stroke="var(--ink-2)" strokeOpacity="0.3" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M150 112 C138 96 120 88 98 88" stroke="var(--ink-2)" strokeOpacity="0.3" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <Flower x={182} y={80} r={16} />
      <Flower x={218} y={128} r={13} />
      <Flower x={98} y={88} r={12} />
      <Flower x={76} y={140} r={15} />
      <Flower x={250} y={36} r={11} />
      <Bud x={130} y={124} />
      <Bud x={236} y={60} />
      <Bud x={60} y={152} />
    </g>
  );
}

function Flower({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="0" cy={-r * 0.55} rx={r * 0.42} ry={r * 0.6} transform={`rotate(${a})`} fill="var(--paper-3)" stroke="var(--honey)" strokeOpacity="0.55" strokeWidth="1" />
      ))}
      <circle r={r * 0.22} fill="var(--honey-deep)" opacity="0.55" />
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx={round(Math.sin((a * Math.PI) / 180) * r * 0.36)} cy={round(-Math.cos((a * Math.PI) / 180) * r * 0.36)} r="1.1" fill="var(--pollen)" opacity="0.8" />
      ))}
    </g>
  );
}

function Bud({ x, y }: { x: number; y: number }) {
  return <ellipse cx={x} cy={y} rx="4.5" ry="6" fill="var(--honey-2)" opacity="0.8" />;
}
const round = (n: number) => Math.round(n * 100) / 100;
