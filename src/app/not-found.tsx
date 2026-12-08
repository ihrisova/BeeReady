import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus, House } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { BeeMascot } from "@/components/mascot/BeeMascot";

export const metadata: Metadata = {
  title: "Страницата не е намерена — BeeReady",
};

const action = "inline-flex h-14 items-center justify-center gap-2.5 rounded-full px-7 text-base";
const digit = "display text-[clamp(92px,26vw,208px)] leading-none";

/** 404 for unmatched URLs and notFound() calls. Pip sits in the cell where the zero would be. */
export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1180px] flex-col px-5 py-8 lg:px-10">
      <header>
        <Link href="/" aria-label="BeeReady начало" className="inline-block">
          <Wordmark />
        </Link>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center py-10 text-center">
        <p className="sr-only">Грешка 404</p>
        <div className="flex items-center justify-center gap-[clamp(4px,2vw,24px)]">
          <span aria-hidden className={digit}>
            4
          </span>
          <div className="relative aspect-[120/138] w-[clamp(112px,32vw,250px)] shrink-0">
            <svg aria-hidden viewBox="0 0 120 138" className="absolute inset-0 size-full">
              <path d="M60 4 L114 35 L114 103 L60 134 L6 103 L6 35 Z" fill="var(--honey-soft)" stroke="var(--line-strong)" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
            <div className="absolute inset-[8%] flex items-center justify-center">
              <BeeMascot state="concern" size={200} className="size-full" title="Биби търси липсващата страница" />
            </div>
          </div>
          <span aria-hidden className={digit}>
            4
          </span>
        </div>

        <h1 className="display mt-8 text-[34px] leading-[1.08] sm:text-[46px]">
          Тази страница <em>отлетя</em>
        </h1>
        <p className="mt-3 max-w-[26rem] text-[16px] text-ink-2">Биби потърси, но на този адрес няма нищо. Връзката може да е стара или да има грешка в нея.</p>

        <div className="mt-8 flex w-full max-w-[22rem] flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row">
          <Link href="/" className={`btn-honey font-semibold ${action}`}>
            <House aria-hidden className="size-4.5" />
            Към началото
          </Link>
          <Link href="/plan" className={`surface-1 font-medium text-ink transition-colors hover:bg-paper-2 ${action}`}>
            <CalendarPlus aria-hidden className="size-4.5" />
            Планирай рутина
          </Link>
        </div>
      </main>
    </div>
  );
}
