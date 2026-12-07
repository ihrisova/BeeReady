/**
 * Pip's drawing, shared by the animated mascot and the logo.
 *
 * Flat, sticker-like art from the BeeReady logo reference: a round body,
 * thick wine outline, flat fills, no gradients, no blur. Everything is in a
 * 200 × 200 box with the body centred at (100, 120), radius 58.
 *
 * No element here uses an SVG id (gradients, clip paths): the same art can be
 * on the page twice (hidden desktop copies) without the copies clashing.
 */
import type { MascotSkin } from "@/lib/themes";

export const BODY = { cx: 100, cy: 120, r: 58 };
/** Visible outline width. Union outlines draw a 2× stroke under the fills. */
export const LINE = 4.2;
const RIM = "var(--pip-rim)";

/* The band and belly follow the body circle exactly, so nothing needs clipping. */
const BAND_PATH = "M43.71 134 Q100 150 156.29 134 A58 58 0 0 1 148.37 152 Q100 166 51.63 152 A58 58 0 0 1 43.71 134 Z";
const BELLY_PATH = "M51.63 152 Q100 166 148.37 152 A58 58 0 0 1 51.63 152 Z";

/** One wing: two rounded lobes sharing one outline, with a soft line between them. */
export function Wing({ side, skin }: { side: -1 | 1; skin: MascotSkin }) {
  const x = (v: number) => (side === -1 ? v : 200 - v);
  const lobes = (
    <>
      <ellipse cx={x(46)} cy="86" rx="23" ry="18" />
      <ellipse cx={x(44)} cy="112" rx="19" ry="14" />
    </>
  );
  return (
    <g>
      <g fill={RIM} stroke={RIM} strokeWidth={LINE * 2 + 4}>{lobes}</g>
      <g fill={skin.ink} stroke={skin.ink} strokeWidth={LINE * 2}>{lobes}</g>
      <g fill={skin.wing}>{lobes}</g>
      <path d={`M${x(33)} 100 Q${x(46)} 97 ${x(64)} 99`} stroke={skin.wingLine} strokeWidth="2.6" strokeLinecap="round" fill="none" />
    </g>
  );
}

/** One antenna: a thin stalk and a round tip with a shine. */
export function Antenna({ side, skin }: { side: -1 | 1; skin: MascotSkin }) {
  const x = (v: number) => (side === -1 ? v : 200 - v);
  const d = `M${x(84)} 66 Q${x(79)} 50 ${x(67)} 41`;
  return (
    <g>
      <path d={d} stroke={RIM} strokeWidth="7" strokeLinecap="round" fill="none" />
      <circle cx={x(66)} cy="40" r="10" fill={RIM} />
      <path d={d} stroke={skin.ink} strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <circle cx={x(66)} cy="40" r="8" fill={skin.ink} />
      <circle cx={x(66) - 2.6} cy="37.4" r="2.6" fill="#ffffff" />
    </g>
  );
}

/** The round body: yellow top, band, cream belly (bee) or fur and chest (cat). */
export function Body({ skin }: { skin: MascotSkin }) {
  const cat = skin.species === "cat";
  return (
    <g>
      <circle cx={BODY.cx} cy={BODY.cy} r={BODY.r + LINE / 2 + 2} fill={RIM} />
      <circle cx={BODY.cx} cy={BODY.cy} r={BODY.r} fill={skin.body} />
      {cat ? (
        <>
          <ellipse cx="100" cy="161" rx="30" ry="16" fill={skin.belly} />
          <g stroke={skin.band} strokeWidth="4" strokeLinecap="round" fill="none">
            <path d="M100 66 L100 78" />
            <path d="M89 68 Q90.5 73.5 92 77" />
            <path d="M111 68 Q109.5 73.5 108 77" />
            <path d="M45 118 Q52 119 57 123" />
            <path d="M155 118 Q148 119 143 123" />
          </g>
        </>
      ) : (
        <>
          <path d={BELLY_PATH} fill={skin.belly} />
          <path d={BAND_PATH} fill={skin.band} />
        </>
      )}
      <circle cx={BODY.cx} cy={BODY.cy} r={BODY.r} fill="none" stroke={skin.ink} strokeWidth={LINE} />
    </g>
  );
}

