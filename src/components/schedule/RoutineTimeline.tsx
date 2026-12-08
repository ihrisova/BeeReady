import { KIND } from "@/lib/activities";
import { clockParts, fmtDuration, MIN } from "@/lib/time";
import type { ActivityTemplate } from "@/lib/types";
import { tr } from "@/lib/i18n";

/**
 * A vertical honey rail: each step's segment height is proportional to its
 * duration, with the clock time it starts on the left. Ends in "Leave".
 */
export function RoutineTimeline({
  activities,
  startAt,
  bufferMinutes,
  leaveAt,
  compact = false,
}: {
  activities: ActivityTemplate[];
  startAt: number;
  bufferMinutes: number;
  leaveAt: number;
  compact?: boolean;
}) {
  const unit = compact ? 1.6 : 2.4; // px per minute
  const rows: { a: ActivityTemplate; at: number }[] = [];
  let t = startAt;
  for (const a of activities) {
    rows.push({ a, at: t });
    t += a.minutes * MIN;
  }
  return (
    <ol className="relative">
      {rows.map(({ a, at }) => {
        const { time, period } = clockParts(at);
        return (
          <li key={a.id} className="grid grid-cols-[3.6rem_14px_1fr] items-stretch gap-x-3">
            <span className="tabular pt-[1px] text-right text-[13px] text-ink-3">
              {time}
              <span className="ml-0.5 text-[10px] uppercase">{period}</span>
            </span>
            <span className="relative flex justify-center">
              <span
                className="w-[6px] rounded-full"
                style={{ background: KIND[a.kind].color, minHeight: Math.max(compact ? 22 : 30, a.minutes * unit), boxShadow: "inset 0 1px 0 rgb(255 255 255 / .6)" }}
              />
            </span>
            <span className="flex items-baseline justify-between gap-3 pb-2">
              <span className="text-[15px] font-medium text-ink">{a.label}</span>
              <span className="tabular text-[13px] text-ink-3">{fmtDuration(a.minutes)}</span>
            </span>
          </li>
        );
      })}
      {bufferMinutes > 0 && (
        <li className="grid grid-cols-[3.6rem_14px_1fr] items-stretch gap-x-3">
          <span className="tabular text-right text-[13px] text-ink-4">{clockParts(t).time}</span>
          <span className="relative flex justify-center">
            <span className="w-[6px] rounded-full border border-dashed border-line-strong" style={{ minHeight: Math.max(18, bufferMinutes * unit) }} />
          </span>
          <span className="flex items-baseline justify-between gap-3 pb-2 text-[14px] text-ink-3">
            <span>{tr("Резервно време", "Buffer")}</span>
            <span className="tabular text-[13px]">{bufferMinutes} min</span>
          </span>
        </li>
      )}
      <li className="grid grid-cols-[3.6rem_14px_1fr] items-center gap-x-3">
        <span className="tabular text-right text-[13px] font-semibold text-ink">
          {clockParts(leaveAt).time}
          <span className="ml-0.5 text-[10px] uppercase">{clockParts(leaveAt).period}</span>
        </span>
        <span className="flex justify-center">
          <span className="size-3 rounded-full bg-ink ring-4 ring-honey/40" />
        </span>
        <span className="text-[15px] font-semibold">{tr("Излизане", "Leave")}</span>
      </li>
    </ol>
  );
}
