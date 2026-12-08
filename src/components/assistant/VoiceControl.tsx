"use client";

import { useRef } from "react";
import { motion, useTransform, type MotionValue } from "motion/react";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import { usePip } from "./PipProvider";
import { tr } from "@/lib/i18n";

const HOLD_MS = 280;

/**
 * Pip as a control: tap to start/stop listening, or press-and-hold for
 * push-to-talk (release to send). Works with keyboard (Enter/Space).
 */
export function PipButton({
  size = 120,
  onTap,
  className = "",
  showHint = false,
  label = tr("Говори с Биби — натисни или задръж", "Talk to Bibi — tap or hold"),
}: {
  label?: string;
  size?: number;
  onTap?: () => void;
  className?: string;
  showHint?: boolean;
}) {
  const { mood, amplitude, listening, startListening, stopListening, toggleListening } = usePip();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holding = useRef(false);

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    holding.current = false;
    timer.current = setTimeout(() => {
      holding.current = true;
      void startListening();
    }, HOLD_MS);
  };
  const up = () => {
    if (timer.current) clearTimeout(timer.current);
    if (holding.current) {
      holding.current = false;
      stopListening();
      return;
    }
    if (onTap) onTap();
    else toggleListening();
  };
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    if (holding.current) {
      holding.current = false;
      stopListening();
    }
  };

  return (
    <div className={`relative inline-flex flex-col items-center ${className}`}>
      <motion.button
        type="button"
        aria-label={listening ? tr("Спри слушането", "Stop listening") : label}
        aria-pressed={listening}
        onPointerDown={down}
        onPointerUp={up}
        onPointerLeave={cancel}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (onTap) onTap();
            else toggleListening();
          }
        }}
        whileTap={{ scale: 0.94 }}
        transition={{ type: "spring", stiffness: 420, damping: 22 }}
        className="relative touch-none select-none rounded-full outline-offset-8"
        style={{ width: size, height: size }}
      >
        <BeeMascot state={mood} size={size} amplitude={amplitude} />
      </motion.button>
      {showHint && (
        <span className="eyebrow mt-1 text-center">
          {listening ? tr("Слушам… пусни или натисни, за да изпратиш", "Listening… release or tap to send") : mood === "processing" ? tr("Мисли", "Thinking") : mood === "speaking" ? tr("Говори", "Speaking") : tr("Натисни или задръж, за да говориш", "Tap or hold to talk")}
        </span>
      )}
    </div>
  );
}

/** Five soft bars that dance with live amplitude. */
export function VoiceWave({ amplitude, active, className = "" }: { amplitude: MotionValue<number>; active: boolean; className?: string }) {
  const weights = [0.45, 0.8, 1, 0.75, 0.5];
  return (
    <span className={`inline-flex h-5 items-center gap-[3px] ${className}`} aria-hidden>
      {weights.map((w, i) => (
        <Bar key={i} amplitude={amplitude} weight={w} active={active} delay={i * 0.08} />
      ))}
    </span>
  );
}

function Bar({ amplitude, weight, active, delay }: { amplitude: MotionValue<number>; weight: number; active: boolean; delay: number }) {
  const h = useTransform(amplitude, [0, 1], [4, 20 * weight + 4]);
  return active ? (
    <motion.span className="w-[3px] rounded-full bg-current" style={{ height: h }} />
  ) : (
    <motion.span
      className="w-[3px] rounded-full bg-current opacity-60"
      animate={{ height: [4, 4 + 7 * weight, 4] }}
      transition={{ duration: 1.4, repeat: Infinity, delay, ease: "easeInOut" }}
    />
  );
}
