"use client";

import { useEffect, useState } from "react";
import {
  animate,
  motion,
  useAnimationFrame,
  useMotionValue,
  useSpring,
  useReducedMotion,
  useTransform,
  type MotionValue,
  type TargetAndTransition,
  type Transition,
} from "motion/react";
import type { MascotState } from "@/lib/types";
import { useApp } from "@/lib/store";
import { mascotById, resolveMascot, type MascotId, type MascotSkin } from "@/lib/themes";
import {
  Accessory,
  Antenna,
  Body,
  CatFeatures,
  Cheeks,
  Ear,
  Eye,
  EYES,
  IDLE_MOUTH,
  Tail,
  WHISKERS_LEFT,
  WHISKERS_RIGHT,
  Wing,
} from "./pipArt";
import { tr } from "@/lib/i18n";

/**
 * Pip — BeeReady's assistant.
 * A round, flat, sticker-like bee (thick outline, honey top, one band, cream
 * belly, pink two-lobe wings, a flower on her head), drawn in pipArt.tsx and
 * shared with the logo. Every state is a pose + a loop:
 *
 * idle       gentle hover, slow wing shimmer, blinks
 * listening  leans in, ear-like antennae perk, halo breathes with mic amplitude
 * processing pollen dots orbit the head, eyes glance up, antennae alternate
 * speaking   mouth opens with playback amplitude, small nods
 * success    hop + happy eyes + a burst of pollen
 * concern    still, attentive, brows lifted (never alarmed)
 * error      a small wobble, then a sheepish droop
 * sleeping   wings folded, eyes closed, slow breathing, drifting z's
 */
export interface BeeMascotProps {
  state?: MascotState;
  size?: number;
  /** 0..1 live amplitude (microphone while listening, playback while speaking). */
  amplitude?: MotionValue<number>;
  /** Direction for the eyes to look, -1..1 on each axis. */
  gaze?: { x: number; y: number };
  className?: string;
  title?: string;
  /** Force a skin (pickers). Defaults to the person's choice / their theme's mascot. */
  variant?: MascotId;
}

