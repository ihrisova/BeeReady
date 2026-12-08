"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { LogOut, Moon, Plus, Shield, Sun } from "lucide-react";
import { MyBugReports } from "@/components/feedback/BugReport";
import { logout, useAuth } from "@/lib/auth";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import { MascotPicker, ThemePicker } from "@/components/settings/LookPickers";
import { MemoryCard, MEMORY_CATEGORIES } from "@/components/memory/MemoryCard";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { MinuteStepper, Toggle } from "@/components/ui/Controls";
import { addMemory, setActivityEstimate, updateProfile } from "@/lib/actions";
import { KIND } from "@/lib/activities";
import { resetAll, setState, useApp } from "@/lib/store";
import type { CoachTone, MascotState, MemoryCategory, ThemePref } from "@/lib/types";
import { Dropdown } from "@/components/ui/Dropdown";
import { VoicePicker } from "@/components/settings/VoicePicker";

const STATES: { s: MascotState; label: string }[] = [
  { s: "idle", label: "Спокоен" },
  { s: "listening", label: "Слуша" },
  { s: "processing", label: "Мисли" },
  { s: "speaking", label: "Говори" },
  { s: "success", label: "Празнува" },
  { s: "concern", label: "Внимава" },
  { s: "error", label: "Опа" },
  { s: "sleeping", label: "Почива" },
];

