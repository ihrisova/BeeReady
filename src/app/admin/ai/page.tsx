"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CircleAlert, CircleCheck, Pause, Play, Search, Volume2 } from "lucide-react";
import { Card, ErrorNote, PageHeader, Pill, useAdminData, withQuery } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/api";
import { Dropdown } from "@/components/ui/Dropdown";
import { tr } from "@/lib/i18n";

/* ---------------- Types (mirror server responses) ---------------- */

interface Voice {
  voiceId: string;
  name: string;
  previewUrl: string | null;
}
interface Tuning {
  stability: number;
  similarityBoost: number;
  style: number;
  speakerBoost: boolean;
}
interface Settings {
  openrouterModel: string;
  elevenlabs: { voice: Voice; modelId: string; tuning: Tuning };
  status: { openrouter: boolean; elevenlabs: boolean; pinterest: boolean };
}
interface Model {
  id: string;
  name: string;
  contextLength: number | null;
  promptPrice: number | null;
  completionPrice: number | null;
  description: string;
  free: boolean;
}
interface LibVoice {
  voiceId: string;
  name: string;
  source: "mine" | "library";
  category: string | null;
  description: string | null;
  labels: Record<string, string | undefined>;
  previewUrl: string | null;
  publicOwnerId: string | null;
  language: string | null;
}
interface TtsModel {
  modelId: string;
  name: string;
  description: string;
  languages: string[];
}

function useDebounced<T>(v: T, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
}

const fmtPrice = (n: number | null) => (n === null ? "—" : n === 0 ? tr("безплатно", "free") : `$${n < 1 ? n.toFixed(2) : n.toFixed(n < 10 ? 2 : 0)}`);

/* ---------------- Shared audio preview ---------------- */

let currentAudio: HTMLAudioElement | null = null;
function usePreview() {
  const [playing, setPlaying] = useState<string | null>(null);
  const play = (key: string, src: string) => {
    currentAudio?.pause();
    if (playing === key) {
      setPlaying(null);
      return;
    }
    const a = new Audio(src);
    currentAudio = a;
    setPlaying(key);
    a.onended = () => setPlaying((p) => (p === key ? null : p));
    a.onerror = () => setPlaying(null);
    void a.play().catch(() => setPlaying(null));
  };
  useEffect(() => () => currentAudio?.pause(), []);
  return { playing, play };
}

/* ---------------- Page ---------------- */

export default function AiSettingsPage() {
  const { data, error, reload, setData } = useAdminData<Settings>("/admin/settings");
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  if (!data) return <p className="text-ink-3">{tr("Зареждам настройките…", "Loading settings…")}</p>;

  const save = async (patch: Partial<{ openrouterModel: string; elevenlabs: Partial<Settings["elevenlabs"]> }>) => {
    const next = await api<Settings>("/admin/settings", { method: "PUT", json: patch });
    setData(next);
    return next;
  };

  return (
    <div>
      <PageHeader title={tr("AI и глас", "AI & voice")} subtitle={tr("Избери мозъка и гласа на Биби от каталозите на OpenRouter и ElevenLabs.", "Choose Bibi's brain and voice from the OpenRouter and ElevenLabs catalogues.")} />
      <div className="grid gap-3 sm:grid-cols-3">
        <KeyStatus ok={data.status.openrouter} label="OpenRouter" envVar="OPENROUTER_API_KEY" />
        <KeyStatus ok={data.status.elevenlabs} label="ElevenLabs" envVar="ELEVENLABS_API_KEY" />
        <KeyStatus ok={data.status.pinterest} label={tr("Търсене в Pinterest", "Pinterest search")} envVar="PINTEREST_ACCESS_TOKEN" />
      </div>
      <div className="mt-3 space-y-3">
        <ModelPicker settings={data} onSave={save} />
        <VoicePicker settings={data} onSave={save} onChanged={setData} />
      </div>
    </div>
  );
}

