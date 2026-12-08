"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, ChevronDown } from "lucide-react";

export interface DropdownOption<T extends string> {
  value: T;
  label: string;
  /** Optional second line under the label. */
  hint?: string;
}

/**
 * The app's dropdown: a themed listbox that replaces the native <select>
 * (whose popup ignores the theme, clips in rounded pills and looks different per browser).
 * Keyboard: Enter/Space/↓ opens, ↑/↓/Home/End move, typing jumps, Enter picks, Esc/Tab closes.
 */
export function Dropdown<T extends string>({
  value,
  onChange,
  options,
  label,
  hideLabel = false,
  className = "",
  size = "md",
  align = "start",
}: {
  value: T;
  onChange: (v: T) => void;
  options: DropdownOption<T>[];
  /** Accessible name; shown before the button unless hideLabel. */
  label: string;
  hideLabel?: boolean;
  className?: string;
  size?: "sm" | "md";
  align?: "start" | "end";
}) {
  const id = useId();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [up, setUp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const current = options.find((o) => o.value === value);

  // Open upwards when there isn't room below.
  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const r = button.current.getBoundingClientRect();
    const need = Math.min(320, options.length * 44 + 16);
    setUp(window.innerHeight - r.bottom < need && r.top > window.innerHeight - r.bottom);
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  // While open, the list itself holds focus and tracks the active option.
  useEffect(() => {
    if (open) list.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const openList = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const pick = (i: number) => {
    const o = options[i];
    if (o) onChange(o.value);
    setOpen(false);
    button.current?.focus();
  };

  const onKey = (e: KeyboardEvent) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openList();
      }
      return;
    }
    if (e.key === "ArrowDown") setActive((a) => Math.min(options.length - 1, a + 1));
    else if (e.key === "ArrowUp") setActive((a) => Math.max(0, a - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(options.length - 1);
    else if (e.key === "Enter" || e.key === " ") pick(active);
    else if (e.key === "Escape") {
      setOpen(false);
      button.current?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
      button.current?.focus();
      return;
    } else if (e.key.length === 1) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase(), at: now };
      const hit = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (hit >= 0) setActive(hit);
    } else return;
    e.preventDefault();
  };

  const h = size === "sm" ? "h-10 text-[13.5px]" : "h-11 text-[14px]";

  return (
    <div ref={root} className={`relative inline-flex items-center gap-2 ${className}`}>
      <span id={`${id}-label`} className={hideLabel ? "sr-only" : "text-[14px] text-ink-3"}>
        {label}
      </span>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-controls={open ? `${id}-list` : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKey}
        className={`${h} inline-flex min-w-0 items-center gap-2 rounded-full border border-line-strong bg-card pl-4 pr-3 font-medium text-ink shadow-1 transition hover:border-ink/30 focus:outline-none focus-visible:ring-4 focus-visible:ring-honey-soft ${open ? "ring-4 ring-honey-soft" : ""}`}
      >
        <span id={`${id}-value`} className="min-w-0 truncate">
          {current?.label ?? "—"}
        </span>
        <ChevronDown className={`size-4 shrink-0 text-ink-3 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            ref={list}
            id={`${id}-list`}
            role="listbox"
            tabIndex={-1}
            aria-labelledby={`${id}-label`}
            aria-activedescendant={`${id}-opt-${active}`}
            onKeyDown={onKey}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: up ? 6 : -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: up ? 4 : -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className={`absolute z-50 max-h-[320px] focus:outline-none min-w-full overflow-y-auto rounded-[20px] border border-line-strong bg-card p-1.5 shadow-3 ${up ? "bottom-full mb-2" : "top-full mt-2"} ${align === "end" ? "right-0" : hideLabel ? "left-0" : "right-0"}`}
            style={{ transformOrigin: up ? "bottom" : "top" }}
          >
            {options.map((o, i) => {
              const selected = o.value === value;
              return (
                <li
                  key={o.value}
                  id={`${id}-opt-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={selected}
                  onPointerEnter={() => setActive(i)}
                  onClick={() => pick(i)}
                  className={`flex cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-[14px] px-3 py-2.5 text-[14px] ${i === active ? "bg-honey-soft/60" : ""} ${selected ? "font-semibold text-ink" : "text-ink-2"}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block">{o.label}</span>
                    {o.hint && <span className="block text-[12.5px] font-normal text-ink-3">{o.hint}</span>}
                  </span>
                  <Check className={`size-4 shrink-0 text-amber-ink ${selected ? "opacity-100" : "opacity-0"}`} aria-hidden />
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
