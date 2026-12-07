"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { ago, withQuery, Card, ErrorNote, PageHeader, Pager, Pill, Select, SEVERITY_TONE, STATUS_LABEL, STATUS_TONE, useAdminData, type AdminBug, type Paged } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { api } from "@/lib/api";

type StatusFilter = "" | AdminBug["status"];
type SeverityFilter = "" | AdminBug["severity"];

export default function BugsPage() {
  const [status, setStatus] = useState<StatusFilter>("open");
  const [severity, setSeverity] = useState<SeverityFilter>("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const { data, error, reload } = useAdminData<Paged<AdminBug>>(withQuery("/admin/bugs", { status, severity, page, pageSize: 20 }));

  return (
    <div>
      <PageHeader title="Bug reports" subtitle="Triage what people tell us. Notes are shown to the reporter." />
      <div className="mb-4 flex flex-wrap gap-3">
        <Select<StatusFilter>
          label="Status"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={[["", "All"], ["open", "Open"], ["in_progress", "In progress"], ["resolved", "Resolved"], ["wont_fix", "Won't fix"]]}
        />
        <Select<SeverityFilter>
          label="Severity"
          value={severity}
          onChange={(v) => {
            setSeverity(v);
            setPage(1);
          }}
          options={[["", "Any"], ["high", "Blocking"], ["medium", "Annoying"], ["low", "Small"]]}
        />
      </div>
      {error && <ErrorNote message={error} onRetry={reload} />}
      <div className="space-y-2">
        {data?.items.map((b) => (
          <BugRow key={b.id} bug={b} open={openId === b.id} onToggle={() => setOpenId(openId === b.id ? null : b.id)} onChanged={reload} />
        ))}
        {data?.items.length === 0 && (
          <Card>
            <p className="py-6 text-center text-ink-3">No reports here. Nice.</p>
          </Card>
        )}
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}
    </div>
  );
}

function BugRow({ bug, open, onToggle, onChanged }: { bug: AdminBug; open: boolean; onToggle: () => void; onChanged: () => void }) {
  const [note, setNote] = useState(bug.adminNote ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const save = async (body: { status?: AdminBug["status"]; adminNote?: string }) => {
    setBusy(true);
    setErr(null);
    try {
      await api(`/admin/bugs/${bug.id}`, { method: "PATCH", json: body });
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-0">
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-3 px-5 py-4 text-left">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{bug.title}</p>
            <Pill className={SEVERITY_TONE[bug.severity]}>{bug.severity === "high" ? "Blocking" : bug.severity === "medium" ? "Annoying" : "Small"}</Pill>
          </div>
          <p className="mt-0.5 text-[13px] text-ink-3">
            {bug.reporter ? bug.reporter.name : "Deleted user"} · {ago(bug.createdAt)}
            {bug.page ? ` · ${bug.page}` : ""}
          </p>
        </div>
        <Pill className={STATUS_TONE[bug.status]}>{STATUS_LABEL[bug.status]}</Pill>
        <ChevronDown className={`mt-0.5 size-4.5 shrink-0 text-ink-3 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="border-t border-line px-5 pb-5 pt-4">
          <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-ink">{bug.description}</p>
          <dl className="mt-4 grid gap-1 text-[12.5px] text-ink-3 sm:grid-cols-2">
            <div>
              <dt className="inline font-semibold">Reporter: </dt>
              <dd className="inline">
                {bug.reporter ? (
                  <Link href={`/admin/users?open=${bug.reporter.id}`} className="underline">
                    {bug.reporter.email}
                  </Link>
                ) : (
                  "deleted"
                )}
              </dd>
            </div>
            <div className="truncate" title={bug.userAgent ?? ""}>
              <dt className="inline font-semibold">Browser: </dt>
              <dd className="inline">{bug.userAgent ?? "unknown"}</dd>
            </div>
          </dl>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-ink-3">Set status:</span>
            {(Object.keys(STATUS_LABEL) as AdminBug["status"][]).map((s) => (
              <button
                key={s}
                disabled={busy || bug.status === s}
                onClick={() => save({ status: s })}
                className={`h-8 rounded-full border px-3 text-[13px] font-semibold transition disabled:cursor-default ${bug.status === s ? "border-ink bg-honey text-on-honey" : "border-line-strong bg-card text-ink-2 hover:bg-paper-2"}`}
              >
                {STATUS_LABEL[s]}
              </button>
            ))}
          </div>
          <label htmlFor={`note-${bug.id}`} className="mt-4 block text-[13px] font-semibold">
            Note to the reporter
          </label>
          <textarea
            id={`note-${bug.id}`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="e.g. Thanks! Fixed in the next update."
            className="mt-1.5 w-full rounded-2xl border border-line-strong bg-card px-3.5 py-2.5 text-[14px] focus:border-ink focus:outline-none focus:ring-4 focus:ring-honey-soft"
          />
          {err && <ErrorNote message={err} />}
          <div className="mt-3 flex justify-between gap-2">
            <Button size="sm" variant="ghost" className="text-clay-ink" onClick={() => setConfirm(true)} disabled={busy}>
              Delete
            </Button>
            <Button size="sm" variant="honey" disabled={busy || note === (bug.adminNote ?? "")} onClick={() => save({ adminNote: note })}>
              Save note
            </Button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        title="Delete this report?"
        body="It disappears for the reporter too. This can't be undone."
        confirmLabel="Delete report"
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setConfirm(false);
          await api(`/admin/bugs/${bug.id}`, { method: "DELETE" }).catch(() => {});
          onChanged();
        }}
      />
    </Card>
  );
}
