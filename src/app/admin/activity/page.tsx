"use client";

import Link from "next/link";
import { useState } from "react";
import { ago, withQuery, Card, ErrorNote, EVENT_LABEL, PageHeader, Select, useAdminData, type AdminEvent } from "@/components/admin/ui";

type TypeFilter = "" | keyof typeof EVENT_LABEL;

function metaLine(e: AdminEvent): string {
  const m = e.meta ?? {};
  if (e.type === "routine_started" || e.type === "routine_finished") return [m.occasion, m.steps ? `${m.steps} steps` : null].filter(Boolean).join(" · ");
  if (e.type === "pip_chat" && typeof m.messages === "number") return `${m.messages} messages`;
  return "";
}

export default function ActivityPage() {
  const [type, setType] = useState<TypeFilter>("");
  const [limit, setLimit] = useState(50);
  const { data, error, reload, loading } = useAdminData<AdminEvent[]>(withQuery("/admin/activity", { limit, type }));
  return (
    <div>
      <PageHeader
        title="Активност"
        subtitle="Всичко, което хората са направили, най-новото първо. Разговорите с Биби се записват без съдържание."
        actions={
          <Select<TypeFilter>
            label="Покажи"
            value={type}
            onChange={setType}
            options={[["", "Всичко"], ...(Object.entries(EVENT_LABEL) as [TypeFilter, string][])]}
          />
        }
      />
      {error && <ErrorNote message={error} onRetry={reload} />}
      <Card className="p-0">
        <ol className="divide-y divide-line">
          {data?.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-5 py-3 text-[14px]">
              <span className="size-2 shrink-0 rounded-full bg-honey" aria-hidden />
              <span className="min-w-0 flex-1">
                {e.user ? (
                  <Link href={`/admin/users?open=${e.user.id}`} className="font-semibold hover:underline">
                    {e.user.name}
                  </Link>
                ) : (
                  <span className="font-semibold text-ink-3">Изтрит потребител</span>
                )}{" "}
                <span className="text-ink-2">{(EVENT_LABEL[e.type] ?? e.type).toLowerCase()}</span>
                {metaLine(e) && <span className="text-[12.5px] text-ink-3"> · {metaLine(e)}</span>}
              </span>
              <time className="shrink-0 text-[12.5px] text-ink-3" dateTime={e.createdAt} title={new Date(e.createdAt).toLocaleString("bg-BG")}>
                {ago(e.createdAt)}
              </time>
            </li>
          ))}
          {data?.length === 0 && <li className="px-5 py-8 text-center text-ink-3">Още няма активност.</li>}
        </ol>
      </Card>
      {data && data.length >= limit && limit < 500 && (
        <div className="mt-4 flex justify-center">
          <button disabled={loading} onClick={() => setLimit((l) => l + 100)} className="h-10 rounded-full border border-line-strong bg-card px-5 text-[14px] font-semibold">
            Зареди още
          </button>
        </div>
      )}
    </div>
  );
}
