"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Bug, Check, X } from "lucide-react";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import { Button, IconButton } from "@/components/ui/Button";
import { api } from "@/lib/api";
import { locale, tr } from "@/lib/i18n";

type Severity = "low" | "medium" | "high";
export interface BugReportItem {
  id: string;
  title: string;
  description: string;
  severity: Severity;
  status: "open" | "in_progress" | "resolved" | "wont_fix";
  page: string | null;
  adminNote: string | null;
  createdAt: string;
}

const Ctx = createContext<{ openReport: () => void }>({ openReport: () => {} });
export const useBugReport = () => useContext(Ctx);

const SEVERITY = (): { id: Severity; label: string; hint: string }[] => ([
  { id: "low", label: tr("Дребно", "Minor"), hint: tr("Изглежда странно", "Looks odd") },
  { id: "medium", label: tr("Дразнещо", "Annoying"), hint: tr("Пречи", "Gets in the way") },
  { id: "high", label: tr("Блокира", "Blocking"), hint: tr("Не мога да продължа", "I can't continue") },
]);

/** App-wide "Report a bug" sheet. Sends the page and browser along with the report. */
export function BugReportProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openReport = useCallback(() => setOpen(true), []);
  return (
    <Ctx.Provider value={{ openReport }}>
      {children}
      <AnimatePresence>{open && <BugReportDialog onClose={() => setOpen(false)} />}</AnimatePresence>
    </Ctx.Provider>
  );
}

