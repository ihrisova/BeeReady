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
import { MemoryCard, memoryCategories } from "@/components/memory/MemoryCard";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { MinuteStepper, Toggle } from "@/components/ui/Controls";
import { addMemory, setActivityEstimate, setLanguage, updateProfile } from "@/lib/actions";
import { KIND } from "@/lib/activities";
import { resetAll, setState, useApp } from "@/lib/store";
import type { CoachTone, Language, MascotState, MemoryCategory, ThemePref } from "@/lib/types";
import { Dropdown } from "@/components/ui/Dropdown";
import { VoicePicker } from "@/components/settings/VoicePicker";
import { tr } from "@/lib/i18n";

const STATES = (): { s: MascotState; label: string }[] => ([
  { s: "idle", label: tr("Спокоен", "Calm") },
  { s: "listening", label: tr("Слуша", "Listening") },
  { s: "processing", label: tr("Мисли", "Thinking") },
  { s: "speaking", label: tr("Говори", "Speaking") },
  { s: "success", label: tr("Празнува", "Celebrating") },
  { s: "concern", label: tr("Внимава", "Watchful") },
  { s: "error", label: tr("Опа", "Oops") },
  { s: "sleeping", label: tr("Почива", "Resting") },
]);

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
      <p className="eyebrow">{tr("Ти", "You")}</p>
      <h1 className="display mt-3 text-[44px] leading-none sm:text-[58px]">{profile.name}</h1>
      <p className="mt-3 text-[16px] text-ink-2">{tr("Всичко, което Биби знае, и как се държи. Пази се в профила ти.", "Everything Bibi knows, and how she behaves. Kept in your account.")}</p>

      {/* Memories */}
      <section className="mt-12">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="display text-[30px] leading-none">{tr("Спомени", "Memories")}</h2>
          <div className="rail -mx-1 flex gap-1 overflow-x-auto px-1">
            {(["all", ...Object.keys(memoryCategories())] as (MemoryCategory | "all")[]).map((c) => (
              <button key={c} onClick={() => setFilter(c)} aria-pressed={filter === c} className={`relative h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium capitalize ${filter === c ? "text-paper" : "text-ink-2 hover:text-ink"}`}>
                {filter === c && <motion.span layoutId="mem-filter" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 500, damping: 34 }} />}
                <span className="relative">{c === "all" ? tr("Всички", "All") : memoryCategories()[c].label}</span>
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
            {tr("Научи Биби на нещо", "Teach Bibi something")}
          </label>
          <input id="new-mem" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={tr("Научи Биби на нещо…", "Teach Bibi something…")} className="h-11 min-w-0 flex-1 bg-transparent text-[15px] placeholder:text-ink-4 focus:outline-none" />
          <Button variant="ink" size="sm" type="submit" icon={<Plus className="size-4" />} disabled={!draft.trim()}>
            {tr("Добави", "Add")}
          </Button>
        </form>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <AnimatePresence mode="popLayout">
            {shown.map((m) => (
              <MemoryCard key={m.id} memory={m} />
            ))}
          </AnimatePresence>
        </div>
        {!shown.length && <p className="mt-6 text-[15px] text-ink-3">{tr("Още няма нищо тук.", "Nothing here yet.")}</p>}
      </section>

      {/* How long things take */}
      <section className="mt-16">
        <h2 className="display text-[30px] leading-none">{tr("Колко време ти отнемат нещата", "How long things take you")}</h2>
        <p className="mt-2 text-[14px] text-ink-3">{tr("Биби ги обновява, докато се учи от рутините ти. Можеш да ги промениш по всяко време.", "Bibi updates these as she learns from your routines. You can change them any time.")}</p>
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
        <h2 className="display text-[30px] leading-none">{tr("Визия", "Look & feel")}</h2>
        <p className="mt-2 text-[14px] text-ink-3">{tr("Избери тема, а после как да изглежда Биби. Очаквай още теми.", "Pick a theme, then how Bibi looks. More themes are coming.")}</p>
        <div className="mt-6">
          <ThemePicker />
        </div>
        <h3 className="mt-10 text-[16px] font-semibold">{tr("Визията на Биби", "Bibi's look")}</h3>
        <div className="mt-3">
          <MascotPicker />
        </div>
      </section>

      {/* Preferences */}
      <section className="mt-16">
        <h2 className="display text-[30px] leading-none">{tr("Гласът на Биби", "Bibi's voice")}</h2>
        <p className="mt-2 text-[14px] text-ink-3">{tr("Избери с какъв глас да ти говори Биби. Натисни ▶, за да чуеш всеки глас.", "Choose the voice Bibi talks to you in. Press ▶ to hear each voice.")}</p>
        <div className="mt-5">
          <VoicePicker />
        </div>
      </section>

      <section className="mt-16">
        <h2 className="display text-[30px] leading-none">{tr("Настройки", "Settings")}</h2>
        <div className="mt-4 divide-y divide-line">
          <Row title={tr("Език", "Language")} detail={tr("Езикът на приложението и на Биби.", "The language of the app and of Bibi.")}>
            <div className="flex rounded-full bg-ink/[0.05] p-1" role="group" aria-label={tr("Език", "Language")}>
              {([
                ["bg", "Български"],
                ["en", "English"],
              ] as [Language, string][]).map(([l, name]) => {
                const on = (settings.language ?? "bg") === l;
                return (
                  <button key={l} lang={l} aria-pressed={on} onClick={() => setLanguage(l)} className={`relative h-10 rounded-full px-4 text-[14px] font-semibold ${on ? "text-paper" : "text-ink-2"}`}>
                    {on && <motion.span layoutId="lang-pill" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 500, damping: 34 }} />}
                    <span className="relative">{name}</span>
                  </button>
                );
              })}
            </div>
          </Row>
          <Row title={tr("Режим", "Mode")} detail={tr("Светлият е по подразбиране. Всяка тема има и тъмна версия.", "Light is the default. Every theme has a dark version too.")}>
            <div className="flex rounded-full bg-ink/[0.05] p-1">
              {([
                ["light", Sun],
                ["dark", Moon],
              ] as [ThemePref, typeof Sun][]).map(([t, Icon]) => (
                <button key={t} aria-label={t === "light" ? tr("Светла тема", "Light mode") : tr("Тъмна тема", "Dark mode")} aria-pressed={(settings.theme === "dark" ? "dark" : "light") === t} onClick={() => setState({ settings: { ...settings, theme: t } })} className={`relative flex size-10 items-center justify-center rounded-full ${(settings.theme === "dark" ? "dark" : "light") === t ? "text-paper" : "text-ink-2"}`}>
                  {(settings.theme === "dark" ? "dark" : "light") === t && <motion.span layoutId="theme-pill" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 500, damping: 34 }} />}
                  <Icon className="relative size-4" />
                </button>
              ))}
            </div>
          </Row>
          <Row title={tr("Биби говори на глас", "Bibi speaks out loud")} detail={tr("Гласови отговори и насоки по време на рутината.", "Spoken replies and guidance during a routine.")}>
            <Toggle checked={settings.voiceReplies && profile.voiceEnabled} onChange={(v) => { setState({ settings: { ...settings, voiceReplies: v } }); updateProfile({ voiceEnabled: v }); }} label={tr("Гласови отговори", "Spoken replies")} />
          </Row>
          <Row title={tr("Стил на насърчаване", "Coaching style")}>
            <Dropdown<CoachTone>
              label={tr("Стил на насърчаване", "Coaching style")}
              hideLabel
              align="end"
              value={profile.coachTone}
              onChange={(v) => updateProfile({ coachTone: v })}
              options={[
                { value: "gentle", label: tr("Нежен", "Gentle") },
                { value: "direct", label: tr("Директен", "Direct") },
                { value: "cheerful", label: tr("Мажоретка", "Cheerleader") },
              ]}
            />
          </Row>
          <Row title={tr("Резервно време", "Buffer")} detail={tr("Остава свободно, преди да излезеш.", "Kept free before you leave.")}>
            <MinuteStepper label={tr("Резервно време", "Buffer")} value={profile.bufferMinutes} onChange={(v) => updateProfile({ bufferMinutes: v })} min={0} max={45} step={5} />
          </Row>
          <Row
            title={tr("Анонимна статистика", "Anonymous usage stats")}
            detail={tr(
              "Брои само колко рутини са започнати и завършени, без да е ясно чии са. Разговорите, снимките и плановете ти никога не се записват.",
              "Only counts how many routines are started and finished, without knowing whose they are. Your chats, photos and plans are never logged.",
            )}
          >
            <Toggle checked={settings.shareUsage !== false} onChange={(v) => setState({ settings: { ...settings, shareUsage: v } })} label={tr("Анонимна статистика", "Anonymous usage stats")} />
          </Row>
        </div>
      </section>

      {/* Meet Pip */}
      <section className="mt-16">
        <h2 className="display text-[30px] leading-none">{tr("Запознай се с Биби", "Meet Bibi")}</h2>
        <p className="mt-2 text-[14px] text-ink-3">{tr("Всички настроения на Биби. Натисни някое, за да го видиш.", "All of Bibi's moods. Tap one to see it.")}</p>
        <div className="mt-6 grid items-center gap-8 xl:grid-cols-[220px_1fr]">
          <div className="flex justify-center">
            <BeeMascot state={preview} size={200} />
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2">
            {STATES().map(({ s, label }) => (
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
        <h2 className="display text-[30px] leading-none">{tr("Профил", "Account")}</h2>
        <div className="mt-4 divide-y divide-line">
          <Row title={user?.name ?? profile.name} detail={user?.email ?? tr("Офлайн: не си влязла", "Offline: not signed in")}>
            <div className="flex gap-2">
              {user?.role === "admin" && (
                <Link href="/admin" className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold ring-1 ring-inset ring-line-strong hover:bg-ink/[0.04]">
                  <Shield className="size-4" /> {tr("Админ", "Admin")}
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
                {tr("Изход", "Sign out")}
              </Button>
            </div>
          </Row>
        </div>
      </section>

      <section className="mt-16">
        <h2 className="display text-[30px] leading-none">{tr("Твоите сигнали за грешки", "Your bug reports")}</h2>
        <div className="mt-2">
          <MyBugReports />
        </div>
      </section>

      <section className="mt-16 border-t border-line pt-8">
        <Button variant="outline" onClick={() => setConfirmReset(true)}>
          {tr("Започни отначало", "Start over")}
        </Button>
        <ConfirmDialog
          open={confirmReset}
          title={tr("Да започнем отначало?", "Start over?")}
          body={tr("Това изтрива профила, рутините, историята и спомените от акаунта ти. Биби ще забрави всичко.", "This deletes the profile, routines, history and memories from your account. Bibi will forget everything.")}
          confirmLabel={tr("Изтрий всичко", "Delete everything")}
          cancelLabel={tr("Запази данните ми", "Keep my data")}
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
