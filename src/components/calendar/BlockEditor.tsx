"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Trash2, X } from "lucide-react";
import { addCalendarItems, removeCalendarItem, updateCalendarItem } from "@/lib/actions";
import { CAL_KIND, CAL_KINDS, fromMinutes, newItem, tintVars, toMinutes } from "@/lib/calendar";
import type { CalendarItem, CalendarKind } from "@/lib/types";
import { KIND_ICON } from "./kindIcons";
import { tr } from "@/lib/i18n";

/** Monday-first weekdays: a one-letter chip label and the full name, in the active language. */
const DAYS = () => [
  { d: 1, l: tr("П", "M"), n: tr("Понеделник", "Monday") },
  { d: 2, l: tr("В", "T"), n: tr("Вторник", "Tuesday") },
  { d: 3, l: tr("С", "W"), n: tr("Сряда", "Wednesday") },
  { d: 4, l: tr("Ч", "T"), n: tr("Четвъртък", "Thursday") },
  { d: 5, l: tr("П", "F"), n: tr("Петък", "Friday") },
  { d: 6, l: tr("С", "S"), n: tr("Събота", "Saturday") },
  { d: 0, l: tr("Н", "S"), n: tr("Неделя", "Sunday") },
];

export type EditorTarget = { mode: "new"; date: string; start?: string } | { mode: "edit"; item: CalendarItem };

