"use client";

import { useState } from "react";
import { DayChart } from "@/components/admin/Charts";
import { Card, ErrorNote, PageHeader, Select, Stat, useAdminData } from "@/components/admin/ui";
import { tr } from "@/lib/i18n";
import { PrivacyNote } from "@/components/admin/PrivacyNote";

interface Usage {
  days: { date: string; started: number; finished: number }[];
  totals: { started: number; finished: number };
}

type Range = "7" | "30" | "90";

/**
 * Usage: anonymous daily totals only. There is deliberately no per-person feed:
 * the server stores events without the person and with no details.
 */
export default function UsagePage() {
  const [range, setRange] = useState<Range>("30");
  const { data, error, reload } = useAdminData<Usage>(`/admin/usage?days=${range}`);
  const rate = data?.totals.started ? Math.round((data.totals.finished / data.totals.started) * 100) : null;
  return (
    <div>
      <PageHeader
        title={tr("Употреба", "Usage")}
        subtitle={tr("Само анонимни общи бройки. Не следим кой какво прави.", "Anonymous totals only. We don't track who does what.")}
        actions={
          <Select<Range>
            label={tr("Период", "Period")}
            value={range}
            onChange={setRange}
            options={[
              ["7", tr("7 дни", "7 days")],
              ["30", tr("30 дни", "30 days")],
              ["90", tr("90 дни", "90 days")],
            ]}
          />
        }
      />
      {error && <ErrorNote message={error} onRetry={reload} />}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Stat label={tr("Започнати рутини", "Routines started")} value={data.totals.started} />
            <Stat label={tr("Завършени рутини", "Routines finished")} value={data.totals.finished} />
            <Stat label={tr("Довършени", "Completion")} value={rate !== null ? `${rate}%` : "—"} />
          </div>
          <div className="mt-3 grid gap-3 xl:grid-cols-2">
            <Card>
              <h2 className="font-semibold">{tr("Започнати на ден", "Started per day")}</h2>
              <div className="mt-3">
                <DayChart data={data.days.map((d) => ({ date: d.date, count: d.started }))} kind="bar" unit={[tr("рутина", "routine"), tr("рутини", "routines")]} label={tr("Започнати рутини на ден", "Routines started per day")} />
              </div>
            </Card>
            <Card>
              <h2 className="font-semibold">{tr("Завършени на ден", "Finished per day")}</h2>
              <div className="mt-3">
                <DayChart data={data.days.map((d) => ({ date: d.date, count: d.finished }))} kind="line" unit={[tr("рутина", "routine"), tr("рутини", "routines")]} label={tr("Завършени рутини на ден", "Routines finished per day")} />
              </div>
            </Card>
          </div>
        </>
      )}
      <div className="mt-3">
        <PrivacyNote />
      </div>
    </div>
  );
}