/** A five-petal flower with outlined round petals. */
export function Flower({ x, y, r = 1, skin }: { x: number; y: number; r?: number; skin: MascotSkin }) {
  const petals = [0, 72, 144, 216, 288].map((a) => {
    const t = ((a - 90) * Math.PI) / 180;
    return { cx: round2(Math.cos(t) * 6.6), cy: round2(Math.sin(t) * 6.6) };
  });
  return (
    <g transform={`translate(${x} ${y}) scale(${r}) rotate(14)`}>
      {petals.map((p, i) => (
        <circle key={i} cx={p.cx} cy={p.cy} r="5.8" fill={skin.petal} stroke={skin.ink} strokeWidth="1.9" />
      ))}
      {/* Refill the petal middles so only the outer edge keeps its outline. */}
      {petals.map((p, i) => (
        <circle key={`f${i}`} cx={round2(p.cx * 0.82)} cy={round2(p.cy * 0.82)} r="4.6" fill={skin.petal} />
      ))}
      {petals.map((p, i) => (
        <path key={`v${i}`} d={`M0 0 L${round2(p.cx * 0.75)} ${round2(p.cy * 0.75)}`} stroke={skin.cheek} strokeWidth="1.1" strokeLinecap="round" />
      ))}
      <circle r="3.3" fill={skin.petalCenter} />
    </g>
  );
}

/** A flat outlined ribbon bow (kitty). */
export function Bow({ x, y, skin }: { x: number; y: number; skin: MascotSkin }) {
  const sw = 2.2;
  return (
    <g transform={`translate(${x} ${y}) rotate(16)`} stroke={skin.ink} strokeWidth={sw} strokeLinejoin="round" fill={skin.petal}>
      <path d="M-2 3 L-8 15 L-3 13 L-1 16 Z M2 3 L8 15 L3 13 L1 16 Z" />
      <path d="M0 0 C-4 -9 -15 -10 -15 0 C-15 10 -4 9 0 0 Z" />
      <path d="M0 0 C4 -9 15 -10 15 0 C15 10 4 9 0 0 Z" />
      <circle r="4" />
    </g>
  );
}

/** Cat ears, drawn behind the body. */
export function Ear({ side, skin }: { side: -1 | 1; skin: MascotSkin }) {
  const x = (v: number) => (side === -1 ? v : 200 - v);
  return (
    <g strokeLinejoin="round">
      <path d={`M${x(50)} 94 C${x(46)} 72 ${x(48)} 52 ${x(56)} 40 C${x(70)} 46 ${x(84)} 56 ${x(94)} 66 Z`} fill={skin.body} stroke={skin.ink} strokeWidth={LINE} />
      <path d={`M${x(58)} 80 C${x(56)} 67 ${x(57)} 57 ${x(61)} 51 C${x(70)} 55 ${x(78)} 61 ${x(84)} 67 Z`} fill={skin.earInner ?? skin.cheek} />
    </g>
  );
}

const TAIL = "M148 160 C176 166 190 146 184 124 C181 112 172 106 165 110";
/** A curled cat tail, drawn behind the body. */
export function Tail({ skin }: { skin: MascotSkin }) {
  return (
    <g fill="none" strokeLinecap="round">
      <path d={TAIL} stroke={skin.ink} strokeWidth={8 + LINE * 2} />
      <path d={TAIL} stroke={skin.body} strokeWidth="8" />
      <path d="M181.5 116.5 C177 110 171 107.5 165 110" stroke={skin.tailTip ?? skin.band} strokeWidth="8" />
    </g>
  );
}

