"use client";

import { useEffect } from "react";
import { motion, useReducedMotion, useSpring, useTransform } from "motion/react";
import { KIND } from "@/lib/activities";
import { clockParts, MIN } from "@/lib/time";
import type { ActiveSession, SessionActivity } from "@/lib/types";

/**
 * The Honey Dial — BeeReady's signature.
 * The whole ring is this routine, from the moment you started to the moment
 * you need to leave. Each step is an arc sized by its time; the honey bead
 * (Pip's pollen) travels round as time passes. When the plan changes, arcs
 * spring to their new positions so you can see what moved.
 */
export function CircularSchedule({
  session,
  now,
  size = 360,
  highlight = [],
  children,
}: {
  session: ActiveSession;
  now: number;
  size?: number;
  /** Activity ids that just changed — they glow briefly. */
  highlight?: string[];
  children?: React.ReactNode;
}) {
  const stroke = size * 0.062;
  const r = size / 2 - stroke * 1.4;
  const C = 2 * Math.PI * r;
  const cx = size / 2;

  // Lay steps out in time: real times for finished/active steps, projected for the rest.
  const segs: { a: SessionActivity; start: number; end: number }[] = [];
  let cursor = session.startedAt;
  for (const a of session.activities) {
    if (a.status === "skipped") {
      segs.push({ a, start: cursor, end: cursor });
      continue;
    }
    let start = cursor;
    let end: number;
    if (a.status === "done") {
      start = a.startedAt ?? cursor;
      end = a.completedAt ?? start + a.minutes * MIN;
    } else if (a.status === "active") {
      start = a.startedAt ?? cursor;
      end = Math.max(start + a.minutes * MIN, now + (now - start > a.minutes * MIN ? MIN : 0));
    } else {
      start = Math.max(cursor, now);
      end = start + a.minutes * MIN;
    }
    cursor = end;
    segs.push({ a, start, end });
  }
  const finish = cursor;
  const total = Math.max(session.leaveAt, finish) - session.startedAt;
  const frac = (t: number) => Math.max(0, Math.min(1, (t - session.startedAt) / total));
  const nowF = frac(now);
  const leaveF = frac(session.leaveAt);
  const late = finish > session.leaveAt;

  const capAngle = stroke / 2 / r; // radians eaten by a round cap
  const gap = 0.004;
  const capF = capAngle / (2 * Math.PI) + gap;

  return (
    <div className="@container relative aspect-square w-full">
      <svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`} className="overflow-visible" aria-hidden>
        <defs>
          <filter id="dial-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation={stroke * 0.35} />
          </filter>
        </defs>

        {/* Clock face behind the countdown: a flat card with a crisp outline */}
        <circle cx={cx} cy={cx} r={r - stroke * 1.05} fill="var(--card)" stroke="var(--line-strong)" strokeWidth="1.5" />
        <circle cx={cx} cy={cx} r={r - stroke * 1.05 - 6} fill="none" stroke="var(--honey-soft)" strokeWidth="1" strokeDasharray="2 6" />

        {/* Track */}
        <circle cx={cx} cy={cx} r={r} fill="none" stroke="var(--ink)" strokeOpacity="0.06" strokeWidth={stroke} />

        {/* Minute ticks: every 5 minutes of the routine */}
        {Array.from({ length: Math.floor(total / (5 * MIN)) + 1 }, (_, i) => {
          const f = (i * 5 * MIN) / total;
          const ang = f * Math.PI * 2 - Math.PI / 2;
          const r1 = r + stroke * 0.85;
          const r2 = r + stroke * (i % 3 === 0 ? 1.25 : 1.05);
          return (
            <line
              key={i}
              x1={cx + Math.cos(ang) * r1}
              y1={cx + Math.sin(ang) * r1}
              x2={cx + Math.cos(ang) * r2}
              y2={cx + Math.sin(ang) * r2}
              stroke="var(--ink)"
              strokeOpacity={i % 3 === 0 ? 0.28 : 0.12}
              strokeWidth={1.2}
              strokeLinecap="round"
            />
          );
        })}

        <g transform={`rotate(-90 ${cx} ${cx})`}>
          {/* Breathing room before leaving */}
          {!late && finish < session.leaveAt && (
            <Arc cx={cx} r={r} C={C} from={frac(finish) + capF} to={leaveF - capF} color="var(--sage)" width={stroke * 0.32} dashed />
          )}
          {/* Overrun past the leave time */}
          {late && <Arc cx={cx} r={r + stroke * 0.95} C={2 * Math.PI * (r + stroke * 0.95)} from={leaveF} to={1} color="var(--clay)" width={stroke * 0.3} />}

          {segs.map(({ a, start, end }) => {
            const s0 = frac(start) + capF;
            const s1 = Math.max(s0, frac(end) - capF);
            const color = KIND[a.kind].color;
            const isActive = a.status === "active";
            const lit = highlight.includes(a.id);
            return (
              <g key={a.id}>
                {lit && <Arc cx={cx} r={r} C={C} from={s0} to={s1} color="var(--honey)" width={stroke * 1.6} opacity={0.55} blur />}
                <Arc cx={cx} r={r} C={C} from={s0} to={s1} color={color} width={stroke} opacity={a.status === "done" ? 0.38 : a.status === "skipped" ? 0 : 1} />
                {isActive && <Arc cx={cx} r={r} C={C} from={s0} to={Math.max(s0, Math.min(s1, nowF))} color="var(--honey)" width={stroke * 0.46} opacity={0.95} />}
              </g>
            );
          })}
        </g>

        {/* Leave marker */}
        <LeaveMarker cx={cx} r={r} stroke={stroke} f={leaveF} label={`${clockParts(session.leaveAt).time}${clockParts(session.leaveAt).period}`} />

        {/* Pollen bead at "now" */}
        <NowBead cx={cx} r={r} f={nowF} stroke={stroke} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

function Arc({
  cx,
  r,
  C,
  from,
  to,
  color,
  width,
  opacity = 1,
  dashed = false,
  blur = false,
}: {
  cx: number;
  r: number;
  C: number;
  from: number;
  to: number;
  color: string;
  width: number;
  opacity?: number;
  dashed?: boolean;
  blur?: boolean;
}) {
  const reduce = useReducedMotion();
  const cfg = reduce ? { stiffness: 1000, damping: 100 } : { stiffness: 90, damping: 18, mass: 0.8 };
  const f = useSpring(from, cfg);
  const t = useSpring(to, cfg);
  useEffect(() => {
    f.set(from);
    t.set(to);
  }, [from, to, f, t]);
  const dash = useTransform(() => `${Math.max(0, t.get() - f.get()) * C} ${C}`);
  const offset = useTransform(() => -f.get() * C);

  if (dashed) {
    // Dotted "breathing room": static pattern, recomputed when the plan changes.
    const len = Math.max(0, to - from) * C;
    const step = width * 1.9;
    const n = Math.max(1, Math.floor(len / step));
    return (
      <circle
        cx={cx}
        cy={cx}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeOpacity={opacity}
        strokeDasharray={`${"0.1 " + step + " "}`.repeat(n) + `0 ${C}`}
        strokeDashoffset={-from * C}
      />
    );
  }
  return (
    <motion.circle
      cx={cx}
      cy={cx}
      r={r}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeOpacity={opacity}
      filter={blur ? "url(#dial-glow)" : undefined}
      style={{ strokeDasharray: dash, strokeDashoffset: offset }}
    />
  );
}

function NowBead({ cx, r, f, stroke }: { cx: number; r: number; f: number; stroke: number }) {
  const reduce = useReducedMotion();
  const angle = useSpring(f * 360, reduce ? { stiffness: 1000, damping: 100 } : { stiffness: 60, damping: 20 });
  useEffect(() => {
    angle.set(f * 360);
  }, [f, angle]);
  const bx = useTransform(angle, (a) => cx + Math.cos(((a - 90) * Math.PI) / 180) * r);
  const by = useTransform(angle, (a) => cx + Math.sin(((a - 90) * Math.PI) / 180) * r);
  const hx = useTransform(bx, (x) => x - stroke * 0.18);
  const hy = useTransform(by, (y) => y - stroke * 0.18);
  return (
    <g>
      <motion.circle cx={bx} cy={by} r={stroke * 0.66} fill="var(--honey)" stroke="var(--outline)" strokeWidth={2} />
      <motion.circle cx={hx} cy={hy} r={stroke * 0.14} fill="#fff" opacity="0.9" />
    </g>
  );
}

function LeaveMarker({ cx, r, stroke, f }: { cx: number; r: number; stroke: number; f: number; label?: string }) {
  const ang = f * Math.PI * 2 - Math.PI / 2;
  const r1 = r - stroke * 0.8;
  const r2 = r + stroke * 1.5;
  return (
    <g>
      <line x1={cx + Math.cos(ang) * r1} y1={cx + Math.sin(ang) * r1} x2={cx + Math.cos(ang) * r2} y2={cx + Math.sin(ang) * r2} stroke="var(--ink)" strokeWidth={2.5} strokeLinecap="round" />

    </g>
  );
}
