"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Bug, CalendarDays, History, House, Shield, Sparkles, UserRound } from "lucide-react";
import { useBugReport } from "@/components/feedback/BugReport";
import { useAuth } from "@/lib/auth";
import { Wordmark } from "@/components/brand/Wordmark";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import { usePip } from "@/components/assistant/PipProvider";
import { PipButton } from "@/components/assistant/VoiceControl";
import { useApp } from "@/lib/store";

const NAV = [
  { href: "/today", label: "Днес", icon: House },
  { href: "/calendar", label: "Календар", icon: CalendarDays },
  { href: "/history", label: "История", icon: History },
  { href: "/inspiration", label: "Идеи", icon: Sparkles },
  { href: "/profile", label: "Ти", icon: UserRound },
] as const;

/**
 * Mobile: a tab bar with five destinations. Pip floats just above it on the
 * right (Today has its own "Pip is here to help" bar, so the float hides there).
 */

const MOOD_BG: Record<string, string> = { idle: "е наоколо", listening: "слуша", processing: "мисли", speaking: "говори", success: "се радва", concern: "внимава", error: "се обърка", sleeping: "почива" };

export function FloatingDock() {
  const path = usePathname();
  const { openPanel, toggleListening } = usePip();
  const onToday = path.startsWith("/today");
  return (
    <nav aria-label="Основна навигация" className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(10px,env(safe-area-inset-bottom))] lg:hidden">
      {/* Fade content out behind the bar so nothing collides with it */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[120px] bg-linear-to-t from-paper from-50% to-transparent" />
      {!onToday && (
        <div className="absolute bottom-[calc(max(10px,env(safe-area-inset-bottom))+78px)] right-4">
          <span className="absolute inset-2 rounded-full bg-honey/30 blur-xl" aria-hidden />
          <PipButton
            size={64}
            label="Отвори Биби и започни да говориш"
            onTap={() => {
              openPanel();
              toggleListening();
            }}
          />
        </div>
      )}
      <div className="surface-2 relative flex w-full max-w-[460px] items-center justify-between rounded-[28px] px-1.5 py-1.5">
        {NAV.map((n) => (
          <DockItem key={n.href} {...n} active={path.startsWith(n.href)} />
        ))}
      </div>
    </nav>
  );
}

function DockItem({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof House; active: boolean }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className="relative flex h-[58px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[22px]">
      {active && <motion.span layoutId="dock-active" className="absolute inset-x-1 inset-y-0 rounded-[20px] bg-honey-soft" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
      <Icon className={`relative size-[21px] ${active ? "text-amber-ink" : "text-ink-3"}`} strokeWidth={active ? 2.3 : 1.8} />
      <span className={`relative truncate text-[11px] ${active ? "font-bold text-amber-ink" : "text-ink-3"}`}>{label}</span>
    </Link>
  );
}

/** Desktop: a quiet left column — wordmark, destinations and Pip's presence. */
export function SideNav() {
  const path = usePathname();
  const { profile, session } = useApp();
  const { mood, amplitude } = usePip();
  const { user } = useAuth();
  const { openReport } = useBugReport();
  return (
    <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col px-6 py-8 lg:flex">
      <Link href="/today" className="mb-12 block">
        <Wordmark />
      </Link>
      <nav aria-label="Основна навигация" className="flex flex-col gap-1">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = path.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} className="relative flex h-11 items-center gap-3 rounded-full px-4 text-[15px]">
              {active && <motion.span layoutId="side-active" className="absolute inset-0 rounded-full bg-honey-soft" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <Icon className={`relative size-[18px] ${active ? "text-amber-ink" : "text-ink-3"}`} strokeWidth={active ? 2.3 : 1.8} />
              <span className={`relative ${active ? "font-bold text-amber-ink" : "text-ink-2"}`}>{label}</span>
            </Link>
          );
        })}
      </nav>
      {session && !session.completedAt && (
        <Link href="/live" className="btn-honey mt-6 flex items-center gap-2 rounded-full px-4 py-2.5 text-[14px] font-semibold">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-(--btn-ink) opacity-40" />
            <span className="relative inline-flex size-2 rounded-full bg-(--btn-ink)" />
          </span>
          Обратно към рутината
        </Link>
      )}
      <div className="mt-auto mb-5 flex flex-col gap-1">
        {user?.role === "admin" && (
          <Link href="/admin" className="flex h-10 items-center gap-3 rounded-full px-4 text-[14px] text-ink-2 hover:bg-ink/[0.04] hover:text-ink">
            <Shield className="size-[17px]" /> Админ
          </Link>
        )}
        <button onClick={openReport} className="flex h-10 items-center gap-3 rounded-full px-4 text-left text-[14px] text-ink-2 hover:bg-ink/[0.04] hover:text-ink">
          <Bug className="size-[17px]" /> Съобщи за грешка
        </button>
      </div>
      <div className="flex items-center gap-3">
        <BeeMascot state={mood === "idle" ? "idle" : mood} size={44} amplitude={amplitude} />
        <div className="text-[13px] leading-tight">
          <p className="font-semibold">{profile?.name ?? "Ти"}</p>
          <p className="text-ink-3">Биби {MOOD_BG[mood] ?? "е наоколо"}</p>
        </div>
      </div>
    </aside>
  );
}
