/**
 * Theme ornaments. Each theme has its own decorative language, drawn in SVG
 * with role tokens so light/dark both work:
 *
 * - Blossom (women, default): cherry blossom, ribbon bows, hearts, stitched lace.
 * - Honeycomb (neutral): honeycomb cells, daisies, hexagon markers.
 * - Grove (men): pine trees, mountain peaks, contour lines, diamond markers.
 *
 * Every component renders all three variants; CSS (`.for-<theme>` in
 * globals.css) shows the one matching <html data-palette>, so nothing flashes
 * before hydration.
 */
import type { CSSProperties } from "react";

const r2 = (n: number) => Math.round(n * 100) / 100;

/* ---------------- Small shared shapes ---------------- */

export const HEART_PATH =
  "M12 21s-7.5-4.6-9.6-9.1C.9 8.6 2.9 4.5 6.8 4.5c2.2 0 3.7 1.2 5.2 3 1.5-1.8 3-3 5.2-3 3.9 0 5.9 4.1 4.4 7.4C19.5 16.4 12 21 12 21z";
const HEX_PATH = "M12 2.5 20.2 7.2v9.6L12 21.5 3.8 16.8V7.2z";
const DIAMOND_PATH = "M12 3.5 20.5 12 12 20.5 3.5 12z";

/** Scalloped ("flower") circle in a 100×100 box, for glance bubbles. */
const SCALLOP_PATH = (() => {
  const n = 12;
  const R = 44;
  const bump = 6.2;
  let d = "";
  for (let i = 0; i <= n * 8; i++) {
    const a = (i / (n * 8)) * Math.PI * 2;
    const rr = R + bump * Math.abs(Math.cos((a * n) / 2));
    const x = r2(50 + rr * Math.cos(a));
    const y = r2(50 + rr * Math.sin(a));
    d += `${i === 0 ? "M" : "L"}${x} ${y}`;
  }
  return d + "Z";
})();
const BIG_HEX = "M50 3 91 26.5v47L50 97 9 73.5v-47z";
const SOFT_SQUARE = "M24 6h52a18 18 0 0 1 18 18v52a18 18 0 0 1-18 18H24A18 18 0 0 1 6 76V24A18 18 0 0 1 24 6Z";

/** A timeline marker: heart (Blossom), hexagon (Honeycomb), diamond (Grove). */
export function Marker({ size = 18, filled = false, className = "" }: { size?: number; filled?: boolean; className?: string }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": true } as const;
  const fill = filled ? "var(--marker)" : "var(--card)";
  return (
    <span className={`inline-flex ${className}`}>
      <svg {...common} className="for-blossom">
        <path d={HEART_PATH} fill={fill} stroke="var(--marker-ink)" strokeWidth="1.6" strokeLinejoin="round" />
        {!filled && <path d="M8.2 9.2c.4-1 1.2-1.6 2-1.7" stroke="var(--marker)" strokeWidth="1.4" strokeLinecap="round" fill="none" />}
      </svg>
      <svg {...common} className="for-honeycomb">
        <path d={HEX_PATH} fill={filled ? "var(--marker)" : "var(--card)"} stroke="var(--marker-ink)" strokeWidth="1.6" strokeLinejoin="round" />
        {!filled && <circle cx="12" cy="12" r="2.6" fill="var(--marker)" />}
      </svg>
      <svg {...common} className="for-grove">
        <path d={DIAMOND_PATH} fill={fill} stroke="var(--marker-ink)" strokeWidth="1.8" strokeLinejoin="round" />
        {!filled && <path d="M12 9v6M9 12h6" stroke="var(--marker-ink)" strokeWidth="1.4" strokeLinecap="round" />}
      </svg>
    </span>
  );
}

