"use client";

import { motion, type HTMLMotionProps } from "motion/react";
import type { ReactNode } from "react";

type Variant = "honey" | "glass" | "ink" | "ghost" | "outline";
type Size = "sm" | "md" | "lg";

interface Props extends Omit<HTMLMotionProps<"button">, "children"> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  trailing?: ReactNode;
  children?: ReactNode;
}

const variants: Record<Variant, string> = {
  honey: "btn-honey font-semibold",
  glass: "surface-1 text-ink font-medium hover:bg-paper-2",
  ink: "bg-ink text-paper font-semibold",
  ghost: "text-ink-2 hover:text-ink hover:bg-ink/5 font-medium",
  outline: "text-ink font-medium ring-1 ring-inset ring-line-strong hover:bg-ink/[0.04]",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-[13px] gap-1.5",
  md: "h-11 px-5 text-[15px] gap-2",
  lg: "h-14 px-7 text-base gap-2.5",
};

/** Pill button with a springy press. Pills (not rounded rectangles) are BeeReady's action shape. */
export function Button({ variant = "glass", size = "md", icon, trailing, children, className = "", ...rest }: Props) {
  return (
    <motion.button
      whileTap={{ scale: 0.96 }}
      whileHover={{ y: -1 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full transition-colors duration-200 disabled:pointer-events-none disabled:opacity-45 ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      {icon}
      {children && <span className="relative">{children}</span>}
      {trailing}
    </motion.button>
  );
}

export function IconButton({ label, children, className = "", variant = "glass", ...rest }: Omit<Props, "icon" | "size"> & { label: string }) {
  return (
    <motion.button
      aria-label={label}
      title={label}
      whileTap={{ scale: 0.92 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors ${variants[variant]} ${className}`}
      {...rest}
    >
      {children}
    </motion.button>
  );
}
