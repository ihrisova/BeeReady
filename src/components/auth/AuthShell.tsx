"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Eye, EyeOff } from "lucide-react";
import { CLOUD_PATH, Wordmark } from "@/components/brand/Wordmark";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import type { MascotState } from "@/lib/types";
import { tr } from "@/lib/i18n";

/** Split auth layout: Pip on the logo cloud, the form on a clean card. */
export function AuthShell({ title, subtitle, mood, children, footer }: { title: ReactNode; subtitle: string; mood: MascotState; children: ReactNode; footer: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <div className="mx-auto grid min-h-dvh max-w-[1180px] items-center gap-8 px-5 py-8 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:px-10">
      <section className="relative flex flex-col items-start lg:min-h-[560px] lg:justify-between">
        <Link href="/" aria-label={tr("BeeReady начало", "BeeReady home")}>
          <Wordmark />
        </Link>
        <div className="mt-8 flex items-center gap-5 lg:mt-0 lg:block">
          <div className="relative shrink-0">
            {/* The logo's cloud, behind Pip */}
            <svg aria-hidden viewBox="40 30 320 186" className="absolute -left-12 -top-6 -z-10 hidden h-[190px] w-[310px] lg:block">
              <path d={CLOUD_PATH} fill="var(--honey-soft)" stroke="var(--line-strong)" strokeWidth="3" strokeLinejoin="round" />
            </svg>
            <div className="hidden lg:block">
              <BeeMascot state={mood} size={200} />
            </div>
            <div className="lg:hidden">
              <BeeMascot state={mood} size={92} />
            </div>
          </div>
          <div className="lg:mt-16">
            <h1 className="display text-[38px] leading-[1.02] sm:text-[50px]">{title}</h1>
            <p className="mt-3 max-w-[26rem] text-[16px] text-ink-2">{subtitle}</p>
          </div>
        </div>
        <p className="mt-6 hidden text-[13px] text-ink-3 lg:block">{tr("Биби планира назад от момента, в който трябва да тръгнеш, а ти просто се приготвяш.", "Bibi plans backwards from when you need to leave, and you just get ready.")}</p>
      </section>
      <motion.section
        initial={reduce ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 220, damping: 26 }}
        className="surface-2 rounded-[28px] p-6 sm:p-9"
      >
        {children}
        <div className="mt-6 border-t border-line pt-5 text-center text-[14px] text-ink-2">{footer}</div>
      </motion.section>
    </div>
  );
}

export function Field({
  id,
  label,
  type = "text",
  value,
  onChange,
  autoComplete,
  hint,
  error,
  minLength,
}: {
  id: string;
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  hint?: string;
  error?: string | null;
  minLength?: number;
}) {
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[14px] font-semibold text-ink">
        {label}
      </label>
      <div className={`flex items-center rounded-2xl border bg-card transition focus-within:border-ink focus-within:ring-4 focus-within:ring-honey-soft ${error ? "border-clay-ink" : "border-line-strong"}`}>
        <input
          id={id}
          type={isPassword && show ? "text" : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          minLength={minLength}
          required
          aria-invalid={Boolean(error)}
          aria-describedby={hint || error ? `${id}-hint` : undefined}
          className="h-12 min-w-0 flex-1 rounded-2xl bg-transparent px-4 text-[16px] text-ink placeholder:text-ink-4 focus:outline-none"
        />
        {isPassword && (
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? tr("Скрий паролата", "Hide password") : tr("Покажи паролата", "Show password")} className="mr-2 flex size-9 items-center justify-center rounded-full text-ink-3 hover:bg-paper-2 hover:text-ink">
            {show ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
          </button>
        )}
      </div>
      {(hint || error) && (
        <p id={`${id}-hint`} className={`mt-1.5 text-[13px] ${error ? "text-clay-ink" : "text-ink-3"}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

/** Only allow same-site relative redirects. */
export function safeNext(next: string | null, fallback: string) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}
