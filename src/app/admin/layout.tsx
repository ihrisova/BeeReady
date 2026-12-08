"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Activity, ArrowLeft, Bug, LayoutGrid, LogOut, Sparkles, Users } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import { logout, useAuth } from "@/lib/auth";
import { AdminReadyContext } from "@/components/admin/ui";
import { tr } from "@/lib/i18n";

const NAV = () => ([
  { href: "/admin", label: tr("Преглед", "Overview"), icon: LayoutGrid, exact: true },
  { href: "/admin/users", label: tr("Потребители", "Users"), icon: Users },
  { href: "/admin/bugs", label: tr("Сигнали", "Bug reports"), icon: Bug },
  { href: "/admin/activity", label: tr("Активност", "Usage"), icon: Activity },
  { href: "/admin/ai", label: tr("AI и глас", "AI & voice"), icon: Sparkles },
] as const);

/** Admin console shell. Only admins see the content; the API enforces it too. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { status, user } = useAuth();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (status === "anon") router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [status, router, path]);

  const isAdmin = status === "authed" && user?.role === "admin";

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1500px] flex-col lg:flex-row">
      <aside className="flex shrink-0 flex-col gap-4 px-5 pt-5 lg:sticky lg:top-0 lg:h-dvh lg:w-[240px] lg:px-6 lg:py-8">
        <div className="flex items-center justify-between lg:block">
          <Link href="/admin" className="flex items-center gap-2">
            <Wordmark size="sm" />
            <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-paper">{tr("Админ", "Admin")}</span>
          </Link>
          <Link href="/today" className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 lg:mt-6">
            <ArrowLeft className="size-4" /> {tr("Към приложението", "Back to the app")}
          </Link>
        </div>
        {isAdmin && (
          <nav aria-label={tr("Админ навигация", "Admin navigation")} className="rail -mx-5 flex gap-1 overflow-x-auto px-5 lg:mx-0 lg:mt-4 lg:flex-col lg:px-0">
            {NAV().map((n) => {
              const active = "exact" in n ? path === n.href : path.startsWith(n.href);
              const Icon = n.icon;
              return (
                <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className="relative flex h-10 shrink-0 items-center gap-2.5 rounded-full px-4 text-[14px]">
                  {active && <motion.span layoutId="admin-active" className="absolute inset-0 rounded-full border border-ink bg-honey" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                  <Icon className="relative size-4" />
                  <span className={`relative ${active ? "font-semibold text-on-honey" : "text-ink-2"}`}>{n.label}</span>
                </Link>
              );
            })}
          </nav>
        )}
        {isAdmin && (
          <div className="mt-auto hidden items-center gap-3 lg:flex">
            <span className="hex flex size-10 items-center justify-center bg-honey-soft text-[14px] font-bold">{user.name.slice(0, 1).toUpperCase()}</span>
            <div className="min-w-0 flex-1 text-[13px] leading-tight">
              <p className="truncate font-semibold">{user.name}</p>
              <p className="truncate text-ink-3">{user.email}</p>
            </div>
            <button
              aria-label={tr("Изход", "Sign out")}
              title={tr("Изход", "Sign out")}
              onClick={async () => {
                await logout();
                router.replace("/login");
              }}
              className="flex size-9 items-center justify-center rounded-full text-ink-3 hover:bg-ink/[0.05] hover:text-ink"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        )}
      </aside>
      <main className="min-w-0 flex-1 px-5 pb-16 pt-6 lg:px-10 lg:pt-10">
        {status === "loading" ? (
          <p className="text-ink-3">{tr("Зареждане…", "Loading…")}</p>
        ) : status === "offline" ? (
          <p className="text-ink-2">{tr("Сървърът на BeeReady не е достъпен. Стартирай бекенда (виж server/README.md) и презареди.", "The BeeReady server isn't reachable. Start the backend (see server/README.md) and reload.")}</p>
        ) : !isAdmin ? (
          status === "authed" && (
            <div className="flex flex-col items-center py-20 text-center">
              <BeeMascot state="concern" size={120} />
              <h1 className="display mt-4 text-[32px]">{tr("Само за админи", "Admins only")}</h1>
              <p className="mt-2 text-ink-2">{tr("Този акаунт няма достъп до админ конзолата.", "This account doesn't have access to the admin console.")}</p>
              <Link href="/today" className="btn-honey mt-6 inline-flex h-11 items-center rounded-full px-5 font-semibold">
                {tr("Обратно към BeeReady", "Back to BeeReady")}
              </Link>
            </div>
          )
        ) : null}
        {/* Always rendered so Next can validate the segment; data waits for AdminReadyContext. */}
        <div hidden={!isAdmin}>
          <AdminReadyContext.Provider value={isAdmin}>{children}</AdminReadyContext.Provider>
        </div>
      </main>
    </div>
  );
}
