"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { AuthShell, Field } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { signup, useAuth } from "@/lib/auth";
import { getState } from "@/lib/store";
import { tr } from "@/lib/i18n";

export default function SignupPage() {
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}

function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");
  const { status, synced } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === "authed" && synced && !busy) router.replace(getState().profile ? "/today" : "/onboarding");
  }, [status, synced, busy, router]);

  const tooShort = password.length > 0 && password.length < 8;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return;
    setBusy(true);
    setError(null);
    try {
      await signup(name.trim(), email.trim(), password);
      router.replace(getState().profile ? "/today" : "/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Не успях да създам акаунта ти.", "I couldn't create your account."));
      setBusy(false);
    }
  };

  return (
    <AuthShell
      mood={error ? "concern" : busy ? "processing" : name ? "speaking" : "idle"}
      title={
        <>
          {tr("Приготви се", "Get ready")} <span className="italic">{tr("спокойно.", "calmly.")}</span>
        </>
      }
      subtitle={tr("Създай акаунт, за да помни Биби колко време ти отнемат нещата — на всяко устройство.", "Create an account so Bibi remembers how long things take you — on every device.")}
      footer={
        <>
          {tr("Вече имаш акаунт?", "Already have an account?")}{" "}
          <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-ink underline decoration-honey decoration-2 underline-offset-4">
            {tr("Вход", "Sign in")}
          </Link>
        </>
      }
    >
      <h2 className="display text-[28px] leading-none">{tr("Създай своя акаунт", "Create your account")}</h2>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field id="name" label={tr("Твоето име", "Your name")} value={name} onChange={setName} autoComplete="name" />
        <Field id="email" label={tr("Имейл", "Email")} type="email" value={email} onChange={setEmail} autoComplete="email" />
        <Field
          id="password"
          label={tr("Парола", "Password")}
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          minLength={8}
          hint={tr("Поне 8 символа.", "At least 8 characters.")}
          error={tooShort ? tr("Малко по-дълга — поне 8 символа.", "A bit longer — at least 8 characters.") : null}
        />
        {error && (
          <p role="alert" className="rounded-2xl bg-clay/20 px-4 py-2.5 text-[14px] text-clay-ink">
            {error}
          </p>
        )}
        <Button type="submit" variant="honey" size="lg" className="w-full" disabled={busy || !name.trim() || !email || password.length < 8} trailing={<ArrowRight className="size-4.5" />}>
          {busy ? tr("Създаване…", "Creating…") : tr("Създай акаунт", "Create account")}
        </Button>
      </form>
    </AuthShell>
  );
}
