"use client";

import { DayChart, type DayPoint } from "@/components/admin/Charts";
import { Card, ErrorNote, PageHeader, Stat, useAdminData } from "@/components/admin/ui";
import { tr } from "@/lib/i18n";
import { PrivacyNote } from "@/components/admin/PrivacyNote";

interface Stats {
  users: { total: number; admins: number; disabled: number; new7d: number; active7d: number; active24h: number };
  signupsByDay: DayPoint[];
  routinesByDay: DayPoint[];
  bugs: { open: number; inProgress: number; resolved: number; total: number };
  events: { routinesStarted7d: number; routinesFinished7d: number };
}

export default function AdminOverview() {
  const { data, error, reload } = useAdminData<Stats>("/admin/stats");

  if (error) return <ErrorNote message={error} onRetry={reload} />;
  if (!data) return <p className="text-ink-3">{tr("Зареждам статистиката…", "Loading stats…")}</p>;
  const { users, bugs, events } = data;
  const completion = events.routinesStarted7d ? Math.round((events.routinesFinished7d / events.routinesStarted7d) * 100) : null;

  return (
    <div>
      <PageHeader title={tr("Преглед", "Overview")} subtitle={tr("Как се справя BeeReady, накратко.", "How BeeReady is doing, at a glance.")} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={tr("Потребители", "Users")} value={users.total} sub={tr(`+${users.new7d} тази седмица`, `+${users.new7d} this week`)} />
        <Stat label={tr("Активни (7 дни)", "Active (7 days)")} value={users.active7d} sub={tr(`${users.active24h} през последните 24 ч`, `${users.active24h} in the last 24 h`)} />
        <Stat
          label={tr("Завършени рутини (7 дни)", "Routines finished (7 days)")}
          value={events.routinesFinished7d}
          sub={completion !== null ? tr(`${completion}% от ${events.routinesStarted7d} започнати`, `${completion}% of ${events.routinesStarted7d} started`) : tr("Още няма започнати", "None started yet")}
        />
        <Stat label={tr("Отворени сигнали", "Open bug reports")} value={bugs.open} sub={tr(`${bugs.inProgress} в работа · ${bugs.resolved} оправени`, `${bugs.inProgress} in progress · ${bugs.resolved} fixed`)} />
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-2">
        <Card>
          <h2 className="font-semibold">{tr("Нови регистрации на ден", "New sign-ups per day")}</h2>
          <p className="text-[13px] text-ink-3">{tr("Последните 30 дни (UTC)", "Last 30 days (UTC)")}</p>
          <div className="mt-3">
            <DayChart data={data.signupsByDay} kind="bar" unit={[tr("регистрация", "sign-up"), tr("регистрации", "sign-ups")]} label={tr("Нови регистрации на ден", "New sign-ups per day")} />
          </div>
        </Card>
        <Card>
          <h2 className="font-semibold">{tr("Завършени рутини на ден", "Routines finished per day")}</h2>
          <p className="text-[13px] text-ink-3">{tr("Анонимен брой, последните 30 дни", "Anonymous count, last 30 days")}</p>
          <div className="mt-3">
            <DayChart data={data.routinesByDay} kind="line" unit={[tr("рутина", "routine"), tr("рутини", "routines")]} label={tr("Завършени рутини на ден", "Routines finished per day")} />
          </div>
        </Card>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <h2 className="font-semibold">{tr("Акаунти", "Accounts")}</h2>
          <dl className="mt-4 grid grid-cols-2 gap-2 text-center text-[13px]">
            <div>
              <dt className="text-ink-3">{tr("Админи", "Admins")}</dt>
              <dd className="tabular text-[18px] font-semibold">{users.admins}</dd>
            </div>
            <div>
              <dt className="text-ink-3">{tr("Деактивирани", "Disabled")}</dt>
              <dd className="tabular text-[18px] font-semibold">{users.disabled}</dd>
            </div>
          </dl>
        </Card>
        <PrivacyNote />
      </div>
    </div>
  );
}
