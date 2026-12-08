"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { AuthShell, Field, safeNext } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { login, useAuth } from "@/lib/auth";
import { getState } from "@/lib/store";
import { tr } from "@/lib/i18n";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");
  const { status, synced } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === "authed" && synced && !busy) router.replace(getState().profile || next?.startsWith("/admin") ? safeNext(next, "/today") : "/onboarding");
  }, [status, synced, busy, router, next]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const user = await login(email.trim(), password);
      const toAdmin = user.role === "admin" && next?.startsWith("/admin");
      router.replace(toAdmin ? safeNext(next, "/admin") : getState().profile ? safeNext(next, "/today") : "/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Не успях да те впиша.", "I couldn't sign you in."));
      setBusy(false);
    }
  };

  return (
    <AuthShell
      mood={error ? "concern" : busy ? "processing" : "idle"}
      title={
        <>
          {tr("Добре дошла", "Welcome")} <span className="italic">{tr("отново.", "again.")}</span>
        </>
      }
      subtitle={tr("Влез и Биби продължава оттам, докъдето стигнахте: рутини, спомени и всичко останало.", "Sign in and Bibi picks up where you left off: routines, memories and everything else.")}
      footer={
        <>
          {tr("За първи път в BeeReady?", "New to BeeReady?")}{" "}
          <Link href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-ink underline decoration-honey decoration-2 underline-offset-4">
            {tr("Създай акаунт", "Create an account")}
          </Link>
        </>
      }
    >
      <h2 className="display text-[28px] leading-none">{tr("Вход", "Sign in")}</h2>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field id="email" label={tr("Имейл", "Email")} type="email" value={email} onChange={setEmail} autoComplete="email" />
        <Field id="password" label={tr("Парола", "Password")} type="password" value={password} onChange={setPassword} autoComplete="current-password" />
        {error && (
          <p role="alert" className="rounded-2xl bg-clay/20 px-4 py-2.5 text-[14px] text-clay-ink">
            {error}
          </p>
        )}
        <Button type="submit" variant="honey" size="lg" className="w-full" disabled={busy || !email || !password} trailing={<ArrowRight className="size-4.5" />}>
          {busy ? tr("Влизане…", "Signing in…") : tr("Влез", "Sign in")}
        </Button>
      </form>
    </AuthShell>
  );
}