export function BeeMascot({ state = "idle", size = 160, amplitude, gaze, className, title = tr("Биби, твоят асистент в BeeReady", "Bibi, your BeeReady assistant"), variant }: BeeMascotProps) {
  const { settings } = useApp();
  const skin = (variant ? mascotById(variant) : resolveMascot(settings.palette, settings.mascot)).skin;
  const isCat = skin.species === "cat";
  const CHARCOAL = skin.ink;
  const reduce = useReducedMotion() ?? false;
  const fallbackAmp = useMotionValue(0);
  const simulatedSpeech = useMotionValue(0);
  const amp = amplitude ?? fallbackAmp;

  // Speaking without a live audio source still moves the mouth believably.
  useEffect(() => {
    if (state !== "speaking" || amplitude || reduce) {
      simulatedSpeech.set(0);
      return;
    }
    const controls = animate(simulatedSpeech, [0.1, 0.8, 0.3, 0.95, 0.2, 0.6, 0.05], {
      duration: 1.3,
      repeat: Infinity,
      ease: "easeInOut",
    });
    return () => controls.stop();
  }, [state, amplitude, reduce, simulatedSpeech]);

  const speechAmp = useTransform(() => (amplitude ? amp.get() : simulatedSpeech.get()));
  const mouthRy = useTransform(speechAmp, [0, 1], [1.4, 7.5]);
  const mouthRx = useTransform(speechAmp, [0, 1], [4.5, 6.5]);
  const haloScale = useTransform(amp, [0, 1], [1, 1.42]);
  const haloOpacity = useTransform(amp, [0, 0.05, 1], [0.3, 0.45, 0.8]);
  const listenScale = useTransform(amp, [0, 1], [1, 1.045]);

  // Blinking on a natural, irregular rhythm.
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    if (reduce || state === "sleeping" || state === "success") return;
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        setBlink(true);
        setTimeout(() => setBlink(false), 130);
        loop();
      }, 2400 + Math.random() * 3200);
    };
    loop();
    return () => clearTimeout(t);
  }, [reduce, state]);

  // One continuous hover loop that never restarts. Mood changes only ease
  // its height, speed and resting pose, so Pip never snaps between states.
  const pose = POSES[state];
  const bob = useSpring(reduce ? 0 : pose.bob, SOFT);
  const rest = useSpring(pose.rest, SOFT);
  const tilt = useSpring(pose.tilt, SOFT);
  const sway = useSpring(reduce ? 0 : pose.sway, SOFT);
  const scaleS = useSpring(pose.scale, SOFT);
  useEffect(() => {
    bob.set(reduce ? 0 : pose.bob);
    rest.set(pose.rest);
    tilt.set(pose.tilt);
    sway.set(reduce ? 0 : pose.sway);
    scaleS.set(pose.scale);
  }, [pose, reduce, bob, rest, tilt, sway, scaleS]);
  const phase = useMotionValue(0);
  const periodRef = useSpring(pose.period, SOFT);
  useEffect(() => periodRef.set(pose.period), [pose.period, periodRef]);
  useAnimationFrame((_, delta) => {
    if (reduce) return;
    phase.set((phase.get() + (Math.min(delta, 64) / 1000) * ((Math.PI * 2) / periodRef.get())) % (Math.PI * 200));
  });
  const bodyY = useTransform(() => rest.get() - (Math.sin(phase.get()) * 0.5 + 0.5) * bob.get());
  const bodyRotate = useTransform(() => tilt.get() + Math.sin(phase.get() * 0.5) * sway.get());
  const shadowScale = useTransform(() => 1 + (bodyY.get() - 6) / 70);
  const shadowOpacity = useTransform(() => 0.16 + (bodyY.get() - 6) / 220);
  const wings = wingMotion(state, reduce);
  const look = gaze ?? gazeFor(state);
  const eyesClosed = state === "sleeping";
  const happyEyes = state === "success";

  return (
    <motion.svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      className={className}
      style={{ overflow: "visible" }}
      role="img"
      aria-label={title}
      data-state={state}
    >
      {/* Ground shadow (flat, no blur) — shrinks as Pip rises */}
      <motion.ellipse
        cx="100"
        cy="194"
        rx="36"
        ry="5"
        fill={skin.shadow}
        style={{ scale: shadowScale, opacity: shadowOpacity, originX: 0.5, originY: 0.5 }}
      />

      {/* Listening halo, driven by live mic amplitude */}
      {state === "listening" && (
        <motion.circle
          cx="100"
          cy="118"
          r="78"
          fill="none"
          stroke={skin.halo}
          strokeWidth="5"
          style={{ scale: haloScale, opacity: haloOpacity }}
        />
      )}

      <motion.g style={{ y: bodyY, rotate: bodyRotate, scale: scaleS, originX: 0.5, originY: 0.9 }}>
        <motion.g animate={state === "error" && !reduce ? { x: [0, -4, 4, -2, 2, 0] } : { x: 0 }} transition={{ duration: 0.6, ease: "easeOut" }}>
        <motion.g style={{ scale: state === "listening" ? listenScale : 1, originX: 0.5, originY: 0.8 }}>
          {isCat ? (
            <>
              <motion.g animate={tailMotion(state, reduce)} style={{ originX: 0, originY: 1 }}>
                <Tail skin={skin} />
              </motion.g>
              <motion.g animate={antennaMotion(state, reduce, -1)} style={{ originX: 0.75, originY: 1 }}>
                <Ear side={-1} skin={skin} />
              </motion.g>
              <motion.g animate={antennaMotion(state, reduce, 1)} style={{ originX: 0.25, originY: 1 }}>
                <Ear side={1} skin={skin} />
              </motion.g>
            </>
          ) : (
            <>
              {/* Wings (behind the body) */}
              <motion.g animate={wings.left} transition={wings.transition} style={{ originX: 0.95, originY: 0.75 }}>
                <Wing side={-1} skin={skin} />
              </motion.g>
              <motion.g animate={wings.right} transition={wings.transition} style={{ originX: 0.05, originY: 0.75 }}>
                <Wing side={1} skin={skin} />
              </motion.g>
              <motion.g animate={antennaMotion(state, reduce, -1)} style={{ originX: 1, originY: 1 }}>
                <Antenna side={-1} skin={skin} />
              </motion.g>
              <motion.g animate={antennaMotion(state, reduce, 1)} style={{ originX: 0, originY: 1 }}>
                <Antenna side={1} skin={skin} />
              </motion.g>
            </>
          )}

          <Body skin={skin} />
          <Accessory skin={skin} />
          <Cheeks skin={skin} strong={state === "success"} />

          {/* Brows (only when they say something) */}
          <motion.g
            initial={false}
            animate={{ opacity: state === "concern" || state === "error" ? 1 : 0, y: state === "error" ? 1.5 : 0 }}
            transition={{ duration: 0.3 }}
          >
            <path d="M72 87 Q80 84 88 82" stroke={CHARCOAL} strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <path d="M112 82 Q120 84 128 87" stroke={CHARCOAL} strokeWidth="2.8" strokeLinecap="round" fill="none" />
          </motion.g>

          {/* Eyes */}
          {eyesClosed ? (
            <g stroke={CHARCOAL} strokeWidth="3.2" strokeLinecap="round" fill="none">
              <path d="M72 104 Q80 110 88 104" />
              <path d="M112 104 Q120 110 128 104" />
            </g>
          ) : happyEyes ? (
            <g stroke={CHARCOAL} strokeWidth="3.6" strokeLinecap="round" fill="none">
              <path d="M71 106 Q80 95 89 106" />
              <path d="M111 106 Q120 95 129 106" />
            </g>
          ) : (
            <motion.g
              animate={{ scaleY: blink ? 0.1 : state === "listening" ? 1.08 : state === "error" ? 0.85 : 1 }}
              transition={{ duration: blink ? 0.06 : 0.25 }}
              style={{ originX: 0.5, originY: 0.5 }}
            >
              <LookingEye cx={EYES.left} cy={EYES.y} look={look} ink={CHARCOAL} />
              <LookingEye cx={EYES.right} cy={EYES.y} look={look} ink={CHARCOAL} />
            </motion.g>
          )}

          {/* Cat face: whiskers, nose, paws */}
          {isCat && <Whiskers state={state} reduce={reduce} skin={skin} />}
          {isCat && <CatFeatures skin={skin} />}

          {/* Mouth */}
          <Mouth state={state} rx={mouthRx} ry={mouthRy} skin={skin} cat={isCat} />
        </motion.g>
        </motion.g>
      </motion.g>

      {state === "processing" && !reduce && <PollenOrbit skin={skin} />}
      {state === "success" && <PollenBurst reduce={reduce} skin={skin} />}
      {state === "sleeping" && <Zzz reduce={reduce} />}
    </motion.svg>
  );
}