/** Background shape behind a "glance" bubble. Fills its parent. */
export function GlanceShape({ className = "" }: { className?: string }) {
  const common = { viewBox: "0 0 100 100", className: "absolute inset-0 size-full", "aria-hidden": true, preserveAspectRatio: "none" } as const;
  return (
    <span className={`pointer-events-none absolute inset-0 ${className}`}>
      <span className="for-blossom absolute inset-0">
        <svg {...common}>
          <path d={SCALLOP_PATH} fill="var(--card)" stroke="var(--line-strong)" strokeWidth="1" />
          <circle cx="50" cy="50" r="40" fill="none" stroke="var(--stitch)" strokeWidth="1" strokeDasharray="3 3" />
        </svg>
      </span>
      <span className="for-honeycomb absolute inset-0">
        <svg {...common}>
          <path d={BIG_HEX} fill="var(--card)" stroke="color-mix(in oklab, var(--honey-deep) 40%, transparent)" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M50 10 84 29.5v41L50 90 16 70.5v-41z" fill="none" stroke="var(--honey-soft)" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="for-grove absolute inset-0">
        <svg {...common}>
          <path d={SOFT_SQUARE} fill="var(--card)" stroke="var(--line-strong)" strokeWidth="1" />
          <path d="M6 30V24A18 18 0 0 1 24 6h6" fill="none" stroke="var(--honey-deep)" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M94 70v6a18 18 0 0 1-18 18h-6" fill="none" stroke="var(--honey-deep)" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </span>
    </span>
  );
}

