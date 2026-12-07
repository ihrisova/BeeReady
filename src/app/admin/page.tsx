"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { DayChart, RankBars, type DayPoint } from "@/components/admin/Charts";
import { ago, Card, ErrorNote, EVENT_LABEL, PageHeader, Stat, useAdminData, type AdminEvent } from "@/components/admin/ui";

interface Stats {
  users: { total: number; admins: number; disabled: number; new7d: number; active7d: number; active24h: number };
  signupsByDay: DayPoint[];
  activeByDay: DayPoint[];
  bugs: { open: number; inProgress: number; resolved: number; total: number };
  events: { routinesStarted7d: number; routinesFinished7d: number; pipChats7d: number };
  topEvents7d: { type: string; count: number }[];
}

export default function AdminOverview() {
  const { data, error, reload } = useAdminData<Stats>("/admin/stats");
  const activity = useAdminData<AdminEvent[]>("/admin/activity?limit=8");

  if (error) return <ErrorNote message={error} onRetry={reload} />;
  if (!data) return <p className="text-ink-3">Loading stats…</p>;
  const { users, bugs, events } = data;
  const completion = events.routinesStarted7d ? Math.round((events.routinesFinished7d / events.routinesStarted7d) * 100) : null;

  return (
    <div>
      <PageHeader title="Overview" subtitle="How BeeReady is doing, at a glance." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Users" value={users.total} sub={`+${users.new7d} this week`} />
        <Stat label="Active (7 days)" value={users.active7d} sub={`${users.active24h} in the last 24h`} />
        <Stat label="Routines finished (7d)" value={events.routinesFinished7d} sub={completion !== null ? `${completion}% of ${events.routinesStarted7d} started` : "None started yet"} />
        <Stat label="Open bugs" value={bugs.open} sub={`${bugs.inProgress} in progress · ${bugs.resolved} resolved`} />
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-2">
        <Card>
          <h2 className="font-semibold">New sign-ups per day</h2>
          <p className="text-[13px] text-ink-3">Last 30 days (UTC)</p>
          <div className="mt-3">
            <DayChart data={data.signupsByDay} kind="bar" unit="sign-up" label="New sign-ups per day" />
          </div>
        </Card>
        <Card>
          <h2 className="font-semibold">Active users per day</h2>
          <p className="text-[13px] text-ink-3">Distinct people who did anything, last 30 days</p>
          <div className="mt-3">
            <DayChart data={data.activeByDay} kind="line" unit="user" label="Active users per day" />
          </div>
        </Card>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <h2 className="font-semibold">Top actions this week</h2>
          <div className="mt-4">
            <RankBars items={data.topEvents7d.map((e) => ({ label: EVENT_LABEL[e.type] ?? e.type, value: e.count }))} />
          </div>
          <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4 text-center text-[13px]">
            <div>
              <dt className="text-ink-3">Admins</dt>
              <dd className="tabular text-[18px] font-semibold">{users.admins}</dd>
            </div>
            <div>
              <dt className="text-ink-3">Disabled</dt>
              <dd className="tabular text-[18px] font-semibold">{users.disabled}</dd>
            </div>
            <div>
              <dt className="text-ink-3">Pip chats (7d)</dt>
              <dd className="tabular text-[18px] font-semibold">{events.pipChats7d}</dd>
            </div>
          </dl>
        </Card>
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Latest activity</h2>
            <Link href="/admin/activity" className="flex items-center gap-1 text-[13px] font-semibold text-amber-ink">
              All activity <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-line">
            {(activity.data ?? []).map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                <span className="min-w-0 truncate">
                  {e.user ? (
                    <Link href={`/admin/users?open=${e.user.id}`} className="font-semibold hover:underline">
                      {e.user.name}
                    </Link>
                  ) : (
                    <span className="font-semibold text-ink-3">Deleted user</span>
                  )}{" "}
                  <span className="text-ink-2">{(EVENT_LABEL[e.type] ?? e.type).toLowerCase()}</span>
                </span>
                <span className="shrink-0 text-[12.5px] text-ink-3">{ago(e.createdAt)}</span>
              </li>
            ))}
            {activity.data?.length === 0 && <li className="py-3 text-[14px] text-ink-3">No activity yet.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
