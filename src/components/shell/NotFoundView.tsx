"use client";

import Link from "next/link";
import { CalendarPlus, House } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import { tr } from "@/lib/i18n";

const action = "inline-flex h-14 items-center justify-center gap-2.5 rounded-full px-7 text-base";
const digit = "display text-[clamp(92px,26vw,208px)] leading-none";

/** 404 for unmatched URLs and notFound() calls. Pip sits in the cell where the zero would be. */
export function NotFoundView() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1180px] flex-col px-5 py-8 lg:px-10">
      <header>
        <Link href="/" aria-label={tr("BeeReady начало", "BeeReady home")} className="inline-block">
          <Wordmark />
        </Link>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center py-10 text-center">
        <p className="sr-only">{tr("Грешка 404", "Error 404")}</p>
        <div className="flex items-center justify-center gap-[clamp(4px,2vw,24px)]">
          <span aria-hidden className={digit}>
            4
          </span>
          <div className="relative aspect-[120/138] w-[clamp(112px,32vw,250px)] shrink-0">
            <svg aria-hidden viewBox="0 0 120 138" className="absolute inset-0 size-full">
              <path d="M60 4 L114 35 L114 103 L60 134 L6 103 L6 35 Z" fill="var(--honey-soft)" stroke="var(--line-strong)" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
            <div className="absolute inset-[8%] flex items-center justify-center">
              <BeeMascot state="concern" size={200} className="size-full" title={tr("Биби търси липсващата страница", "Bibi looking for the missing page")} />
            </div>
          </div>
          <span aria-hidden className={digit}>
            4
          </span>
        </div>

        <h1 className="display mt-8 text-[34px] leading-[1.08] sm:text-[46px]">
          {tr("Тази страница", "This page")} <em>{tr("отлетя", "flew off")}</em>
        </h1>
        <p className="mt-3 max-w-[26rem] text-[16px] text-ink-2">{tr("Биби потърси, но на този адрес няма нищо. Връзката може да е стара или да има грешка в нея.", "Bibi looked, but there's nothing at this address. The link may be old or have a typo.")}</p>

        <div className="mt-8 flex w-full max-w-[22rem] flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row">
          <Link href="/" className={`btn-honey font-semibold ${action}`}>
            <House aria-hidden className="size-4.5" />
            {tr("Към началото", "Go home")}
          </Link>
          <Link href="/plan" className={`surface-1 font-medium text-ink transition-colors hover:bg-paper-2 ${action}`}>
            <CalendarPlus aria-hidden className="size-4.5" />
            {tr("Планирай рутина", "Plan a routine")}
          </Link>
        </div>
      </main>
    </div>
  );
}
