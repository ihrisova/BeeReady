"use client";

import { CloudOff } from "lucide-react";
import { refreshAuth } from "@/lib/auth";

/** Shown when the backend can't be reached: the app keeps working from this device's copy. */
export function OfflineBanner() {
  return (
    <div role="status" className="mb-5 flex items-center gap-3 rounded-2xl border border-line-strong bg-paper-2 px-4 py-2.5 text-[14px] text-ink-2">
      <CloudOff className="size-4 shrink-0 text-amber-ink" />
      <span className="flex-1">Няма връзка със сървъра на BeeReady, затова промените се пазят само на това устройство.</span>
      <button onClick={() => void refreshAuth()} className="font-semibold text-ink underline decoration-honey decoration-2 underline-offset-4">
        Опитай пак
      </button>
    </div>
  );
}