function Whiskers({ state, reduce, skin }: { state: MascotState; reduce: boolean; skin: MascotSkin }) {
  const twitch: TargetAndTransition =
    reduce || state === "sleeping"
      ? { rotate: 0 }
      : state === "listening" || state === "processing"
        ? { rotate: [0, -4, 0, 3, 0], transition: { duration: 1.4, repeat: Infinity } }
        : { rotate: [0, -3, 0], transition: { duration: 0.5, repeat: Infinity, repeatDelay: 4 } };
  return (
    <g stroke={skin.ink} strokeWidth="1.6" strokeLinecap="round" opacity="0.55" fill="none">
      <motion.g animate={twitch} style={{ originX: 1, originY: 0.5 }}>
        {WHISKERS_LEFT.map((d) => <path key={d} d={d} />)}
      </motion.g>
      <motion.g animate={twitch} style={{ originX: 0, originY: 0.5 }}>
        {WHISKERS_RIGHT.map((d) => <path key={d} d={d} />)}
      </motion.g>
    </g>
  );
}

function LookingEye({ cx, cy, look, ink }: { cx: number; cy: number; look: { x: number; y: number }; ink: string }) {
  return (
    <motion.g animate={{ x: look.x * 2.6, y: look.y * 2.6 }} transition={{ type: "spring", stiffness: 140, damping: 16 }}>
      <Eye cx={cx} cy={cy} ink={ink} />
    </motion.g>
  );
}