function KeyStatus({ ok, label, envVar }: { ok: boolean; label: string; envVar: string }) {
  return (
    <Card className="flex items-start gap-3">
      {ok ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-sage-ink" /> : <CircleAlert className="mt-0.5 size-5 shrink-0 text-amber-ink" />}
      <div className="min-w-0">
        <p className="font-semibold">{label}</p>
        <p className="text-[13px] text-ink-3">{ok ? tr("Ключът е настроен", "Key is set") : <>{tr("Добави", "Add")} <code className="rounded bg-paper-2 px-1 text-[12px]">{envVar}</code> {tr("в server/.env и рестартирай API-то", "to server/.env and restart the API")}</>}</p>
      </div>
    </Card>
  );
}

/* ---------------- OpenRouter model ---------------- */

function ModelPicker({ settings, onSave }: { settings: Settings; onSave: (p: { openrouterModel: string }) => Promise<Settings> }) {
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const models = useAdminData<{ items: Model[]; total: number }>(withQuery("/admin/ai/models", { search: q, limit: 40 }));
  const [freeOnly, setFreeOnly] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [test, setTest] = useState<{ text: string; ok: boolean } | null>(null);

  const use = async (id: string) => {
    setBusy(id);
    try {
      await onSave({ openrouterModel: id });
      setTest(null);
    } finally {
      setBusy(null);
    }
  };
  const runTest = async () => {
    setBusy("test");
    setTest(null);
    try {
      const r = await api<{ text: string; ms: number }>("/admin/ai/test", { method: "POST", json: { model: settings.openrouterModel } });
      setTest({ ok: true, text: `“${r.text}” · ${(r.ms / 1000).toFixed(1)}s` });
    } catch (e) {
      setTest({ ok: false, text: e instanceof ApiError && e.status === 503 ? tr("Добави OPENROUTER_API_KEY, за да тестваш.", "Add OPENROUTER_API_KEY to test.") : e instanceof Error ? e.message : tr("Тестът не успя", "The test failed") });
    } finally {
      setBusy(null);
    }
  };
  const items = (models.data?.items ?? []).filter((m) => !freeOnly || m.free);

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[22px] font-bold tracking-[-0.02em]">{tr("Мозъкът на Биби", "Bibi's brain")}</h2>
          <p className="text-[13.5px] text-ink-3">{tr("Използва се за свободен разговор и за предлагане на търсения в Pinterest.", "Used for open-ended chat and for suggesting Pinterest searches.")}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-paper-2 px-3 py-1.5 font-mono text-[12.5px]">{settings.openrouterModel}</span>
          <Button size="sm" variant="outline" onClick={runTest} disabled={busy !== null}>
            {busy === "test" ? tr("Тествам…", "Testing…") : tr("Тест", "Test")}
          </Button>
        </div>
      </div>
      {test && <p className={`mt-3 rounded-2xl px-3.5 py-2 text-[13.5px] ${test.ok ? "bg-sage/25 text-sage-ink" : "bg-clay/20 text-clay-ink"}`}>{test.text}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <SearchBox value={search} onChange={setSearch} placeholder={tr("Търси модели: claude, gpt, llama, gemini…", "Search models: claude, gpt, llama, gemini…")} label={tr("Търси модели в OpenRouter", "Search OpenRouter models")} />
        <label className="flex items-center gap-2 text-[13.5px] text-ink-2">
          <input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} className="size-4 accent-[var(--honey-deep)]" />
          {tr("Само безплатни", "Free only")}
        </label>
      </div>
      {models.error && <div className="mt-3"><ErrorNote message={models.error} onRetry={models.reload} /></div>}
      <ul className="mt-3 max-h-[380px] divide-y divide-line overflow-y-auto rounded-2xl border border-line">
        {models.loading && !models.data && <li className="px-4 py-6 text-center text-[14px] text-ink-3">{tr("Зареждам моделите…", "Loading models…")}</li>}
        {items.map((m) => {
          const current = m.id === settings.openrouterModel;
          return (
            <li key={m.id} className={`flex items-center gap-3 px-4 py-3 ${current ? "bg-honey-soft/40" : ""}`}>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-[14.5px] font-semibold">
                  {m.name}
                  {m.free && <Pill className="bg-sage/35 text-sage-ink">{tr("Безплатен", "Free")}</Pill>}
                </p>
                <p className="truncate font-mono text-[12px] text-ink-3">{m.id}</p>
                <p className="mt-0.5 text-[12.5px] text-ink-3">
                  {m.contextLength ? tr(`${Math.round(m.contextLength / 1000)}k контекст · `, `${Math.round(m.contextLength / 1000)}k context · `) : ""}
                  {fmtPrice(m.promptPrice)} in / {fmtPrice(m.completionPrice)} out per 1M tokens
                </p>
              </div>
              {current ? (
                <span className="flex items-center gap-1 text-[13px] font-semibold text-sage-ink">
                  <Check className="size-4" /> {tr("Използва се", "In use")}
                </span>
              ) : (
                <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => use(m.id)}>
                  {busy === m.id ? tr("Запазване…", "Saving…") : tr("Избери", "Choose")}
                </Button>
              )}
            </li>
          );
        })}
        {models.data && items.length === 0 && <li className="px-4 py-6 text-center text-[14px] text-ink-3">{tr("Няма съвпадащи модели.", "No matching models.")}</li>}
      </ul>
      {models.data && <p className="mt-2 text-[12.5px] text-ink-3">{models.data.total} models match on OpenRouter.</p>}
    </Card>
  );
}