/** Sheet for adding or editing a calendar block. */
export function BlockEditor({ target, onClose }: { target: EditorTarget | null; onClose: () => void }) {
  const reduce = useReducedMotion();
  const sheet = useRef<HTMLDivElement>(null);
  const open = Boolean(target);
  // The parent re-renders every second (clock), so read onClose through a ref
  // and only re-run the effect when the sheet opens or closes.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!open) return;
    // Remember what opened the sheet so focus can go back there on close.
    const opener = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key !== "Tab" || !sheet.current) return;
      const items = [...sheet.current.querySelectorAll<HTMLElement>("button, input, select, textarea, [href]")].filter((el) => !el.hasAttribute("disabled"));
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [open]);

  return (
    <AnimatePresence>
      {target && (
        <>
          <motion.div key="scrim" className="fixed inset-0 z-50 bg-scrim/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            key="sheet"
            ref={sheet}
            role="dialog"
            aria-modal="true"
            aria-label={target.mode === "new" ? tr("Добави в календара", "Add to calendar") : tr("Редактирай блок", "Edit block")}
            className="surface-3 fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-[30px] sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[520px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[30px]"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 40 }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
          >
            <EditorForm key={target.mode === "edit" ? target.item.id : `new-${target.date}`} target={target} onClose={onClose} />
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function EditorForm({ target, onClose }: { target: EditorTarget; onClose: () => void }) {
  const init = target.mode === "edit" ? target.item : null;
  const startInit = init?.start ?? (target.mode === "new" ? target.start : undefined) ?? "09:00";
  const [title, setTitle] = useState(init?.title ?? "");
  const [kind, setKind] = useState<CalendarKind>(init?.kind ?? "class");
  const [date, setDate] = useState(init?.date ?? (target.mode === "new" ? target.date : ""));
  const [start, setStart] = useState(startInit);
  const [end, setEnd] = useState(init?.end ?? fromMinutes(toMinutes(startInit) + 60));
  const [repeat, setRepeat] = useState<number[]>(init?.repeat ?? []);
  const [location, setLocation] = useState(init?.location ?? "");
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // After this tick, so the sheet has recorded the opener before focus moves.
    const id = setTimeout(() => titleRef.current?.focus(), 0);
    return () => clearTimeout(id);
  }, []);

  const save = () => {
    const t = title.trim();
    if (!t) return setError(tr("Дай му име.", "Give it a name."));
    if (!date) return setError(tr("Избери дата.", "Pick a date."));
    if (toMinutes(end) <= toMinutes(start)) return setError(tr("Краят трябва да е след началото.", "The end has to be after the start."));
    const data = { title: t, kind, date, start, end, repeat: repeat.length ? repeat : undefined, location: location.trim() || undefined };
    if (target.mode === "edit") updateCalendarItem(target.item.id, data);
    else addCalendarItems([newItem({ ...data, source: "you" })]);
    onClose();
  };

  const field = "h-11 w-full rounded-2xl bg-paper-2/70 px-3.5 text-[15px] text-ink ring-1 ring-inset ring-line focus:ring-2 focus:ring-honey-deep";

  return (
    <form
      className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="flex items-center justify-between">
        <h2 className="display text-[26px]">{target.mode === "new" ? tr("Добави в календара", "Add to calendar") : tr("Редактирай блок", "Edit block")}</h2>
        <button type="button" onClick={onClose} aria-label={tr("Затвори", "Close")} className="flex size-10 items-center justify-center rounded-full text-ink-2 hover:bg-ink/5">
          <X className="size-5" />
        </button>
      </div>

      <label className="mt-4 block">
        <span className="eyebrow">{tr("Какво", "What")}</span>
        <input ref={titleRef} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr("напр. Лекции, Смяна, Фитнес", "e.g. Lectures, Shift, Gym")} className={`${field} mt-1.5`} maxLength={60} />
      </label>

      <fieldset className="mt-4">
        <legend className="eyebrow">{tr("Вид", "Type")}</legend>
        <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
          {CAL_KINDS.map((k) => {
            const Icon = KIND_ICON[k];
            const on = kind === k;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => setKind(k)}
                style={tintVars(k) as React.CSSProperties}
                className={`flex min-w-0 flex-col items-center gap-1 rounded-2xl px-0.5 py-2 text-[11px] leading-tight transition ${on ? "bg-(--t) font-bold text-(--t-ink) ring-2 ring-(--t-ink)" : "text-ink-2 ring-1 ring-inset ring-line hover:bg-ink/[0.03]"}`}
              >
                <Icon className="size-[18px]" />
                <span className="w-full truncate text-center">{CAL_KIND[k].label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <label className="col-span-2 block sm:col-span-1">
          <span className="eyebrow">{repeat.length ? tr("Начало от", "Starting from") : tr("Дата", "Date")}</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${field} mt-1.5`} />
        </label>
        <label className="block">
          <span className="eyebrow">{tr("От", "From")}</span>
          <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className={`${field} tabular mt-1.5`} />
        </label>
        <label className="block">
          <span className="eyebrow">{tr("До", "To")}</span>
          <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={`${field} tabular mt-1.5`} />
        </label>
      </div>

      <fieldset className="mt-4">
        <legend className="eyebrow">{tr("Повтаряй всяка седмица", "Repeat every week")}</legend>
        <div className="mt-2 grid grid-cols-7 gap-1.5">
          {DAYS().map(({ d, l, n }) => {
            const on = repeat.includes(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                aria-label={n}
                onClick={() => setRepeat((r) => (on ? r.filter((x) => x !== d) : [...r, d]))}
                className={`flex aspect-square w-full max-w-11 items-center justify-center justify-self-center rounded-full text-[13px] font-semibold transition ${on ? "btn-honey" : "text-ink-2 ring-1 ring-inset ring-line-strong hover:bg-ink/[0.04]"}`}
              >
                {l}
              </button>
            );
          })}
        </div>
      </fieldset>

      <label className="mt-4 block">
        <span className="eyebrow">{tr("Къде (по желание)", "Where (optional)")}</span>
        <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder={tr("напр. зала 204", "e.g. room 204")} className={`${field} mt-1.5`} maxLength={60} />
      </label>

      {error && (
        <p role="alert" className="mt-3 rounded-2xl bg-clay/20 px-3 py-2 text-[13.5px] text-clay-ink">
          {error}
        </p>
      )}

      <div className="mt-6 flex items-center gap-2">
        {target.mode === "edit" && (
          <button
            type="button"
            onClick={() => {
              removeCalendarItem(target.item.id);
              onClose();
            }}
            className="inline-flex h-12 items-center gap-2 rounded-full px-4 text-[14.5px] font-semibold text-clay-ink hover:bg-clay/15"
          >
            <Trash2 className="size-4" /> {tr("Изтрий", "Delete")}
          </button>
        )}
        <span className="flex-1" />
        <button type="button" onClick={onClose} className="h-12 rounded-full px-5 text-[14.5px] font-semibold text-ink-2 hover:bg-ink/5">
          {tr("Отказ", "Cancel")}
        </button>
        <button type="submit" className="btn-honey h-12 rounded-full px-6 text-[15px] font-semibold">
          {target.mode === "new" ? tr("Добави", "Add") : tr("Запази", "Save")}
        </button>
      </div>
    </form>
  );
}