/** The underline flourish under the greeting name. */
export function NameFlourish({ className = "" }: { className?: string }) {
  return (
    <span className={`pointer-events-none ${className}`} aria-hidden>
      <svg className="for-blossom" width="260" height="34" viewBox="0 0 260 34">
        <path d="M4 22C60 30 140 30 206 20c10-1.6 18-4 22-7" stroke="var(--honey)" strokeWidth="2" strokeLinecap="round" fill="none" />
        <path d="M232 26s-7-4.3-9-8.5c-1.4-3 .5-6.8 4.1-6.8 2 0 3.4 1.1 4.9 2.8 1.4-1.7 2.8-2.8 4.9-2.8 3.6 0 5.5 3.8 4.1 6.8-2 4.2-9 8.5-9 8.5z" stroke="var(--honey)" strokeWidth="1.8" fill="none" strokeLinejoin="round" />
        <path d="M244 8l2 2M250 14h3" stroke="var(--honey)" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <svg className="for-honeycomb" width="220" height="26" viewBox="0 0 220 26">
        <path d="M4 16c40-8 90-10 150-6" stroke="var(--honey)" strokeWidth="6" strokeLinecap="round" fill="none" opacity=".55" />
        <path d="M170 13l6-3.5 6 3.5v7l-6 3.5-6-3.5z" fill="var(--honey)" />
        <path d="M188 9l4-2.3 4 2.3v4.6l-4 2.3-4-2.3z" fill="var(--honey-2)" />
      </svg>
      <svg className="for-grove" width="220" height="22" viewBox="0 0 220 22">
        <path d="M4 12h120" stroke="var(--honey-deep)" strokeWidth="3" strokeLinecap="round" />
        <path d="M134 12h18" stroke="var(--pollen)" strokeWidth="3" strokeLinecap="round" />
        <path d="M162 12h6" stroke="var(--ink-4)" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/* ---------------- Header ornament (top-right of a page header) ---------------- */

export function HeaderOrnament({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <div aria-hidden className={`pointer-events-none select-none ${className}`} style={style}>
      <svg className="for-blossom h-auto w-full" viewBox="0 0 280 200">
        <BlossomBranch />
        <g transform="translate(150 96) rotate(-8)">
          <Bow />
        </g>
      </svg>
      <svg className="for-honeycomb h-auto w-full" viewBox="0 0 280 200">
        <HoneyCluster />
      </svg>
      <svg className="for-grove h-auto w-full" viewBox="0 0 280 200">
        <Peaks />
      </svg>
    </div>
  );
}

/** A small corner accent for a feature card (bow / bee / compass tick). */
export function CardAccent({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none select-none ${className}`}>
      <svg className="for-blossom h-auto w-full" viewBox="0 0 120 96">
        <Bow />
      </svg>
      <svg className="for-honeycomb h-auto w-full" viewBox="0 0 120 96">
        <g transform="translate(26 18)">
          <HexCell x={0} y={0} fill="var(--honey-2)" />
          <HexCell x={30} y={17} fill="var(--honey-soft)" />
          <HexCell x={30} y={-17} fill="var(--paper-3)" />
        </g>
      </svg>
      <svg className="for-grove h-auto w-full" viewBox="0 0 120 96">
        <g transform="translate(60 48)" fill="none" stroke="var(--honey-deep)" strokeLinecap="round">
          <circle r="26" strokeWidth="1.6" strokeOpacity=".35" />
          <circle r="18" strokeWidth="1.2" strokeOpacity=".25" strokeDasharray="2 4" />
          <path d="M0-30v8M0 22v8M-30 0h8M22 0h8" strokeWidth="1.8" />
          <path d="M0-16 5 0 0 16-5 0z" fill="var(--honey-deep)" stroke="none" />
          <path d="M0-16 5 0H-5z" fill="var(--pollen)" stroke="none" />
        </g>
      </svg>
    </div>
  );
}

/* ---------------- Blossom pieces ---------------- */

/**
 * A flat, stylised coquette bow (v2, after user feedback that v1 was "too 3D,
 * too bubbly, no details"): thin outlined ribbon, slim drooping loops with fold
 * creases, long wavy tails with V-notched ends, a pinched knot with a pearl and
 * a stitched line. No gloss or highlights. Drawn in a 120×96 box.
 */
export function Bow() {
  const line = { stroke: "var(--honey-deep)", strokeWidth: 1.2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const crease = { ...line, fill: "none", strokeWidth: 0.9, strokeOpacity: 0.7 };
  const stitch = { fill: "none", stroke: "var(--card)", strokeWidth: 0.9, strokeDasharray: "1.6 2.2", strokeLinecap: "round" as const };
  const loop = (
    <g>
      {/* outer ribbon */}
      <path d="M57 38C49 27 33 17 20 19 12 20 9 29 14 36c6 8 24 9 43 4z" fill="var(--rose)" {...line} />
      {/* the loop's shaded inside */}
      <path d="M55 39.5C46 33 32 28 22 30c4 7 19 9 33 9.5z" fill="var(--honey-2)" {...line} strokeWidth={0.9} />
      {/* folds where the ribbon pinches into the knot */}
      <path d="M56.5 37.5c-4-1.5-8-1-11 1.5" {...crease} />
      <path d="M16 27c4-4 11-5 18-3" {...crease} />
      <path d="M47 27c-8-5-18-7-25-4" {...stitch} />
    </g>
  );
  return (
    <g>
      {/* tails, slightly asymmetric */}
      <path d="M55 46c-5 10-8 18-11 26s-7 14-11 19l5.5-3.5L42 93c3-8 7-14 9-21 3-9 7-17 11-25z" fill="var(--rose)" {...line} />
      <path d="M46 67c2 2 4.5 2.3 6.5.6" {...crease} />
      <path d="M65 46c5 9 9 16 12 24s7 13 12 18l-5.5-2L81 92c-3-8-7-14-10-21-3-8-8-16-13-24z" fill="var(--rose)" {...line} />
      <path d="M72.5 65c-2 2-4.5 2.3-6.5.8" {...crease} />
      {/* loops */}
      {loop}
      <g transform="translate(120 0) scale(-1 1)">{loop}</g>
      {/* pinched knot */}
      <path d="M54 35c3-2 9-2 12 0 1 4.5 1 9 0 13-3 2-9 2-12 0-1-4-1-8.5 0-13z" fill="var(--honey-2)" {...line} />
      <path d="M57 36.2c.8 3.8.8 7.8 0 11.6M63 36.2c-.8 3.8-.8 7.8 0 11.6" {...crease} />
      <circle cx="60" cy="41.5" r="2.1" fill="var(--card)" stroke="var(--honey-deep)" strokeWidth="0.8" />
    </g>
  );
}

function BlossomFlower({ x, y, r, rot = 0 }: { x: number; y: number; r: number; rot?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <path
          key={a}
          transform={`rotate(${a})`}
          d={`M0 0C${r2(-r * 0.5)} ${r2(-r * 0.35)} ${r2(-r * 0.55)} ${r2(-r * 0.95)} ${r2(-r * 0.18)} ${r2(-r * 1.05)}L0 ${r2(-r * 0.88)}L${r2(r * 0.18)} ${r2(-r * 1.05)}C${r2(r * 0.55)} ${r2(-r * 0.95)} ${r2(r * 0.5)} ${r2(-r * 0.35)} 0 0z`}
          fill="var(--paper-3)"
          stroke="var(--honey)"
          strokeOpacity=".7"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      ))}
      <circle r={r2(r * 0.24)} fill="var(--honey-deep)" opacity=".7" />
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx={r2(Math.sin((a * Math.PI) / 180) * r * 0.42)} cy={r2(-Math.cos((a * Math.PI) / 180) * r * 0.42)} r="1.3" fill="var(--pollen)" />
      ))}
    </g>
  );
}

function BlossomBranch() {
  return (
    <g>
      <path d="M284 22C240 26 206 42 178 66c-24 20-50 30-90 34" stroke="var(--ink-3)" strokeOpacity=".45" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M206 44c-6 18-2 34 10 50" stroke="var(--ink-3)" strokeOpacity=".4" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M134 86c-10-12-26-18-44-16" stroke="var(--ink-3)" strokeOpacity=".4" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M250 26c4 10 2 20-4 28" stroke="var(--ink-3)" strokeOpacity=".4" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <BlossomFlower x={180} y={62} r={17} rot={8} />
      <BlossomFlower x={216} y={94} r={14} rot={-12} />
      <BlossomFlower x={90} y={70} r={13} rot={20} />
      <BlossomFlower x={246} y={54} r={12} rot={30} />
      <BlossomFlower x={226} y={30} r={10} rot={-20} />
      <ellipse cx="120" cy="96" rx="4.5" ry="6.5" fill="var(--honey-2)" transform="rotate(-30 120 96)" />
      <ellipse cx="200" cy="40" rx="4" ry="6" fill="var(--honey-2)" transform="rotate(20 200 40)" />
      <ellipse cx="70" cy="76" rx="4" ry="6" fill="var(--honey-2)" transform="rotate(-50 70 76)" />
      {/* drifting petals and sparkles */}
      <ellipse cx="98" cy="128" rx="4" ry="2.6" fill="var(--rose)" transform="rotate(30 98 128)" />
      <ellipse cx="250" cy="138" rx="3.5" ry="2.3" fill="var(--rose)" transform="rotate(-20 250 138)" />
      <path d="M262 112l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="var(--honey-2)" />
      <path d="M60 40l1.5 3.5 3.5 1.5-3.5 1.5L60 50l-1.5-3.5L55 45l3.5-1.5z" fill="var(--honey-2)" />
    </g>
  );
}

/* ---------------- Honeycomb pieces ---------------- */

function HexCell({ x, y, fill, s = 1 }: { x: number; y: number; fill: string; s?: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0-17 14.7-8.5v17L0 17-14.7 8.5v-17z"
      fill={fill}
      stroke="color-mix(in oklab, var(--honey-deep) 45%, transparent)"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  );
}

function Daisy({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {Array.from({ length: 10 }, (_, i) => i * 36).map((a) => (
        <ellipse key={a} cx="0" cy={r2(-r * 0.62)} rx={r2(r * 0.22)} ry={r2(r * 0.5)} transform={`rotate(${a})`} fill="var(--card)" stroke="var(--line-strong)" strokeWidth=".8" />
      ))}
      <circle r={r2(r * 0.3)} fill="var(--honey)" stroke="var(--honey-deep)" strokeWidth=".8" />
    </g>
  );
}

function HoneyCluster() {
  return (
    <g>
      <HexCell x={230} y={40} fill="var(--honey-2)" s={1.5} />
      <HexCell x={252} y={78} fill="var(--honey-soft)" s={1.5} />
      <HexCell x={208} y={78} fill="var(--paper-3)" s={1.5} />
      <HexCell x={186} y={40} fill="var(--honey-soft)" s={1.5} />
      <HexCell x={230} y={116} fill="var(--honey)" s={1.5} />
      <path d="M232 54c0 6-3 10-3 14" stroke="var(--honey-deep)" strokeWidth="2.4" strokeLinecap="round" opacity=".5" />
      <Daisy x={160} y={96} r={16} />
      <Daisy x={190} y={132} r={11} />
      {/* a little flight path */}
      <path d="M40 140c30-30 60 10 90-20s40-10 52-24" stroke="var(--honey-deep)" strokeOpacity=".5" strokeWidth="1.6" strokeDasharray="3 5" strokeLinecap="round" fill="none" />
      <g transform="translate(34 146)">
        <ellipse rx="7" ry="5.5" fill="var(--honey)" stroke="var(--outline)" strokeWidth="1" />
        <path d="M-2-5v10M2-5v10" stroke="var(--outline)" strokeWidth="1.6" />
        <ellipse cx="-2" cy="-7" rx="4" ry="2.6" fill="var(--card)" stroke="var(--line-strong)" strokeWidth=".8" />
      </g>
    </g>
  );
}

/* ---------------- Grove pieces ---------------- */

function Pine({ x, y, h, fill }: { x: number; y: number; h: number; fill: string }) {
  const w = h * 0.42;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d={`M0 ${-h}L${r2(w * 0.55)} ${r2(-h * 0.6)}H${r2(w * 0.28)}L${r2(w * 0.8)} ${r2(-h * 0.25)}H${r2(w * 0.4)}L${r2(w)} 0H${r2(-w)}L${r2(-w * 0.4)} ${r2(-h * 0.25)}H${r2(-w * 0.8)}L${r2(-w * 0.28)} ${r2(-h * 0.6)}H${r2(-w * 0.55)}z`}
        fill={fill}
      />
      <rect x="-1.6" y="0" width="3.2" height={r2(h * 0.12)} fill="var(--ink-3)" />
    </g>
  );
}

function Peaks() {
  return (
    <g>
      {/* sun */}
      <circle cx="226" cy="44" r="18" fill="var(--pollen)" opacity=".9" />
      <circle cx="226" cy="44" r="26" fill="none" stroke="var(--pollen)" strokeOpacity=".35" strokeWidth="1.5" />
      {/* contour lines */}
      <g fill="none" stroke="var(--honey-deep)" strokeOpacity=".22" strokeWidth="1.2">
        <path d="M60 30c40-14 80 6 120-6s70-10 100 0" />
        <path d="M80 16c30-10 70 2 100-4s60-8 100-2" />
      </g>
      {/* far ridge */}
      <path d="M84 150 140 82l22 24 34-48 62 92z" fill="var(--honey-2)" opacity=".55" />
      {/* near ridge */}
      <path d="M120 150 186 70l74 80z" fill="var(--honey-deep)" opacity=".9" />
      <path d="M186 70l-16 19 9-2 7 8 8-9 9 3z" fill="var(--card)" />
      <path d="M140 82l-9 11 6-1 4 4 5-5 5 1z" fill="var(--card)" opacity=".85" />
      <Pine x={112} y={152} h={40} fill="var(--ink-2)" />
      <Pine x={134} y={152} h={28} fill="var(--honey-deep)" />
      <Pine x={252} y={152} h={34} fill="var(--ink-2)" />
      <path d="M90 152h184" stroke="var(--ink-3)" strokeOpacity=".4" strokeWidth="1.5" strokeLinecap="round" />
    </g>
  );
}

/** A pine sprig and contour rings, used by the Grove backdrop. */
export function GroveBackdropArt() {
  return (
    <g fill="none" stroke="var(--honey-deep)" strokeLinecap="round">
      {[30, 52, 74, 96, 118, 140].map((r, i) => (
        <path
          key={r}
          strokeOpacity={0.16 - i * 0.015}
          strokeWidth="1.3"
          d={`M${300 - r} 0C${300 - r} ${r2(r * 0.7)} ${r2(300 - r * 0.4)} ${r2(r * 1.05)} 300 ${r2(r * 1.1)}`}
        />
      ))}
    </g>
  );
}
