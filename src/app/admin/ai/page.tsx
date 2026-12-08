"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CircleAlert, CircleCheck, Pause, Play, Search, Volume2 } from "lucide-react";
import { Card, ErrorNote, PageHeader, Pill, useAdminData, withQuery } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/api";
import { Dropdown } from "@/components/ui/Dropdown";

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

const fmtPrice = (n: number | null) => (n === null ? "—" : n === 0 ? "free" : `$${n < 1 ? n.toFixed(2) : n.toFixed(n < 10 ? 2 : 0)}`);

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
  if (!data) return <p className="text-ink-3">Зареждам настройките…</p>;

  const save = async (patch: Partial<{ openrouterModel: string; elevenlabs: Partial<Settings["elevenlabs"]> }>) => {
    const next = await api<Settings>("/admin/settings", { method: "PUT", json: patch });
    setData(next);
    return next;
  };

  return (
    <div>
      <PageHeader title="AI и глас" subtitle="Избери мозъка и гласа на Биби от каталозите на OpenRouter и ElevenLabs." />
      <div className="grid gap-3 sm:grid-cols-3">
        <KeyStatus ok={data.status.openrouter} label="OpenRouter" envVar="OPENROUTER_API_KEY" />
        <KeyStatus ok={data.status.elevenlabs} label="ElevenLabs" envVar="ELEVENLABS_API_KEY" />
        <KeyStatus ok={data.status.pinterest} label="Търсене в Pinterest" envVar="PINTEREST_ACCESS_TOKEN" />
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
        <p className="text-[13px] text-ink-3">{ok ? "Ключът е настроен" : <>Добави <code className="rounded bg-paper-2 px-1 text-[12px]">{envVar}</code> в server/.env и рестартирай API-то</>}</p>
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
      setTest({ ok: false, text: e instanceof ApiError && e.status === 503 ? "Добави OPENROUTER_API_KEY, за да тестваш." : e instanceof Error ? e.message : "Тестът не успя" });
    } finally {
      setBusy(null);
    }
  };
  const items = (models.data?.items ?? []).filter((m) => !freeOnly || m.free);

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[22px] font-bold tracking-[-0.02em]">Мозъкът на Биби</h2>
          <p className="text-[13.5px] text-ink-3">Използва се за свободен разговор и за предлагане на търсения в Pinterest.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-paper-2 px-3 py-1.5 font-mono text-[12.5px]">{settings.openrouterModel}</span>
          <Button size="sm" variant="outline" onClick={runTest} disabled={busy !== null}>
            {busy === "test" ? "Тествам…" : "Тест"}
          </Button>
        </div>
      </div>
      {test && <p className={`mt-3 rounded-2xl px-3.5 py-2 text-[13.5px] ${test.ok ? "bg-sage/25 text-sage-ink" : "bg-clay/20 text-clay-ink"}`}>{test.text}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <SearchBox value={search} onChange={setSearch} placeholder="Търси модели: claude, gpt, llama, gemini…" label="Търси модели в OpenRouter" />
        <label className="flex items-center gap-2 text-[13.5px] text-ink-2">
          <input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} className="size-4 accent-[var(--honey-deep)]" />
          Само безплатни
        </label>
      </div>
      {models.error && <div className="mt-3"><ErrorNote message={models.error} onRetry={models.reload} /></div>}
      <ul className="mt-3 max-h-[380px] divide-y divide-line overflow-y-auto rounded-2xl border border-line">
        {models.loading && !models.data && <li className="px-4 py-6 text-center text-[14px] text-ink-3">Зареждам моделите…</li>}
        {items.map((m) => {
          const current = m.id === settings.openrouterModel;
          return (
            <li key={m.id} className={`flex items-center gap-3 px-4 py-3 ${current ? "bg-honey-soft/40" : ""}`}>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-[14.5px] font-semibold">
                  {m.name}
                  {m.free && <Pill className="bg-sage/35 text-sage-ink">Безплатен</Pill>}
                </p>
                <p className="truncate font-mono text-[12px] text-ink-3">{m.id}</p>
                <p className="mt-0.5 text-[12.5px] text-ink-3">
                  {m.contextLength ? `${Math.round(m.contextLength / 1000)}k context · ` : ""}
                  {fmtPrice(m.promptPrice)} in / {fmtPrice(m.completionPrice)} out per 1M tokens
                </p>
              </div>
              {current ? (
                <span className="flex items-center gap-1 text-[13px] font-semibold text-sage-ink">
                  <Check className="size-4" /> Използва се
                </span>
              ) : (
                <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => use(m.id)}>
                  {busy === m.id ? "Запазване…" : "Избери"}
                </Button>
              )}
            </li>
          );
        })}
        {models.data && items.length === 0 && <li className="px-4 py-6 text-center text-[14px] text-ink-3">Няма съвпадащи модели.</li>}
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
      setMsg({ ok: true, text: `Биби вече говори с гласа на ${v.name}.` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError && e.status === 503 ? "Добави ELEVENLABS_API_KEY, за да ползваш гласове от библиотеката." : e instanceof Error ? e.message : "Не успях да сменя гласа" });
    } finally {
      setBusy(null);
    }
  };

  const testVoice = async () => {
    setBusy("test");
    setMsg(null);
    try {
      const res = await fetch("/api/admin/voices/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
      if (res.status === 503) throw new Error("Добави ELEVENLABS_API_KEY, за да чуеш гласа.");
      if (!res.ok) throw new Error(`Прослушването не успя (${res.status})`);
      if (testUrl.current) URL.revokeObjectURL(testUrl.current);
      testUrl.current = URL.createObjectURL(await res.blob());
      play("__test", testUrl.current);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Прослушването не успя" });
    } finally {
      setBusy(null);
    }
  };

  const saveTuning = async () => {
    setBusy("tuning");
    try {
      await onSave({ elevenlabs: { tuning } });
      setMsg({ ok: true, text: "Настройките на гласа са запазени." });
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
          <h2 className="font-display text-[22px] font-bold tracking-[-0.02em]">Гласът на Биби (по подразбиране)</h2>
          <p className="text-[13.5px] text-ink-3">Търси в своите гласове в ElevenLabs или в публичната библиотека. Потребителите могат да изберат свой глас от профила си.</p>
        </div>
        <div className="flex items-center gap-2">
          {cur.previewUrl && (
            <button onClick={() => play(`cur-${cur.voiceId}`, cur.previewUrl!)} aria-label={`Пусни пример на ${cur.name}`} className="flex size-9 items-center justify-center rounded-full border border-line-strong bg-card hover:bg-paper-2">
              {playing === `cur-${cur.voiceId}` ? <Pause className="size-4" /> : <Play className="size-4" />}
            </button>
          )}
          <span className="rounded-full bg-paper-2 px-3 py-1.5 text-[13px] font-semibold">{cur.name}</span>
          <Button size="sm" variant="outline" icon={<Volume2 className="size-4" />} onClick={testVoice} disabled={busy !== null}>
            {busy === "test" ? "Генерирам…" : playing === "__test" ? "Пуска се" : "Чуй Биби"}
          </Button>
        </div>
      </div>
      {msg && <p className={`mt-3 rounded-2xl px-3.5 py-2 text-[13.5px] ${msg.ok ? "bg-sage/25 text-sage-ink" : "bg-clay/20 text-clay-ink"}`}>{msg.text}</p>}

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_260px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-full border border-line-strong bg-card p-1" role="tablist" aria-label="Източник на гласове">
              {(["mine", "library"] as const).map((s) => (
                <button key={s} role="tab" aria-selected={source === s} onClick={() => {
                    setSource(s);
                    setPage(0);
                  }} className={`h-8 rounded-full px-3.5 text-[13px] font-semibold ${source === s ? "border border-ink bg-honey text-on-honey" : "text-ink-2"}`}>
                  {s === "mine" ? "Моите гласове" : "Библиотека"}
                </button>
              ))}
            </div>
            <SearchBox value={search} onChange={(v) => {
              setSearch(v);
              setPage(0);
            }} placeholder={source === "library" ? "warm, calm, bulgarian, narrator…" : "Търси в моите гласове"} label="Търси гласове" />
            <Dropdown
              label="Пол"
              hideLabel
              size="sm"
              value={gender || "any"}
              onChange={(v) => {
                setGender(v === "any" ? "" : v);
                setPage(0);
              }}
              options={[
                { value: "any", label: "Всеки глас" },
                { value: "female", label: "Женски" },
                { value: "male", label: "Мъжки" },
                { value: "neutral", label: "Неутрален" },
              ]}
            />
          </div>
          {voices.error && (
            <div className="mt-3">
              <ErrorNote message={voices.error.includes("503") || voices.error.toLowerCase().includes("configured") ? "Добави ELEVENLABS_API_KEY, за да видиш своите гласове — библиотеката работи и без него." : voices.error} onRetry={voices.reload} />
            </div>
          )}
          {voices.data?.limited && (
            <p className="mt-3 rounded-2xl bg-honey-soft/60 px-3.5 py-2 text-[13px] text-amber-ink">
              Without an ElevenLabs key, ElevenLabs only shares a 3-voice preview of its library. Add ELEVENLABS_API_KEY to search all voices.
            </p>
          )}
          <ul className="mt-3 grid max-h-[460px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {voices.loading && !voices.data && <li className="col-span-full py-6 text-center text-[14px] text-ink-3">Зареждам гласовете…</li>}
            {voices.data?.items.map((v) => {
              const current = v.voiceId === cur.voiceId;
              const tags = [v.labels.gender, v.labels.accent, v.labels.age, v.labels.use_case ?? v.labels.useCase, v.language].filter(Boolean).slice(0, 4);
              return (
                <li key={`${v.source}-${v.voiceId}`} className={`flex gap-3 rounded-2xl border p-3 ${current ? "border-ink bg-honey-soft/40" : "border-line-strong bg-card"}`}>
                  <button
                    onClick={() => v.previewUrl && play(v.voiceId, v.previewUrl)}
                    disabled={!v.previewUrl}
                    aria-label={`Пусни пример на ${v.name}`}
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
                        <Check className="size-4" /> Използва се
                      </span>
                    ) : (
                      <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => use(v)}>
                        {busy === v.voiceId ? "…" : "Избери"}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
            {voices.data?.items.length === 0 && <li className="col-span-full py-6 text-center text-[14px] text-ink-3">Няма съвпадащи гласове.</li>}
          </ul>
          {voices.data && (page > 0 || voices.data.hasMore) && (
            <div className="mt-3 flex justify-end gap-2">
              <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                Предишни
              </Button>
              <Button size="sm" variant="outline" disabled={!voices.data.hasMore} onClick={() => setPage((p) => p + 1)}>
                Още гласове
              </Button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="tts-model" className="text-[13px] font-semibold">
              Модел за реч
            </label>
            {settings.status.elevenlabs ? (
              <Dropdown
                label="Модел за реч"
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
          <Slider label="Стабилност" hint="По-ниско = по-изразително" value={tuning.stability} onChange={(v) => setTuning((t) => ({ ...t, stability: v }))} />
          <Slider label="Сходство" hint="Колко точно да следва гласа" value={tuning.similarityBoost} onChange={(v) => setTuning((t) => ({ ...t, similarityBoost: v }))} />
          <Slider label="Стил" hint="Колко да се подчертава стилът на гласа" value={tuning.style} onChange={(v) => setTuning((t) => ({ ...t, style: v }))} />
          <label className="flex items-center gap-2 text-[13.5px]">
            <input type="checkbox" checked={tuning.speakerBoost} onChange={(e) => setTuning((t) => ({ ...t, speakerBoost: e.target.checked }))} className="size-4 accent-[var(--honey-deep)]" />
            Усилване на говорителя
          </label>
          <Button size="sm" variant="honey" className="w-full" disabled={!tuningDirty || busy !== null} onClick={saveTuning}>
            {busy === "tuning" ? "Запазване…" : "Запази настройките на гласа"}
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
