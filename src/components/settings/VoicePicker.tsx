"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Play, Square } from "lucide-react";
import { api } from "@/lib/api";
import { setState, useApp } from "@/lib/store";
import { previewVoice, stopSpeaking } from "@/lib/voice";
import { tr } from "@/lib/i18n";

interface Voice {
  voiceId: string;
  name: string;
  description: string | null;
  gender: string | null;
  accent: string | null;
  previewUrl: string | null;
}

interface VoicesResponse {
  configured: boolean;
  defaultVoiceId: string | null;
  items: Voice[];
}

const GENDER = (): Record<string, string> => ({ female: tr("женски", "female"), male: tr("мъжки", "male"), neutral: tr("неутрален", "neutral") });
const SAMPLE = () => (tr("Здравей! Аз съм Биби. Ще те държа спокойно в график, докато се приготвяш.", "Hi! I'm Bibi. I'll keep you calmly on schedule while you get ready."));

/** Pip's voice, for everyone (not only admins): the voices on the app's ElevenLabs account. */
export function VoicePicker() {
  const { settings } = useApp();
  const [data, setData] = useState<VoicesResponse | null>(null);
  const [error, setError] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "female" | "male">("all");

  useEffect(() => {
    let alive = true;
    api<VoicesResponse>("/voices")
      .then((r) => alive && setData(r))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
      stopSpeaking();
    };
  }, []);

  if (error) return <p className="text-[14px] text-ink-3">{tr("Не успях да заредя гласовете. Опитай пак по-късно.", "I couldn't load the voices. Try again later.")}</p>;
  if (!data)
    return (
      <p className="flex items-center gap-2 text-[14px] text-ink-3">
        <Loader2 className="size-4 animate-spin" /> {tr("Зареждам гласовете…", "Loading voices…")}
      </p>
    );
  if (!data.configured || !data.items.length)
    return <p className="text-[14px] text-ink-3">{tr("Гласовете на Биби още не са настроени на сървъра. Дотогава Биби говори с гласа на браузъра.", "Bibi's voices aren't set up on the server yet. Until then Bibi uses the browser's voice.")}</p>;

  const selected = settings.voiceId && data.items.some((v) => v.voiceId === settings.voiceId) ? settings.voiceId : data.defaultVoiceId;
  const shown = data.items.filter((v) => filter === "all" || v.gender === filter);

  const play = async (v: Voice) => {
    if (playing === v.voiceId) {
      stopSpeaking();
      setPlaying(null);
      return;
    }
    setPlaying(v.voiceId);
    await previewVoice(SAMPLE(), v.voiceId);
    setPlaying((p) => (p === v.voiceId ? null : p));
  };

  const choose = (v: Voice) => setState((s) => ({ settings: { ...s.settings, voiceId: v.voiceId, voiceName: v.name } }));

  return (
    <div>
      <div className="flex gap-1" role="group" aria-label={tr("Филтър по глас", "Filter by voice")}>
        {(
          [
            ["all", tr("Всички", "All")],
            ["female", tr("Женски", "Female")],
            ["male", tr("Мъжки", "Male")],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            onClick={() => setFilter(k)}
            aria-pressed={filter === k}
            className={`h-9 rounded-full px-3.5 text-[13px] font-medium transition ${filter === k ? "bg-ink text-paper" : "text-ink-2 hover:bg-ink/[0.05] hover:text-ink"}`}
          >
            {l}
          </button>
        ))}
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {shown.map((v) => {
          const isSel = v.voiceId === selected;
          const meta = [v.gender ? GENDER()[v.gender] ?? v.gender : null, v.description].filter(Boolean).join(" · ");
          return (
            <li key={v.voiceId} className={`flex items-center gap-2 rounded-[20px] p-2 pl-3 transition ${isSel ? "bg-honey-soft/60 ring-2 ring-honey" : "ring-1 ring-inset ring-line hover:bg-ink/[0.03]"}`}>
              <button onClick={() => choose(v)} aria-pressed={isSel} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                <span className={`flex size-6 shrink-0 items-center justify-center rounded-full ${isSel ? "bg-(--btn-bg) text-(--btn-ink)" : "ring-1 ring-inset ring-line-strong"}`}>
                  {isSel && <Check className="size-3.5" strokeWidth={3} />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold text-ink">{v.name}</span>
                  {meta && <span className="block truncate text-[12.5px] text-ink-3">{meta}</span>}
                </span>
              </button>
              <button
                onClick={() => void play(v)}
                aria-label={playing === v.voiceId ? tr(`Спри ${v.name}`, `Stop ${v.name}`) : tr(`Чуй ${v.name}`, `Play ${v.name}`)}
                className="flex size-9 shrink-0 items-center justify-center rounded-full text-ink-2 ring-1 ring-inset ring-line-strong transition hover:bg-card hover:text-ink"
              >
                {playing === v.voiceId ? <Square className="size-3.5 fill-current" /> : <Play className="ml-0.5 size-4 fill-current" />}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[12.5px] text-ink-3">{tr("Всички гласове говорят на български. Някои звучат по-естествено от други, затова ги чуй преди да избереш.", "Every voice can speak both languages. Some sound more natural than others, so have a listen before you choose.")}</p>
    </div>
  );
}
