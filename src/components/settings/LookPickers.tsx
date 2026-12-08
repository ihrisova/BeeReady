"use client";

import { motion, useReducedMotion } from "motion/react";
import { Check } from "lucide-react";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import { setState, useApp } from "@/lib/store";
import { DEFAULT_THEME, MASCOTS, THEMES, themeById, type MascotId, type ThemeId } from "@/lib/themes";
import { tr } from "@/lib/i18n";

/** Theme cards. Each card sets its own data-palette, so it previews in its own colours and type. */
export function ThemePicker() {
  const { settings } = useApp();
  const current = settings.palette ?? DEFAULT_THEME;
  const reduce = useReducedMotion();
  const choose = (id: ThemeId) => setState({ settings: { ...settings, palette: id } });

  return (
    <div role="radiogroup" aria-label={tr("Тема", "Theme")} className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-3">
      {THEMES().map((t) => {
        const selected = current === t.id;
        return (
          <motion.button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => choose(t.id)}
            whileTap={reduce ? undefined : { scale: 0.985 }}
            data-palette={t.id}
            className={`relative overflow-hidden rounded-[26px] bg-paper p-4 text-left font-sans text-ink transition-shadow ${selected ? "shadow-2 ring-2 ring-ink" : "ring-1 ring-line-strong hover:shadow-1"}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <BeeMascot variant={t.mascot} state="idle" size={46} title={`${t.name} theme mascot`} />
                <span>
                  <span className="display block text-[22px] leading-none">{t.name}</span>
                  <span className="mt-1 block text-[13px] text-ink-3">{t.blurb}</span>
                </span>
              </div>
              <span className={`flex size-6 shrink-0 items-center justify-center rounded-full ${selected ? "bg-ink text-paper" : "ring-1 ring-line-strong"}`}>
                {selected && <Check className="size-3.5" strokeWidth={3} />}
              </span>
            </div>
            <div className="mt-4 flex h-9 overflow-hidden rounded-full ring-1 ring-line">
              {t.swatches.map((c) => (
                <span key={c} className="flex-1" style={{ background: c }} />
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="btn-honey rounded-full px-3.5 py-1.5 text-[13px] font-semibold">{tr("Започни рутина", "Start routine")}</span>
              <span className="surface-1 rounded-full px-3 py-1.5 text-[13px] font-medium text-ink-2">{tr("тръгване 07:40", "leave 07:40")}</span>
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}

/** Pip's look. "Match theme" follows whatever mascot the theme suggests. */
export function MascotPicker() {
  const { settings } = useApp();
  const current = settings.mascot ?? "auto";
  const themeMascot = themeById(settings.palette).mascot;
  const choose = (id: MascotId | "auto") => setState({ settings: { ...settings, mascot: id } });
  const options: { id: MascotId | "auto"; name: string; blurb: string; variant: MascotId }[] = [
    { id: "auto", name: tr("Като темата", "Match the theme"), blurb: tr("Биби се сменя заедно с темата.", "Bibi changes along with the theme."), variant: themeMascot },
    ...MASCOTS().map((m) => ({ id: m.id, name: m.name, blurb: m.blurb, variant: m.id })),
  ];

  return (
    <div role="radiogroup" aria-label={tr("Визията на Биби", "Bibi's look")} className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-3">
      {options.map((o) => {
        const selected = current === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => choose(o.id)}
            className={`flex flex-col items-center gap-2 rounded-[26px] px-3 pb-4 pt-3 text-center transition ${selected ? "bg-card shadow-2 ring-2 ring-ink" : "ring-1 ring-inset ring-line hover:bg-ink/[0.03]"}`}
          >
            <BeeMascot variant={o.variant} state={selected ? "success" : "idle"} size={78} title={tr(`Биби: ${o.name}`, `Bibi: ${o.name}`)} />
            <span className="text-[15px] font-semibold text-ink">{o.name}</span>
            <span className="text-[12px] leading-snug text-ink-3">{o.blurb}</span>
          </button>
        );
      })}
    </div>
  );
}