function BugReportDialog({ onClose }: { onClose: () => void }) {
  const path = usePathname();
  const reduce = useReducedMotion();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<Severity>("medium");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const valid = title.trim().length >= 3 && description.trim().length >= 10;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setState("sending");
    setError(null);
    try {
      await api("/bugs", { method: "POST", json: { title: title.trim(), description: description.trim(), severity, page: path, userAgent: navigator.userAgent } });
      setState("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Не успях да го изпратя.", "I couldn't send it."));
      setState("idle");
    }
  };

  return (
    <motion.div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-scrim/35" onClick={onClose} />
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-labelledby="bug-title"
        initial={reduce ? false : { y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={reduce ? { opacity: 0 } : { y: 40, opacity: 0 }}
        transition={{ type: "spring", stiffness: 300, damping: 32 }}
        className="surface-3 relative max-h-[92dvh] w-full max-w-[520px] overflow-y-auto rounded-t-[28px] p-6 sm:rounded-[28px] sm:p-8"
      >
        <IconButton label={tr("Затвори", "Close")} variant="ghost" className="absolute right-4 top-4 size-9" onClick={onClose}>
          <X className="size-4.5" />
        </IconButton>
        {state === "sent" ? (
          <div className="flex flex-col items-center py-6 text-center">
            <BeeMascot state="success" size={110} />
            <h2 id="bug-title" className="display mt-4 text-[28px] leading-none">
              {tr("Благодаря, получих го!", "Thanks, got it!")}
            </h2>
            <p className="mt-2 max-w-[22rem] text-ink-2">{tr("Сигналът ти е при екипа. Можеш да следиш статуса му в Ти → Твоите сигнали за грешки.", "Your report is with the team. You can follow its status in You → Your bug reports.")}</p>
            <Button variant="honey" className="mt-6" onClick={onClose} icon={<Check className="size-4.5" />}>
              {tr("Готово", "Done")}
            </Button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <div className="flex items-center gap-3">
              <span className="hex flex size-11 items-center justify-center bg-honey text-ink">
                <Bug className="size-5" />
              </span>
              <div>
                <h2 id="bug-title" className="display text-[26px] leading-none">
                  {tr("Съобщи за грешка", "Report a bug")}
                </h2>
                <p className="mt-1 text-[13px] text-ink-3">We&apos;ll include the page you&apos;re on ({path}) and your browser.</p>
              </div>
            </div>
            <label htmlFor="bug-t" className="mt-6 block text-[14px] font-semibold">
              {tr("Какво се обърка?", "What went wrong?")}
            </label>
            <input
              id="bug-t"
              value={title}
              maxLength={140}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tr("напр. Биби пропусна стъпката за косата", "e.g. Bibi skipped the hair step")}
              className="mt-1.5 h-12 w-full rounded-2xl border border-line-strong bg-card px-4 text-[16px] focus:border-ink focus:outline-none focus:ring-4 focus:ring-honey-soft"
            />
            <label htmlFor="bug-d" className="mt-4 block text-[14px] font-semibold">
              {tr("Какво очакваше и какво се случи?", "What did you expect, and what happened?")}
            </label>
            <textarea
              id="bug-d"
              value={description}
              maxLength={5000}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              placeholder={tr("Стъпките, с които се получава, помагат много.", "The steps that make it happen help a lot.")}
              className="mt-1.5 w-full resize-y rounded-2xl border border-line-strong bg-card px-4 py-3 text-[15px] focus:border-ink focus:outline-none focus:ring-4 focus:ring-honey-soft"
            />
            {!valid && (title || description) && (
              <p className="mt-1.5 text-[13px] text-ink-3">
                {title.trim().length < 3 ? tr("Дай кратко заглавие (поне 3 символа).", "Give it a short title (at least 3 characters).") : tr(`Още няколко думи, моля (още ${Math.max(0, 10 - description.trim().length)} символа).`, `A few more words, please (${Math.max(0, 10 - description.trim().length)} more characters).`)}
              </p>
            )}
            <fieldset className="mt-4">
              <legend className="text-[14px] font-semibold">{tr("Колко е сериозно?", "How serious is it?")}</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {SEVERITY().map((s) => (
                  <label key={s.id} className={`cursor-pointer rounded-2xl border px-3 py-2.5 text-center transition ${severity === s.id ? "border-ink bg-honey-soft" : "border-line-strong bg-card hover:bg-paper-2"}`}>
                    <input type="radio" name="severity" value={s.id} checked={severity === s.id} onChange={() => setSeverity(s.id)} className="sr-only" />
                    <span className="block text-[14px] font-semibold">{s.label}</span>
                    <span className="block text-[12px] text-ink-3">{s.hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {error && (
              <p role="alert" className="mt-4 rounded-2xl bg-clay/20 px-4 py-2.5 text-[14px] text-clay-ink">
                {error}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                {tr("Отказ", "Cancel")}
              </Button>
              <Button type="submit" variant="honey" disabled={!valid || state === "sending"}>
                {state === "sending" ? tr("Изпращане…", "Sending…") : tr("Изпрати сигнала", "Send report")}
              </Button>
            </div>
          </form>
        )}
      </motion.section>
    </motion.div>
  );
}

const STATUS_LABEL = (): Record<BugReportItem["status"], string> => ({ open: tr("Отворен", "Open"), in_progress: tr("Преглежда се", "Being looked at"), resolved: tr("Оправен", "Fixed"), wont_fix: tr("Няма да се оправя", "Won't fix") });
const STATUS_TONE: Record<BugReportItem["status"], string> = {
  open: "bg-paper-3 text-ink-2",
  in_progress: "bg-mist/40 text-mist-ink",
  resolved: "bg-sage/40 text-sage-ink",
  wont_fix: "bg-ink/10 text-ink-3",
};

/** The signed-in user's own reports, for the Profile page. */
export function MyBugReports() {
  const { openReport } = useBugReport();
  const [items, setItems] = useState<BugReportItem[] | null>(null);
  useEffect(() => {
    let alive = true;
    api<BugReportItem[]>("/bugs/mine")
      .then((r) => alive && setItems(r))
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, []);
  return (
    <div>
      {items === null ? (
        <p className="py-4 text-[14px] text-ink-3">{tr("Зареждане…", "Loading…")}</p>
      ) : items.length === 0 ? (
        <p className="py-4 text-[14px] text-ink-3">{tr("Още няма сигнали. Ако нещо не е наред, кажи ни.", "No reports yet. If something's wrong, let us know.")}</p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((b) => (
            <li key={b.id} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold">{b.title}</p>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${STATUS_TONE[b.status]}`}>{STATUS_LABEL()[b.status]}</span>
              </div>
              <p className="mt-0.5 text-[13px] text-ink-3">{new Date(b.createdAt).toLocaleDateString(locale(), { day: "numeric", month: "short" })}</p>
              {b.adminNote && <p className="mt-1.5 rounded-xl bg-paper-2 px-3 py-2 text-[13.5px] text-ink-2">Team: {b.adminNote}</p>}
            </li>
          ))}
        </ul>
      )}
      <Button variant="outline" size="sm" className="mt-3" icon={<Bug className="size-4" />} onClick={openReport}>
        {tr("Съобщи за грешка", "Report a bug")}
      </Button>
    </div>
  );
}
