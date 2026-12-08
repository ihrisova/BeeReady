"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Check, Pencil, Pin, Trash2 } from "lucide-react";
import { forgetMemory, updateMemory } from "@/lib/actions";
import type { Memory, MemoryCategory } from "@/lib/types";

const CAT: Record<MemoryCategory, { label: string; color: string }> = {
  timing: { label: "Време", color: "var(--honey)" },
  routine: { label: "Рутина", color: "var(--mist)" },
  style: { label: "Стил", color: "var(--rose)" },
  preference: { label: "Предпочитание", color: "var(--sage)" },
  life: { label: "Живот", color: "var(--clay)" },
};

const SOURCE: Record<Memory["source"], string> = {
  onboarding: "От настройката",
  learned: "Научено от рутините ти",
  you: "Ти ми каза",
};

/** A memory reads like a note Pip wrote down — editable, pinnable, forgettable. */
export function MemoryCard({ memory, compact = false }: { memory: Memory; compact?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(memory.text);
  const cat = CAT[memory.category];
  return (
    <motion.article layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} className="group relative rounded-[24px] bg-paper/70 px-5 py-4 ring-1 ring-line transition hover:shadow-1 dark:bg-paper-2/70">
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">
        <span className="size-2 rounded-full" style={{ background: cat.color }} />
        {cat.label}
        {memory.pinned && <Pin className="size-3 fill-current text-amber-ink" />}
      </div>
      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) updateMemory(memory.id, { text: text.trim() });
            setEditing(false);
          }}
          className="mt-2 flex items-start gap-2"
        >
          <label htmlFor={`mem-${memory.id}`} className="sr-only">
            Редактирай спомен
          </label>
          <textarea
            id={`mem-${memory.id}`}
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
              if (e.key === "Escape") {
                setText(memory.text);
                setEditing(false);
              }
            }}
            rows={2} className="display min-w-0 flex-1 resize-none bg-transparent text-[20px] leading-snug focus:outline-none" />
          <button type="submit" aria-label="Запази спомена" className="rounded-full bg-ink p-2 text-paper">
            <Check className="size-4" />
          </button>
        </form>
      ) : (
        <p className={`display mt-2 leading-snug ${compact ? "text-[19px]" : "text-[21px]"}`}>{memory.text}</p>
      )}
      {!compact && (
        <div className="mt-3 flex items-center justify-between">
          <span className="text-[12px] text-ink-4">{SOURCE[memory.source]}</span>
          <span className="flex gap-1 opacity-70 transition group-hover:opacity-100 group-focus-within:opacity-100">
            <button aria-label={memory.pinned ? "Откачи" : "Закачи"} onClick={() => updateMemory(memory.id, { pinned: !memory.pinned })} className="rounded-full p-2 text-ink-3 transition hover:bg-ink/5 hover:text-ink">
              <Pin className={`size-4 ${memory.pinned ? "fill-current" : ""}`} />
            </button>
            <button aria-label="Редактирай" onClick={() => setEditing(true)} className="rounded-full p-2 text-ink-3 transition hover:bg-ink/5 hover:text-ink">
              <Pencil className="size-4" />
            </button>
            <button aria-label="Забрави" onClick={() => forgetMemory(memory.id)} className="rounded-full p-2 text-ink-3 transition hover:bg-clay/15 hover:text-clay-ink">
              <Trash2 className="size-4" />
            </button>
          </span>
        </div>
      )}
    </motion.article>
  );
}

export const MEMORY_CATEGORIES = CAT;
