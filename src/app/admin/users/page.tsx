"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Search, X } from "lucide-react";
import { ago, withQuery, Card, ErrorNote, PageHeader, Pager, Pill, Select, SEVERITY_TONE, STATUS_LABEL, STATUS_TONE, useAdminData, type AdminBug, type AdminUser, type Paged } from "@/components/admin/ui";
import { Button, IconButton } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { locale, tr } from "@/lib/i18n";

type Sort = "createdAt" | "lastSeenAt" | "name";

export default function UsersPage() {
  return (
    <Suspense>
      <Users />
    </Suspense>
  );
}

function Users() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("createdAt");
  const [order, setOrder] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);
  const openId = params.get("open");

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, error, reload } = useAdminData<Paged<AdminUser>>(withQuery("/admin/users", { search: q, page, pageSize: 20, sort, order }));
  const setOpen = (id: string | null) => router.replace(id ? `${path}?open=${id}` : path, { scroll: false });

  return (
    <div>
      <PageHeader title={tr("Потребители", "Users")} subtitle={data ? `${data.total} ${data.total === 1 ? tr("човек", "person") : tr("души", "people")}` : undefined} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="flex h-11 min-w-[240px] flex-1 items-center gap-2 rounded-full border border-line-strong bg-card px-4 focus-within:ring-4 focus-within:ring-honey-soft sm:max-w-[360px]">
          <Search className="size-4 text-ink-3" />
          <span className="sr-only">{tr("Търси потребители", "Search users")}</span>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr("Търси по име или имейл", "Search by name or email")} className="min-w-0 flex-1 bg-transparent text-[15px] focus:outline-none" />
        </label>
        <Select<Sort> label={tr("Подреди", "Sort")} value={sort} onChange={setSort} options={[["createdAt", tr("Регистрация", "Signed up")], ["lastSeenAt", tr("Последно видян", "Last seen")], ["name", tr("Име", "Name")]]} />
        <Select<"desc" | "asc"> label={tr("Ред", "Order")} value={order} onChange={setOrder} options={sort === "name" ? [["asc", tr("А–Я", "A–Z")], ["desc", tr("Я–А", "Z–A")]] : [["desc", tr("Най-новите първо", "Newest first")], ["asc", tr("Най-старите първо", "Oldest first")]]} />
      </div>
      {error && <ErrorNote message={error} onRetry={reload} />}
      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[14px]">
            <thead className="border-b border-line bg-paper-2/60 text-[12px] uppercase tracking-wider text-ink-3">
              <tr>
                <th className="px-5 py-3 font-semibold">{tr("Човек", "Person")}</th>
                <th className="px-3 py-3 font-semibold">{tr("Роля", "Role")}</th>
                <th className="px-3 py-3 font-semibold">{tr("Регистрация", "Signed up")}</th>
                <th className="px-3 py-3 font-semibold">{tr("Последно видян", "Last seen")}</th>
                <th className="px-5 py-3 text-right font-semibold">{tr("Сигнали", "Bug reports")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data?.items.map((u) => (
                <tr key={u.id} onClick={() => setOpen(u.id)} className="cursor-pointer transition hover:bg-paper-2/60">
                  <td className="px-5 py-3">
                    <button className="flex items-center gap-3 text-left" onClick={() => setOpen(u.id)}>
                      <span className="hex flex size-9 shrink-0 items-center justify-center bg-honey-soft text-[13px] font-bold">{u.name.slice(0, 1).toUpperCase()}</span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{u.name}</span>
                        <span className="block truncate text-[13px] text-ink-3">{u.email}</span>
                      </span>
                    </button>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex gap-1.5">
                      {u.role === "admin" ? <Pill className="bg-ink text-paper">{tr("Админ", "Admin")}</Pill> : <Pill className="bg-ink/[0.06] text-ink-2">{tr("Потребител", "User")}</Pill>}
                      {u.disabled && <Pill className="bg-clay/25 text-clay-ink">{tr("Деактивиран", "Disabled")}</Pill>}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-ink-2">{ago(u.createdAt)}</td>
                  <td className="px-3 py-3 text-ink-2">{ago(u.lastSeenAt)}</td>
                  <td className="tabular px-5 py-3 text-right">{u.bugCount ?? 0}</td>
                </tr>
              ))}
              {data?.items.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-ink-3">
                    {tr(`Няма потребители за „${q}“.`, `No users match “${q}”.`)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}
      <AnimatePresence>{openId && <UserDrawer key={openId} id={openId} onClose={() => setOpen(null)} onChanged={reload} />}</AnimatePresence>
    </div>
  );
}

interface UserDetail {
  user: AdminUser;
  stateSummary: { hasState: boolean; updatedAt: string | null };
  bugs: AdminBug[];
}

function UserDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const reduce = useReducedMotion();
  const { user: me } = useAuth();
  const { data, error, reload } = useAdminData<UserDetail>(`/admin/users/${id}`);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isSelf = me?.id === id;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const patch = async (body: Partial<Pick<AdminUser, "role" | "disabled">>) => {
    setBusy(true);
    setActionError(null);
    try {
      await api(`/admin/users/${id}`, { method: "PATCH", json: body });
      await reload();
      onChanged();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : tr("Не успях да обновя", "Couldn't update"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api(`/admin/users/${id}`, { method: "DELETE" });
      onChanged();
      onClose();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : tr("Не успях да изтрия", "Couldn't delete"));
      setBusy(false);
    }
  };

  const u = data?.user;
  return (
    <>
      <motion.div className="fixed inset-0 z-40 bg-scrim/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-label={tr("Детайли за потребителя", "User details")}
        initial={reduce ? { opacity: 0 } : { x: "100%" }}
        animate={reduce ? { opacity: 1 } : { x: 0 }}
        exit={reduce ? { opacity: 0 } : { x: "100%" }}
        transition={{ type: "spring", stiffness: 320, damping: 36 }}
        className="surface-3 fixed inset-y-0 right-0 z-50 w-full max-w-[460px] overflow-y-auto rounded-l-[28px] p-6"
      >
        <IconButton label={tr("Затвори", "Close")} variant="ghost" className="absolute right-4 top-4 size-9" onClick={onClose}>
          <X className="size-4.5" />
        </IconButton>
        {error && <ErrorNote message={error} onRetry={reload} />}
        {!u ? (
          !error && <p className="text-ink-3">{tr("Зареждане…", "Loading…")}</p>
        ) : (
          <>
            <div className="flex items-center gap-3 pr-10">
              <span className="hex flex size-14 shrink-0 items-center justify-center bg-honey text-[20px] font-bold text-on-honey">{u.name.slice(0, 1).toUpperCase()}</span>
              <div className="min-w-0">
                <h2 className="display truncate text-[26px] leading-tight">{u.name}</h2>
                <p className="truncate text-[14px] text-ink-3">{u.email}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {u.role === "admin" ? <Pill className="bg-ink text-paper">{tr("Админ", "Admin")}</Pill> : <Pill className="bg-ink/[0.06] text-ink-2">{tr("Потребител", "User")}</Pill>}
              {u.disabled && <Pill className="bg-clay/25 text-clay-ink">{tr("Деактивиран", "Disabled")}</Pill>}
              {isSelf && <Pill className="bg-honey-soft text-amber-ink">{tr("Ти", "You")}</Pill>}
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-3 text-[13px]">
              {[
                [tr("Регистрация", "Signed up"), new Date(u.createdAt).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" })],
                [tr("Последно видян", "Last seen"), ago(u.lastSeenAt)],
                [tr("Синхронизиран", "Last synced"), data.stateSummary.updatedAt ? ago(data.stateSummary.updatedAt) : tr("Никога", "Never")],
                [tr("Сигнали", "Bug reports"), data.bugs.length],
              ].map(([k, v]) => (
                <div key={String(k)} className="rounded-2xl bg-paper-2/70 px-3 py-2.5">
                  <dt className="text-ink-3">{k}</dt>
                  <dd className="tabular mt-0.5 text-[15px] font-semibold">{v}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-5 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={busy || isSelf} onClick={() => patch({ role: u.role === "admin" ? "user" : "admin" })}>
                {u.role === "admin" ? tr("Махни админ правата", "Remove admin") : tr("Направи админ", "Make admin")}
              </Button>
              <Button size="sm" variant="outline" disabled={busy || isSelf} onClick={() => patch({ disabled: !u.disabled })}>
                {u.disabled ? tr("Активирай акаунта", "Enable account") : tr("Деактивирай акаунта", "Disable account")}
              </Button>
              <Button size="sm" variant="ghost" className="text-clay-ink" disabled={busy || isSelf} onClick={() => setConfirmDelete(true)}>
                {tr("Изтрий…", "Delete…")}
              </Button>
            </div>
            {isSelf && <p className="mt-2 text-[12.5px] text-ink-3">{tr("Не можеш да промениш собствената си роля или да изтриеш себе си.", "You can't change your own role or delete yourself.")}</p>}
            {actionError && (
              <div className="mt-3">
                <ErrorNote message={actionError} />
              </div>
            )}

            <p className="mt-6 rounded-2xl bg-sage/20 px-3 py-2.5 text-[13px] text-ink-2">
              {tr(
                "От уважение към поверителността тук не се показва какво прави човекът в приложението: планове, история, спомени и разговори остават лични.",
                "Out of respect for privacy, nothing about what this person does in the app is shown here: plans, history, memories and chats stay private.",
              )}
            </p>

            {data.bugs.length > 0 && (
              <>
                <h3 className="mt-7 font-semibold">{tr("Сигнали", "Bug reports")}</h3>
                <ul className="mt-2 space-y-2">
                  {data.bugs.map((b) => (
                    <li key={b.id} className="rounded-2xl border border-line px-3 py-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[14px] font-semibold">{b.title}</p>
                        <Pill className={STATUS_TONE[b.status]}>{STATUS_LABEL()[b.status]}</Pill>
                      </div>
                      <div className="mt-1 flex gap-2 text-[12.5px] text-ink-3">
                        <Pill className={SEVERITY_TONE[b.severity]}>{b.severity}</Pill>
                        {ago(b.createdAt)}
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </motion.aside>
      <ConfirmDialog
        open={confirmDelete}
        title={tr(`Да изтрия ли ${u?.name ?? "този потребител"}?`, `Delete ${u?.name ?? "this user"}?`)}
        body={tr("Това изтрива завинаги акаунта и запазените данни. Сигналите остават без име. Не може да се отмени.", "This permanently deletes the account and its saved data. Bug reports stay, without a name. This can't be undone.")}
        confirmLabel={tr("Изтрий акаунта", "Delete account")}
        cancelLabel={tr("Запази", "Keep")}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void remove();
        }}
      />
    </>
  );
}
