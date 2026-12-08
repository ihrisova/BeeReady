"use client";

import { useId, useState } from "react";
import { locale, tr } from "@/lib/i18n";

export interface DayPoint {
  date: string;
  count: number;
}

const W = 640;
const H = 200;
const PAD = { top: 16, right: 8, bottom: 26, left: 32 };

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}
const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(locale(), { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * One-series daily chart (bars or line+area) in honey, with a recessive grid,
 * a per-day hover target and a tooltip. Single series → no legend; the card
 * title names it. A hidden table gives screen readers the numbers.
 */
export function DayChart({ data, kind = "bar", unit, label }: { data: DayPoint[]; kind?: "bar" | "line"; unit: [string, string]; label: string }) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...data.map((d) => d.count)));
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const step = iw / Math.max(1, data.length);
  const x = (i: number) => PAD.left + step * i + step / 2;
  const y = (v: number) => PAD.top + ih - (v / max) * ih;
  const ticks = [0, max / 2, max];
  const linePath = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.count).toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${x(data.length - 1).toFixed(1)} ${PAD.top + ih} L${x(0).toFixed(1)} ${PAD.top + ih} Z`;
  const h = hover !== null ? data[hover] : null;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${label}, last ${data.length} days`} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={`${id}-a`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--honey)" stopOpacity="0.35" />
            <stop offset="1" stopColor="var(--honey)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth="1" />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--ink-3)" className="tabular">
              {Number.isInteger(t) ? t : t.toFixed(1)}
            </text>
          </g>
        ))}
        {data.map((d, i) =>
          i % 7 === data.length % 7 || i === data.length - 1 ? (
            <text key={d.date} x={x(i)} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--ink-3)">
              {fmtDay(d.date)}
            </text>
          ) : null,
        )}
        {kind === "bar" ? (
          data.map((d, i) => {
            const bw = Math.max(2, step - 2);
            const top = y(d.count);
            const hgt = PAD.top + ih - top;
            return hgt > 0 ? (
              <path
                key={d.date}
                d={`M${x(i) - bw / 2} ${PAD.top + ih} V${top + Math.min(4, hgt)} q0 -${Math.min(4, hgt)} ${Math.min(4, bw / 2)} -${Math.min(4, hgt)} H${x(i) + bw / 2 - Math.min(4, bw / 2)} q${Math.min(4, bw / 2)} 0 ${Math.min(4, bw / 2)} ${Math.min(4, hgt)} V${PAD.top + ih} Z`}
                fill={hover === i ? "var(--honey-deep)" : "var(--honey)"}
              />
            ) : null;
          })
        ) : (
          <>
            <path d={areaPath} fill={`url(#${id}-a)`} />
            <path d={linePath} fill="none" stroke="var(--honey-deep)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {h && hover !== null && (
              <>
                <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + ih} stroke="var(--line-strong)" strokeWidth="1" />
                <circle cx={x(hover)} cy={y(h.count)} r="4.5" fill="var(--honey-deep)" stroke="var(--card)" strokeWidth="2" />
              </>
            )}
          </>
        )}
        <line x1={PAD.left} x2={W - PAD.right} y1={PAD.top + ih} y2={PAD.top + ih} stroke="var(--line-strong)" strokeWidth="1" />
        {/* Hit targets: full column per day */}
        {data.map((d, i) => (
          <rect key={d.date} x={PAD.left + step * i} y={PAD.top} width={step} height={ih} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      {h && hover !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-xl border border-line-strong bg-card px-3 py-1.5 text-[12.5px] shadow-2"
          style={{ left: `${(x(hover) / W) * 100}%` }}
        >
          <p className="text-ink-3">{fmtDay(h.date)}</p>
          <p className="tabular font-semibold text-ink">
            {h.count} {h.count === 1 ? unit[0] : unit[1]}
          </p>
        </div>
      )}
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <th scope="row">{d.date}</th>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Horizontal bars for a short ranked list (one series, values labeled). */
export function RankBars({ items }: { items: { label: string; value: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="text-[14px] text-ink-3">{tr("Още няма нищо.", "Nothing yet.")}</p>;
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.label}>
          <div className="flex justify-between text-[13.5px]">
            <span className="text-ink-2">{i.label}</span>
            <span className="tabular font-semibold">{i.value}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-ink/[0.06]">
            <div className="h-2 rounded-full bg-honey" style={{ width: `${(i.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
