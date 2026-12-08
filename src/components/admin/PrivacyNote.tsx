"use client";

import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Card } from "@/components/admin/ui";
import { tr } from "@/lib/i18n";

/** What the admin console deliberately does not collect or show. */
export function PrivacyNote() {
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="size-4.5 text-sage-ink" /> {tr("Поверителност", "Privacy")}
        </h2>
        <Link href="/admin/activity" className="flex items-center gap-1 text-[13px] font-semibold text-amber-ink">
          {tr("Употреба", "Usage")} <ArrowRight className="size-3.5" />
        </Link>
      </div>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[14px] text-ink-2">
        <li>{tr("Броим само започнати и завършени рутини, без да знаем чии са.", "We only count routines started and finished, without knowing whose they are.")}</li>
        <li>{tr("Разговорите и снимките с Биби, влизанията и плановете не се записват.", "Chats and photos with Bibi, sign-ins and plans are not logged.")}</li>
        <li>{tr("Админите не виждат данните в приложението на хората (планове, история, спомени).", "Admins cannot see what is in people's app (plans, history, memories).")}</li>
        <li>{tr("Всеки може да спре и анонимния брой от „Ти“ → Настройки.", "Anyone can turn off even the anonymous counts in You → Settings.")}</li>
      </ul>
    </Card>
  );
}