function Mouth({ state, rx, ry, skin, cat }: { state: MascotState; rx: MotionValue<number>; ry: MotionValue<number>; skin: MascotSkin; cat?: boolean }) {
  if (state === "speaking") {
    return (
      <g>
        <motion.ellipse cx="100" cy="120" fill={skin.mouth} style={{ rx, ry }} />
        <motion.ellipse cx="100" cy="123" rx="3.2" ry="1.5" fill={skin.tongue} opacity="0.9" />
      </g>
    );
  }
  const d: Record<MascotState, string> = {
    idle: IDLE_MOUTH,
    listening: "M95 118 Q100 122 105 118",
    processing: "M96 119.5 Q101 117.5 106 120",
    speaking: "",
    success: "M91 115 Q100 130 109 115 Z",
    concern: "M94 121.5 Q100 119 106 121.5",
    error: "M93 123 Q100 116.5 107 123",
    sleeping: "M97 119 Q100 122 103 119",
  };
  if (cat) {
    // A little "w" for the calm moods.
    d.idle = "M92 118 Q96 122.5 100 118.5 Q104 122.5 108 118";
    d.listening = "M94 118.5 Q97 121.5 100 118.5 Q103 121.5 106 118.5";
    d.sleeping = "M95 119 Q97.5 121.5 100 119 Q102.5 121.5 105 119";
  }
  const filled = state === "success";
  return (
    <motion.path
      key={state}
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 18 }}
      d={d[state]}
      fill={filled ? skin.tongue : "none"}
      stroke={skin.ink}
      strokeWidth={filled ? 2.6 : 3}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ originX: 0.5, originY: 0.5 }}
    />
  );
}

function PollenOrbit({ skin }: { skin: MascotSkin }) {
  return (
    <g transform="translate(100 46) scale(1 0.34)">
      <motion.g animate={{ rotate: 360 }} transition={{ duration: 1.8, repeat: Infinity, ease: "linear" }}>
        {[0, 120, 240].map((deg, i) => (
          <circle
            key={deg}
            cx={Math.cos((deg * Math.PI) / 180) * 64}
            cy={Math.sin((deg * Math.PI) / 180) * 64}
            r={i === 0 ? 7 : 5.5}
            fill={i === 0 ? skin.pollen[0] : skin.pollen[1]}
            stroke={skin.ink}
            strokeWidth="1.5"
          />
        ))}
      </motion.g>
    </g>
  );
}

function PollenBurst({ reduce, skin }: { reduce: boolean; skin: MascotSkin }) {
  const bits = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2 - Math.PI / 2;
    return { x: Math.cos(a) * 92, y: Math.sin(a) * 86, r: i % 3 === 0 ? 5 : 3.4, hex: i % 3 === 0 };
  });
  return (
    <g transform="translate(100 108)">
      {bits.map((b, i) =>
        b.hex ? (
          <motion.path
            key={i}
            d="M0 -6 L5.2 -3 L5.2 3 L0 6 L-5.2 3 L-5.2 -3 Z"
            fill={skin.pollen[0]}
            stroke={skin.ink}
            strokeWidth="1"
            initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
            animate={reduce ? { x: b.x, y: b.y, opacity: 1, scale: 1 } : { x: b.x, y: b.y, opacity: [0, 1, 1, 0], scale: [0.4, 1.1, 1, 0.8], rotate: 60 }}
            transition={{ duration: 1.6, delay: 0.05 * i, repeat: reduce ? 0 : Infinity, repeatDelay: 0.8, ease: [0.22, 1, 0.36, 1] }}
          />
        ) : (
          <motion.circle
            key={i}
            r={b.r}
            fill={skin.pollen[1]}
            initial={{ cx: 0, cy: 0, opacity: 0 }}
            animate={reduce ? { cx: b.x, cy: b.y, opacity: 1 } : { cx: b.x, cy: b.y, opacity: [0, 1, 0] }}
            transition={{ duration: 1.6, delay: 0.05 * i, repeat: reduce ? 0 : Infinity, repeatDelay: 0.8, ease: [0.22, 1, 0.36, 1] }}
          />
        ),
      )}
    </g>
  );
}

function Zzz({ reduce }: { reduce: boolean }) {
  return (
    <g fontFamily="var(--font-display)" fontWeight="700" fill="var(--ink-3)">
      {[0, 1, 2].map((i) => (
        <motion.text
          key={i}
          x={150 + i * 10}
          y={60 - i * 16}
          fontSize={14 + i * 4}
          initial={{ opacity: 0, y: 0 }}
          animate={reduce ? { opacity: 0.8 } : { opacity: [0, 0.9, 0], y: [-0, -18] }}
          transition={{ duration: 3, delay: i * 0.9, repeat: reduce ? 0 : Infinity, ease: "easeOut" }}
        >
          z
        </motion.text>
      ))}
    </g>
  );
}

/* ---------------- State → motion ---------------- */

type Pose = { bob: number; period: number; rest: number; tilt: number; sway: number; scale: number };

