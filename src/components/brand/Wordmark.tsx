/**
 * The BeeReady logo (reference: knowledge-base/references/beeready-logo-cloud-bee-ref-v1.webp).
 *
 * - LogoLockup: the full logo — "BeeReady" in script on a pink cloud, with Pip below.
 * - Logomark: Pip on her own (app icon, small spaces).
 * - Wordmark: Logomark + the script name, for headers.
 *
 * The logo is the brand, so it keeps the Bumble colours in every theme. Only
 * the header wordmark's text follows the theme ink, so it stays readable in dark mode.
 */
import { mascotById } from "@/lib/themes";
import { PipStatic } from "@/components/mascot/pipArt";

const BRAND = mascotById("bumble").skin;
export const BRAND_CLOUD = "#fde8ef";
const SCRIPT = "var(--font-script), cursive";

/** The cloud behind the name: three soft bumps on top, flat underneath (400 × 400 box). */
export const CLOUD_PATH =
  "M100 212 C60 214 42 184 46 150 C50 112 80 82 122 78 C134 52 166 34 200 34 C234 34 264 52 276 76 C320 78 354 108 354 150 C354 186 332 212 300 212 Z";

export function Logomark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="16 22 168 168" className={className} aria-hidden>
      <PipStatic skin={BRAND} />
    </svg>
  );
}

export function LogoLockup({ size = 220, className = "", title = "BeeReady" }: { size?: number; className?: string; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="30 20 340 360" className={className} role="img" aria-label={title}>
      <path d={CLOUD_PATH} fill={BRAND_CLOUD} stroke={BRAND.ink} strokeWidth="5" strokeLinejoin="round" />
      <text
        x="200"
        y="152"
        textAnchor="middle"
        textLength="250"
        lengthAdjust="spacingAndGlyphs"
        style={{ fontFamily: SCRIPT }}
        fontWeight="700"
        fontSize="88"
        fill={BRAND.ink}
        stroke={BRAND.ink}
        strokeWidth="1.6"
        strokeLinejoin="round"
      >
        BeeReady
      </text>
      <g transform="translate(48.6 105) scale(1.474)">
        <PipStatic skin={BRAND} />
      </g>
    </svg>
  );
}

export function Wordmark({ className = "", size = "md" }: { className?: string; size?: "sm" | "md" | "lg" }) {
  const text = size === "lg" ? "text-[42px]" : size === "sm" ? "text-[25px]" : "text-[30px]";
  const mark = size === "lg" ? 46 : size === "sm" ? 30 : 36;
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`} aria-label="BeeReady">
      <Logomark size={mark} />
      <span className={`${text} leading-none font-bold text-ink`} style={{ fontFamily: SCRIPT }} aria-hidden>
        BeeReady
      </span>
    </span>
  );
}