export default function Profile() {
  const { profile, memories, settings } = useApp();
  const router = useRouter();
  const [filter, setFilter] = useState<MemoryCategory | "all">("all");
  const [draft, setDraft] = useState("");
  const [preview, setPreview] = useState<MascotState>("idle");
  const [confirmReset, setConfirmReset] = useState(false);
  const { user } = useAuth();
  if (!profile) return null;

  const shown = memories.filter((m) => filter === "all" || m.category === filter).sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  return (
    <div className="mx-auto max-w-[900px]">
      <p className="eyebrow">Ти</p>
      <h1 className="display mt-3 text-[44px] leading-none sm:text-[58px]">{profile.name}</h1>
      <p className="mt-3 text-[16px] text-ink-2">Всичко, което Биби знае, и как се държи. Пази се в профила ти.</p>

      {/* Memories */}
      <section className="mt-12">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="display text-[30px] leading-none">Спомени</h2>
          <div className="rail -mx-1 flex gap-1 overflow-x-auto px-1">
            {(["all", ...Object.keys(MEMORY_CATEGORIES)] as (MemoryCategory | "all")[]).map((c) => (
              <button key={c} onClick={() => setFilter(c)} aria-pressed={filter === c} className={`relative h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium capitalize ${filter === c ? "text-paper" : "text-ink-2 hover:text-ink"}`}>
                {filter === c && <motion.span layoutId="mem-filter" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 500, damping: 34 }} />}
                <span className="relative">{c === "all" ? "Всички" : MEMORY_CATEGORIES[c].label}</span>
              </button>
            ))}
          </div>
        </div>
        <form
          className="mt-5 flex items-center gap-2 rounded-full bg-ink/[0.04] p-1.5 pl-5 ring-1 ring-inset ring-line"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim()) return;
            addMemory(draft.trim(), filter === "all" ? "preference" : filter, "you");
            setDraft("");
          }}
        >
          <label htmlFor="new-mem" className="sr-only">
            Научи Биби на нещо
          </label>
          <input id="new-mem" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Научи Биби на нещо…" className="h-11 min-w-0 flex-1 bg-transparent text-[15px] placeholder:text-ink-4 focus:outline-none" />
          <Button variant="ink" size="sm" type="submit" icon={<Plus className="size-4" />} disabled={!draft.trim()}>
            Добави
          </Button>
        </form>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <AnimatePresence mode="popLayout">
            {shown.map((m) => (
              <MemoryCard key={m.id} memory={m} />
            ))}
          </AnimatePresence>
        </div>
        {!shown.length && <p className="mt-6 text-[15px] text-ink-3">Още няма нищо тук.</p>}
      </section>

      {/* How long things take */}
      <section className="mt-16">
        <h2 className="display text-[30px] leading-none">Колко време ти отнемат нещата</h2>
        <p className="mt-2 text-[14px] text-ink-3">Биби ги обновява, докато се учи от рутините ти. Можеш да ги промениш по всяко време.</p>
        <ul className="mt-4 divide-y divide-line">
          {profile.activities.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 py-3">
              <span className="flex items-center gap-3">
                <span className="h-7 w-1.5 rounded-full" style={{ background: KIND[a.kind].color }} />
                <span className="text-[16px] font-medium">{a.label}</span>
              </span>
              <MinuteStepper label={a.label} value={a.minutes} onChange={(v) => setActivityEstimate(a.kind, v)} />
            </li>
          ))}
        </ul>
      </section>

      {/* Look & feel */}
      <section className="mt-16">
        <h2 className="display text-[30px] leading-none">Визия</h2>
        <p className="mt-2 text-[14px] text-ink-3">Избери тема, а после как да изглежда Биби. Очаквай още теми.</p>
        <div className="mt-6">
          <ThemePicker />
        </div>
        <h3 className="mt-10 text-[16px] font-semibold">Визията на Биби</h3>
        <div className="mt-3">
          <MascotPicker />
        </div>
      </section>

      {/* Preferences */}
      <section className="mt-16">
        <h2 className="display text-[30px] leading-none">Гласът на Биби</h2>
        <p className="mt-2 text-[14px] text-ink-3">Избери с какъв глас да ти говори Биби. Натисни ▶, за да чуеш всеки глас.</p>
        <div className="mt-5">
          <VoicePicker />
        </div>
      </section>

      <section className="mt-16">
        <h2 className="display text-[30px] leading-none">Настройки</h2>
        <div className="mt-4 divide-y divide-line">
          <Row title="Режим" detail="Светлият е по подразбиране. Всяка тема има и тъмна версия.">
            <div className="flex rounded-full bg-ink/[0.05] p-1">
              {([
                ["light", Sun],
                ["dark", Moon],
              ] as [ThemePref, typeof Sun][]).map(([t, Icon]) => (
                <button key={t} aria-label={t === "light" ? "Светла тема" : "Тъмна тема"} aria-pressed={(settings.theme === "dark" ? "dark" : "light") === t} onClick={() => setState({ settings: { ...settings, theme: t } })} className={`relative flex size-10 items-center justify-center rounded-full ${(settings.theme === "dark" ? "dark" : "light") === t ? "text-paper" : "text-ink-2"}`}>
                  {(settings.theme === "dark" ? "dark" : "light") === t && <motion.span layoutId="theme-pill" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 500, damping: 34 }} />}
                  <Icon className="relative size-4" />
                </button>
              ))}
            </div>
          </Row>
          <Row title="Биби говори на глас" detail="Гласови отговори и насоки по време на рутината.">
            <Toggle checked={settings.voiceReplies && profile.voiceEnabled} onChange={(v) => { setState({ settings: { ...settings, voiceReplies: v } }); updateProfile({ voiceEnabled: v }); }} label="Гласови отговори" />
          </Row>
          <Row title="Стил на насърчаване">
            <Dropdown<CoachTone>
              label="Стил на насърчаване"
              hideLabel
              align="end"
              value={profile.coachTone}
              onChange={(v) => updateProfile({ coachTone: v })}
              options={[
                { value: "gentle", label: "Нежен" },
                { value: "direct", label: "Директен" },
                { value: "cheerful", label: "Мажоретка" },
              ]}
            />
          </Row>
          <Row title="Резервно време" detail="Остава свободно, преди да излезеш.">
            <MinuteStepper label="Резервно време" value={profile.bufferMinutes} onChange={(v) => updateProfile({ bufferMinutes: v })} min={0} max={45} step={5} />
          </Row>
        </div>
      </section>

      {/* Meet Pip */}
      <section className="mt-16">
        <h2 className="display text-[30px] leading-none">Запознай се с Биби</h2>
        <p className="mt-2 text-[14px] text-ink-3">Всички настроения на Биби. Натисни някое, за да го видиш.</p>
        <div className="mt-6 grid items-center gap-8 xl:grid-cols-[220px_1fr]">
          <div className="flex justify-center">
            <BeeMascot state={preview} size={200} />
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2">
            {STATES.map(({ s, label }) => (
              <button key={s} onClick={() => setPreview(s)} aria-pressed={preview === s} className={`flex flex-col items-center gap-1 rounded-[22px] py-3 transition ${preview === s ? "bg-paper shadow-2 ring-2 ring-honey dark:bg-paper-3" : "hover:bg-ink/[0.04]"}`}>
                <BeeMascot state={s} size={56} />
                <span className="text-[12px] font-medium text-ink-2">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Account */}
      <section className="mt-16">
        <h2 className="display text-[30px] leading-none">Профил</h2>
        <div className="mt-4 divide-y divide-line">
          <Row title={user?.name ?? profile.name} detail={user?.email ?? "Офлайн: не си влязла"}>
            <div className="flex gap-2">
              {user?.role === "admin" && (
                <Link href="/admin" className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold ring-1 ring-inset ring-line-strong hover:bg-ink/[0.04]">
                  <Shield className="size-4" /> Админ
                </Link>
              )}
              <Button
                variant="outline"
                size="sm"
                icon={<LogOut className="size-4" />}
                onClick={async () => {
                  await logout();
                  router.replace("/login");
                }}
              >
                Изход
              </Button>
            </div>
          </Row>
        </div>
      </section>

      <section className="mt-16">
        <h2 className="display text-[30px] leading-none">Твоите сигнали за грешки</h2>
        <div className="mt-2">
          <MyBugReports />
        </div>
      </section>

      <section className="mt-16 border-t border-line pt-8">
        <Button variant="outline" onClick={() => setConfirmReset(true)}>
          Започни отначало
        </Button>
        <ConfirmDialog
          open={confirmReset}
          title="Да започнем отначало?"
          body="Това изтрива профила, рутините, историята и спомените от акаунта ти. Биби ще забрави всичко."
          confirmLabel="Изтрий всичко"
          cancelLabel="Запази данните ми"
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => {
            resetAll();
            router.replace("/onboarding");
          }}
        />
      </section>
    </div>
  );
}

function Row({ title, detail, children }: { title: string; detail?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 py-4">
      <span>
        <span className="block text-[16px] font-medium">{title}</span>
        {detail && <span className="block text-[13px] text-ink-3">{detail}</span>}
      </span>
      {children}
    </div>
  );
}