/** Hover height (px in the 200-unit viewBox), loop period (s), resting offset, tilt and sway per mood. */
const POSES: Record<MascotState, Pose> = {
  idle: { bob: 7, period: 3.6, rest: 0, tilt: 0, sway: 1.2, scale: 1 },
  listening: { bob: 3, period: 2.2, rest: -3, tilt: 0, sway: 0.6, scale: 1.03 },
  processing: { bob: 3, period: 2, rest: -2, tilt: -2, sway: 3, scale: 1 },
  speaking: { bob: 4, period: 2.4, rest: 0, tilt: 0, sway: 1.5, scale: 1 },
  success: { bob: 10, period: 2.2, rest: -6, tilt: 0, sway: 3, scale: 1.04 },
  concern: { bob: 2, period: 3, rest: 0, tilt: -3, sway: 0.5, scale: 0.98 },
  error: { bob: 1, period: 3, rest: 3, tilt: 4, sway: 0, scale: 0.97 },
  sleeping: { bob: 1.5, period: 4.5, rest: 6, tilt: -5, sway: 0, scale: 0.98 },
};
const SOFT = { stiffness: 40, damping: 14, mass: 1 };

function wingMotion(state: MascotState, reduce: boolean): { left: TargetAndTransition; right: TargetAndTransition; transition: Transition } {
  if (state === "sleeping") return { left: { rotate: 26, scale: 0.92 }, right: { rotate: -26, scale: 0.92 }, transition: { duration: 0.8 } };
  if (reduce) return { left: { rotate: 0 }, right: { rotate: 0 }, transition: { duration: 0.2 } };
  const fast = state === "listening" || state === "success" || state === "processing";
  const amp = fast ? 16 : state === "concern" ? 6 : 10;
  return {
    left: { rotate: [0, -amp, 0], scaleY: [1, 0.86, 1] },
    right: { rotate: [0, amp, 0], scaleY: [1, 0.86, 1] },
    transition: { duration: fast ? 0.22 : 0.42, repeat: Infinity, ease: "easeInOut" },
  };
}

function antennaMotion(state: MascotState, reduce: boolean, side: -1 | 1): TargetAndTransition {
  if (reduce) return { rotate: state === "sleeping" ? side * 14 : state === "listening" ? side * -6 : 0 };
  switch (state) {
    case "listening":
      return { rotate: [side * -8, side * -12, side * -8], transition: { duration: 1.2, repeat: Infinity } };
    case "processing":
      return { rotate: [0, side * 14, 0, side * -6, 0], transition: { duration: 1.1, repeat: Infinity, delay: side === 1 ? 0.25 : 0 } };
    case "success":
      return { rotate: [0, side * 18, 0], transition: { duration: 0.6, repeat: Infinity, repeatDelay: 1.8 } };
    case "concern":
      return { rotate: side * -4, transition: { duration: 0.5 } };
    case "error":
      return { rotate: side * 20, transition: { type: "spring", stiffness: 120, damping: 8 } };
    case "sleeping":
      return { rotate: side * 16, transition: { duration: 1.2 } };
    default:
      return { rotate: [0, side * 4, 0], transition: { duration: 3.6, repeat: Infinity, ease: "easeInOut" } };
  }
}

function tailMotion(state: MascotState, reduce: boolean): TargetAndTransition {
  if (reduce) return { rotate: state === "sleeping" || state === "error" ? 14 : 0 };
  switch (state) {
    case "listening":
      return { rotate: [0, -5, 0], transition: { duration: 1.6, repeat: Infinity, ease: "easeInOut" } };
    case "processing":
      return { rotate: [-4, 10, -4], transition: { duration: 1.2, repeat: Infinity, ease: "easeInOut" } };
    case "success":
      return { rotate: [0, -16, 6, 0], transition: { duration: 0.9, repeat: Infinity, repeatDelay: 0.6 } };
    case "concern":
      return { rotate: 4, transition: { duration: 0.5 } };
    case "error":
      return { rotate: 14, transition: { type: "spring", stiffness: 90, damping: 10 } };
    case "sleeping":
      return { rotate: 18, transition: { duration: 1.4 } };
    default:
      return { rotate: [0, -8, 0], transition: { duration: 2.8, repeat: Infinity, ease: "easeInOut" } };
  }
}

function gazeFor(state: MascotState): { x: number; y: number } {
  switch (state) {
    case "processing":
      return { x: 0.7, y: -0.8 };
    case "concern":
      return { x: -0.3, y: 0.2 };
    case "error":
      return { x: 0, y: 0.6 };
    default:
      return { x: 0, y: 0 };
  }
}