/* ---------------- ElevenLabs voice ---------------- */

function VoicePicker({ settings, onSave, onChanged }: { settings: Settings; onSave: (p: { elevenlabs: Partial<Settings["elevenlabs"]> }) => Promise<Settings>; onChanged: (s: Settings) => void }) {
  const [source, setSource] = useState<"library" | "mine">(settings.status.elevenlabs ? "mine" : "library");
  const [search, setSearch] = useState("");
  const [gender, setGender] = useState("");
  const [page, setPage] = useState(0);
  const q = useDebounced(search);
  const voices = useAdminData<{ items: LibVoice[]; hasMore: boolean; limited?: boolean }>(withQuery("/admin/voices", { source, search: q, gender, page, pageSize: 24 }));
  const ttsModels = useAdminData<TtsModel[]>(settings.status.elevenlabs ? "/admin/voices/models" : null);
  const { playing, play } = usePreview();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [tuning, setTuning] = useState<Tuning>(settings.elevenlabs.tuning);
  const testUrl = useRef<string | null>(null);

  const use = async (v: LibVoice) => {
    setBusy(v.voiceId);
    setMsg(null);
    try {
      const s = await api<Settings>("/admin/voices/use", { method: "POST", json: { voiceId: v.voiceId, source: v.source, publicOwnerId: v.publicOwnerId, name: v.name, previewUrl: v.previewUrl } });
      onChanged(s);
      setMsg({ ok: true, text: tr(`Биби вече говори с гласа на ${v.name}.`, `Bibi now speaks with ${v.name}'s voice.`) });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError && e.status === 503 ? tr("Добави ELEVENLABS_API_KEY, за да ползваш гласове от библиотеката.", "Add ELEVENLABS_API_KEY to use library voices.") : e instanceof Error ? e.message : tr("Не успях да сменя гласа", "Couldn't change the voice") });
    } finally {
      setBusy(null);
    }
  };

  const testVoice = async () => {
    setBusy("test");
    setMsg(null);
    try {
      const res = await fetch("/api/admin/voices/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
      if (res.status === 503) throw new Error(tr("Добави ELEVENLABS_API_KEY, за да чуеш гласа.", "Add ELEVENLABS_API_KEY to hear the voice."));
      if (!res.ok) throw new Error(tr(`Прослушването не успя (${res.status})`, `Preview failed (${res.status})`));
      if (testUrl.current) URL.revokeObjectURL(testUrl.current);
      testUrl.current = URL.createObjectURL(await res.blob());
      play("__test", testUrl.current);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : tr("Прослушването не успя", "Preview failed") });
    } finally {
      setBusy(null);
    }
  };

  const saveTuning = async () => {
    setBusy("tuning");
    try {
      await onSave({ elevenlabs: { tuning } });
      setMsg({ ok: true, text: tr("Настройките на гласа са запазени.", "Voice settings saved.") });
    } finally {
      setBusy(null);
    }
  };
  const tuningDirty = JSON.stringify(tuning) !== JSON.stringify(settings.elevenlabs.tuning);
  const cur = settings.elevenlabs.voice;

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[22px] font-bold tracking-[-0.02em]">{tr("Гласът на Биби (по подразбиране)", "Bibi's voice (default)")}</h2>
          <p className="text-[13.5px] text-ink-3">{tr("Търси в своите гласове в ElevenLabs или в публичната библиотека. Потребителите могат да изберат свой глас от профила си.", "Search your ElevenLabs voices or the public library. Users can pick their own voice in their profile.")}</p>
        </div>
        <div className="flex items-center gap-2">
          {cur.previewUrl && (
            <button onClick={() => play(`cur-${cur.voiceId}`, cur.previewUrl!)} aria-label={tr(`Пусни пример на ${cur.name}`, `Play a sample of ${cur.name}`)} className="flex size-9 items-center justify-center rounded-full border border-line-strong bg-card hover:bg-paper-2">
              {playing === `cur-${cur.voiceId}` ? <Pause className="size-4" /> : <Play className="size-4" />}
            </button>
          )}
          <span className="rounded-full bg-paper-2 px-3 py-1.5 text-[13px] font-semibold">{cur.name}</span>
          <Button size="sm" variant="outline" icon={<Volume2 className="size-4" />} onClick={testVoice} disabled={busy !== null}>
            {busy === "test" ? tr("Генерирам…", "Generating…") : playing === "__test" ? tr("Пуска се", "Playing") : tr("Чуй Биби", "Hear Bibi")}
          </Button>
        </div>
      </div>
      {msg && <p className={`mt-3 rounded-2xl px-3.5 py-2 text-[13.5px] ${msg.ok ? "bg-sage/25 text-sage-ink" : "bg-clay/20 text-clay-ink"}`}>{msg.text}</p>}

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_260px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-full border border-line-strong bg-card p-1" role="tablist" aria-label={tr("Източник на гласове", "Voice source")}>
              {(["mine", "library"] as const).map((s) => (
                <button key={s} role="tab" aria-selected={source === s} onClick={() => {
                    setSource(s);
                    setPage(0);
                  }} className={`h-8 rounded-full px-3.5 text-[13px] font-semibold ${source === s ? "border border-ink bg-honey text-on-honey" : "text-ink-2"}`}>
                  {s === "mine" ? tr("Моите гласове", "My voices") : tr("Библиотека", "Library")}
                </button>
              ))}
            </div>
            <SearchBox value={search} onChange={(v) => {
              setSearch(v);
              setPage(0);
            }} placeholder={source === "library" ? "warm, calm, bulgarian, narrator…" : tr("Търси в моите гласове", "Search my voices")} label={tr("Търси гласове", "Search voices")} />
            <Dropdown
              label={tr("Пол", "Gender")}
              hideLabel
              size="sm"
              value={gender || "any"}
              onChange={(v) => {
                setGender(v === "any" ? "" : v);
                setPage(0);
              }}
              options={[
                { value: "any", label: tr("Всеки глас", "Any voice") },
                { value: "female", label: tr("Женски", "Female") },
                { value: "male", label: tr("Мъжки", "Male") },
                { value: "neutral", label: tr("Неутрален", "Neutral") },
              ]}
            />
          </div>
          {voices.error && (
            <div className="mt-3">
              <ErrorNote message={voices.error.includes("503") || voices.error.toLowerCase().includes("configured") ? tr("Добави ELEVENLABS_API_KEY, за да видиш своите гласове — библиотеката работи и без него.", "Add ELEVENLABS_API_KEY to see your voices — the library works without it.") : voices.error} onRetry={voices.reload} />
            </div>
          )}
          {voices.data?.limited && (
            <p className="mt-3 rounded-2xl bg-honey-soft/60 px-3.5 py-2 text-[13px] text-amber-ink">
              Without an ElevenLabs key, ElevenLabs only shares a 3-voice preview of its library. Add ELEVENLABS_API_KEY to search all voices.
            </p>
          )}
          <ul className="mt-3 grid max-h-[460px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {voices.loading && !voices.data && <li className="col-span-full py-6 text-center text-[14px] text-ink-3">{tr("Зареждам гласовете…", "Loading voices…")}</li>}
            {voices.data?.items.map((v) => {
              const current = v.voiceId === cur.voiceId;
              const tags = [v.labels.gender, v.labels.accent, v.labels.age, v.labels.use_case ?? v.labels.useCase, v.language].filter(Boolean).slice(0, 4);
              return (
                <li key={`${v.source}-${v.voiceId}`} className={`flex gap-3 rounded-2xl border p-3 ${current ? "border-ink bg-honey-soft/40" : "border-line-strong bg-card"}`}>
                  <button
                    onClick={() => v.previewUrl && play(v.voiceId, v.previewUrl)}
                    disabled={!v.previewUrl}
                    aria-label={tr(`Пусни пример на ${v.name}`, `Play a sample of ${v.name}`)}
                    className="flex size-10 shrink-0 items-center justify-center rounded-full bg-honey text-on-honey disabled:opacity-40"
                  >
                    {playing === v.voiceId ? <Pause className="size-4" /> : <Play className="size-4" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14.5px] font-semibold">{v.name}</p>
                    {v.description && <p className="line-clamp-2 text-[12.5px] text-ink-3">{v.description}</p>}
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {tags.map((t) => (
                        <Pill key={t} className="bg-ink/[0.06] text-[11px] text-ink-2">
                          {t}
                        </Pill>
                      ))}
                    </div>
                  </div>
                  <div className="shrink-0 self-center">
                    {current ? (
                      <span className="flex items-center gap-1 text-[12.5px] font-semibold text-sage-ink">
                        <Check className="size-4" /> {tr("Използва се", "In use")}
                      </span>
                    ) : (
                      <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => use(v)}>
                        {busy === v.voiceId ? "…" : tr("Избери", "Choose")}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
            {voices.data?.items.length === 0 && <li className="col-span-full py-6 text-center text-[14px] text-ink-3">{tr("Няма съвпадащи гласове.", "No matching voices.")}</li>}
          </ul>
          {voices.data && (page > 0 || voices.data.hasMore) && (
            <div className="mt-3 flex justify-end gap-2">
              <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                {tr("Предишни", "Previous")}
              </Button>
              <Button size="sm" variant="outline" disabled={!voices.data.hasMore} onClick={() => setPage((p) => p + 1)}>
                {tr("Още гласове", "More voices")}
              </Button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="tts-model" className="text-[13px] font-semibold">
              {tr("Модел за реч", "Speech model")}
            </label>
            {settings.status.elevenlabs ? (
              <Dropdown
                label={tr("Модел за реч", "Speech model")}
                hideLabel
                size="sm"
                className="mt-1 flex w-full [&>button]:w-full [&>button]:justify-between"
                value={settings.elevenlabs.modelId}
                onChange={(v) => void onSave({ elevenlabs: { modelId: v } })}
                options={[
                  ...(!ttsModels.data?.some((m) => m.modelId === settings.elevenlabs.modelId) ? [{ value: settings.elevenlabs.modelId, label: settings.elevenlabs.modelId }] : []),
                  ...(ttsModels.data ?? []).map((m) => ({ value: m.modelId, label: m.name })),
                ]}
              />
            ) : (
              <p className="mt-1 rounded-xl bg-paper-2 px-3 py-2 font-mono text-[12.5px]">{settings.elevenlabs.modelId}</p>
            )}
          </div>
          <Slider label={tr("Стабилност", "Stability")} hint={tr("По-ниско = по-изразително", "Lower = more expressive")} value={tuning.stability} onChange={(v) => setTuning((t) => ({ ...t, stability: v }))} />
          <Slider label={tr("Сходство", "Similarity")} hint={tr("Колко точно да следва гласа", "How closely to follow the voice")} value={tuning.similarityBoost} onChange={(v) => setTuning((t) => ({ ...t, similarityBoost: v }))} />
          <Slider label={tr("Стил", "Style")} hint={tr("Колко да се подчертава стилът на гласа", "How much to emphasise the voice's style")} value={tuning.style} onChange={(v) => setTuning((t) => ({ ...t, style: v }))} />
          <label className="flex items-center gap-2 text-[13.5px]">
            <input type="checkbox" checked={tuning.speakerBoost} onChange={(e) => setTuning((t) => ({ ...t, speakerBoost: e.target.checked }))} className="size-4 accent-[var(--honey-deep)]" />
            {tr("Усилване на говорителя", "Speaker boost")}
          </label>
          <Button size="sm" variant="honey" className="w-full" disabled={!tuningDirty || busy !== null} onClick={saveTuning}>
            {busy === "tuning" ? tr("Запазване…", "Saving…") : tr("Запази настройките на гласа", "Save voice settings")}
          </Button>
        </div>
      </div>
    </Card>
  );
}

function Slider({ label, hint, value, onChange }: { label: string; hint: string; value: number; onChange: (v: number) => void }) {
  const id = `s-${label}`;
  return (
    <div>
      <div className="flex justify-between text-[13px]">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <span className="tabular text-ink-3">{value.toFixed(2)}</span>
      </div>
      <input id={id} type="range" min={0} max={1} step={0.05} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-[var(--honey-deep)]" />
      <p className="text-[12px] text-ink-3">{hint}</p>
    </div>
  );
}

function SearchBox({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <label className="flex h-10 min-w-[220px] flex-1 items-center gap-2 rounded-full border border-line-strong bg-card px-3.5 focus-within:ring-4 focus-within:ring-honey-soft">
      <Search className="size-4 shrink-0 text-ink-3" />
      <span className="sr-only">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-[14px] focus:outline-none" />
    </label>
  );
}
