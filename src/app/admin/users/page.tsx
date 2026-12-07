"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Search, X } from "lucide-react";
import { ago, withQuery, Card, ErrorNote, EVENT_LABEL, PageHeader, Pager, Pill, Select, SEVERITY_TONE, STATUS_LABEL, STATUS_TONE, useAdminData, type AdminBug, type AdminEvent, type AdminUser, type Paged } from "@/components/admin/ui";
import { Button, IconButton } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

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
      <PageHeader title="Users" subtitle={data ? `${data.total} ${data.total === 1 ? "person" : "people"}` : undefined} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="flex h-11 min-w-[240px] flex-1 items-center gap-2 rounded-full border border-line-strong bg-card px-4 focus-within:ring-4 focus-within:ring-honey-soft sm:max-w-[360px]">
          <Search className="size-4 text-ink-3" />
          <span className="sr-only">Search users</span>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" className="min-w-0 flex-1 bg-transparent text-[15px] focus:outline-none" />
        </label>
        <Select<Sort> label="Sort" value={sort} onChange={setSort} options={[["createdAt", "Joined"], ["lastSeenAt", "Last seen"], ["name", "Name"]]} />
        <Select<"desc" | "asc"> label="Order" value={order} onChange={setOrder} options={sort === "name" ? [["asc", "A–Z"], ["desc", "Z–A"]] : [["desc", "Newest first"], ["asc", "Oldest first"]]} />
      </div>
      {error && <ErrorNote message={error} onRetry={reload} />}
      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[14px]">
            <thead className="border-b border-line bg-paper-2/60 text-[12px] uppercase tracking-wider text-ink-3">
              <tr>
                <th className="px-5 py-3 font-semibold">Person</th>
                <th className="px-3 py-3 font-semibold">Role</th>
                <th className="px-3 py-3 font-semibold">Joined</th>
                <th className="px-3 py-3 font-semibold">Last seen</th>
                <th className="px-3 py-3 text-right font-semibold" title="Routines finished since accounts were added (tracked events)">Finished</th>
                <th className="px-5 py-3 text-right font-semibold">Bugs</th>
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
                      {u.role === "admin" ? <Pill className="bg-ink text-paper">Admin</Pill> : <Pill className="bg-ink/[0.06] text-ink-2">User</Pill>}
                      {u.disabled && <Pill className="bg-clay/25 text-clay-ink">Disabled</Pill>}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-ink-2">{ago(u.createdAt)}</td>
                  <td className="px-3 py-3 text-ink-2">{ago(u.lastSeenAt)}</td>
                  <td className="tabular px-3 py-3 text-right">{u.routinesFinished ?? 0}</td>
                  <td className="tabular px-5 py-3 text-right">{u.bugCount ?? 0}</td>
                </tr>
              ))}
              {data?.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-ink-3">
                    No users match “{q}”.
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
  stateSummary: { hasState: boolean; updatedAt: string | null; profileName: string | null; eventsCount: number; historyCount: number; memoriesCount: number };
  recentActivity: AdminEvent[];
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
      setActionError(e instanceof Error ? e.message : "Couldn't update");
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
      setActionError(e instanceof Error ? e.message : "Couldn't delete");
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
        aria-label="User details"
        initial={reduce ? { opacity: 0 } : { x: "100%" }}
        animate={reduce ? { opacity: 1 } : { x: 0 }}
        exit={reduce ? { opacity: 0 } : { x: "100%" }}
        transition={{ type: "spring", stiffness: 320, damping: 36 }}
        className="surface-3 fixed inset-y-0 right-0 z-50 w-full max-w-[460px] overflow-y-auto rounded-l-[28px] p-6"
      >
        <IconButton label="Close" variant="ghost" className="absolute right-4 top-4 size-9" onClick={onClose}>
          <X className="size-4.5" />
        </IconButton>
        {error && <ErrorNote message={error} onRetry={reload} />}
        {!u ? (
          !error && <p className="text-ink-3">Loading…</p>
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
              {u.role === "admin" ? <Pill className="bg-ink text-paper">Admin</Pill> : <Pill className="bg-ink/[0.06] text-ink-2">User</Pill>}
              {u.disabled && <Pill className="bg-clay/25 text-clay-ink">Disabled</Pill>}
              {isSelf && <Pill className="bg-honey-soft text-amber-ink">You</Pill>}
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-3 text-[13px]">
              {[
                ["Joined", new Date(u.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })],
                ["Last seen", ago(u.lastSeenAt)],
                ["Profile name", data.stateSummary.profileName ?? "Not onboarded"],
                ["State synced", data.stateSummary.updatedAt ? ago(data.stateSummary.updatedAt) : "Never"],
                ["Planned events", data.stateSummary.eventsCount],
                ["Routines in history (all time)", data.stateSummary.historyCount],
                ["Memories", data.stateSummary.memoriesCount],
                ["Bug reports", data.bugs.length],
              ].map(([k, v]) => (
                <div key={String(k)} className="rounded-2xl bg-paper-2/70 px-3 py-2.5">
                  <dt className="text-ink-3">{k}</dt>
                  <dd className="tabular mt-0.5 text-[15px] font-semibold">{v}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-5 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={busy || isSelf} onClick={() => patch({ role: u.role === "admin" ? "user" : "admin" })}>
                {u.role === "admin" ? "Remove admin" : "Make admin"}
              </Button>
              <Button size="sm" variant="outline" disabled={busy || isSelf} onClick={() => patch({ disabled: !u.disabled })}>
                {u.disabled ? "Enable account" : "Disable account"}
              </Button>
              <Button size="sm" variant="ghost" className="text-clay-ink" disabled={busy || isSelf} onClick={() => setConfirmDelete(true)}>
                Delete…
              </Button>
            </div>
            {isSelf && <p className="mt-2 text-[12.5px] text-ink-3">You can&apos;t change your own role or delete yourself.</p>}
            {actionError && (
              <div className="mt-3">
                <ErrorNote message={actionError} />
              </div>
            )}

            <h3 className="mt-7 font-semibold">Recent activity</h3>
            <ul className="mt-2 divide-y divide-line text-[14px]">
              {data.recentActivity.map((e) => (
                <li key={e.id} className="flex justify-between gap-3 py-2">
                  <span className="text-ink-2">{EVENT_LABEL[e.type] ?? e.type}</span>
                  <span className="shrink-0 text-[12.5px] text-ink-3">{ago(e.createdAt)}</span>
                </li>
              ))}
              {data.recentActivity.length === 0 && <li className="py-2 text-ink-3">Nothing yet.</li>}
            </ul>

            {data.bugs.length > 0 && (
              <>
                <h3 className="mt-7 font-semibold">Bug reports</h3>
                <ul className="mt-2 space-y-2">
                  {data.bugs.map((b) => (
                    <li key={b.id} className="rounded-2xl border border-line px-3 py-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[14px] font-semibold">{b.title}</p>
                        <Pill className={STATUS_TONE[b.status]}>{STATUS_LABEL[b.status]}</Pill>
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
        title={`Delete ${u?.name ?? "this user"}?`}
        body="This permanently removes the account, their saved routines and their activity. Their bug reports are kept without a name. This can't be undone."
        confirmLabel="Delete account"
        cancelLabel="Keep"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void remove();
        }}
      />
    </>
  );
}
