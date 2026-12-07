"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { AuthShell, Field } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { signup, useAuth } from "@/lib/auth";
import { getState } from "@/lib/store";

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
      setError(err instanceof Error ? err.message : "Couldn't create your account.");
      setBusy(false);
    }
  };

  return (
    <AuthShell
      mood={error ? "concern" : busy ? "processing" : name ? "speaking" : "idle"}
      title={
        <>
          Get ready, <span className="italic">calmly.</span>
        </>
      }
      subtitle="Make an account so Pip remembers how long things take you, on every device."
      footer={
        <>
          Already have an account?{" "}
          <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-ink underline decoration-honey decoration-2 underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      <h2 className="display text-[28px] leading-none">Create your account</h2>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field id="name" label="Your name" value={name} onChange={setName} autoComplete="name" />
        <Field id="email" label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
        <Field
          id="password"
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          minLength={8}
          hint="At least 8 characters."
          error={tooShort ? "A little longer, at least 8 characters." : null}
        />
        {error && (
          <p role="alert" className="rounded-2xl bg-clay/20 px-4 py-2.5 text-[14px] text-clay-ink">
            {error}
          </p>
        )}
        <Button type="submit" variant="honey" size="lg" className="w-full" disabled={busy || !name.trim() || !email || password.length < 8} trailing={<ArrowRight className="size-4.5" />}>
          {busy ? "Creating…" : "Create account"}
        </Button>
      </form>
    </AuthShell>
  );
}