/** Whiskers, nose and front paws (cat). */
export function CatFeatures({ skin }: { skin: MascotSkin }) {
  return (
    <g>
      <path d="M96 111.5 Q100 110 104 111.5 Q102 115 100 115 Q98 115 96 111.5 Z" fill={skin.tongue} stroke={skin.ink} strokeWidth="1.4" strokeLinejoin="round" />
      {[82, 118].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="175" rx="11" ry="7" fill={skin.body} stroke={skin.ink} strokeWidth="3" />
          <path d={`M${x - 3.5} 172 L${x - 3.5} 176 M${x + 3.5} 172 L${x + 3.5} 176`} stroke={skin.ink} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      ))}
    </g>
  );
}

export const WHISKERS_LEFT = ["M62 114 Q49 110 37 110", "M62 119 Q49 119 36 121", "M63 124 Q51 127 40 132"];
export const WHISKERS_RIGHT = ["M138 114 Q151 110 163 110", "M138 119 Q151 119 164 121", "M137 124 Q149 127 160 132"];

/** The head accessory for a skin. */
export function Accessory({ skin }: { skin: MascotSkin }) {
  if (skin.accessory === "flower") return <Flower x={128} y={63} r={1.22} skin={skin} />;
  if (skin.accessory === "bow") return <Bow x={128} y={64} skin={skin} />;
  if (skin.accessory === "crown")
    return (
      <g>
        <Flower x={78} y={68} r={0.78} skin={skin} />
        <Flower x={100} y={61} r={0.95} skin={skin} />
        <Flower x={122} y={68} r={0.78} skin={skin} />
      </g>
    );
  return null;
}

export const EYES = { left: 80, right: 120, y: 103 };

/** An open eye: a tall oval with a big and a small shine. */
export function Eye({ cx, cy, ink }: { cx: number; cy: number; ink: string }) {
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx="9.4" ry="11.8" fill={ink} />
      <circle cx={cx + 2.8} cy={cy - 4.4} r="3.6" fill="#ffffff" />
      <circle cx={cx - 2.8} cy={cy + 4} r="1.6" fill="#ffffff" />
    </g>
  );
}

export function Cheeks({ skin, strong = false }: { skin: MascotSkin; strong?: boolean }) {
  return (
    <g fill={skin.cheek} opacity={strong ? 1 : 0.9}>
      <ellipse cx="66" cy="121" rx={strong ? 9 : 8} ry={strong ? 5.6 : 5} />
      <ellipse cx="134" cy="121" rx={strong ? 9 : 8} ry={strong ? 5.6 : 5} />
    </g>
  );
}

export const IDLE_MOUTH = "M93 117 Q100 124 107 117";

/** Pip at rest, without motion. Used by the logo and the favicon art. */
export function PipStatic({ skin, flower = true }: { skin: MascotSkin; flower?: boolean }) {
  const cat = skin.species === "cat";
  return (
    <g>
      {cat ? (
        <>
          <Tail skin={skin} />
          <Ear side={-1} skin={skin} />
          <Ear side={1} skin={skin} />
        </>
      ) : (
        <>
          <Wing side={-1} skin={skin} />
          <Wing side={1} skin={skin} />
          <Antenna side={-1} skin={skin} />
          <Antenna side={1} skin={skin} />
        </>
      )}
      <Body skin={skin} />
      {flower && <Accessory skin={skin} />}
      <Cheeks skin={skin} />
      <Eye cx={EYES.left} cy={EYES.y} ink={skin.ink} />
      <Eye cx={EYES.right} cy={EYES.y} ink={skin.ink} />
      {cat && (
        <g stroke={skin.ink} strokeWidth="1.6" strokeLinecap="round" opacity="0.55" fill="none">
          {[...WHISKERS_LEFT, ...WHISKERS_RIGHT].map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
      )}
      {cat && <CatFeatures skin={skin} />}
      <path d={IDLE_MOUTH} stroke={skin.ink} strokeWidth="3" strokeLinecap="round" fill="none" />
    </g>
  );
}

const round2 = (n: number) => Math.round(n * 100) / 100;
