"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LogoLockup } from "@/components/brand/Wordmark";
import { useAuth } from "@/lib/auth";
import { useApp } from "@/lib/store";

export default function Home() {
  const { status, synced } = useAuth();
  const { hydrated, profile } = useApp();
  const router = useRouter();
  useEffect(() => {
    if (status === "anon") router.replace("/login");
    else if ((status === "authed" && synced) || (status === "offline" && hydrated)) router.replace(profile ? "/today" : "/onboarding");
  }, [status, synced, hydrated, profile, router]);
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <LogoLockup size={200} />
    </div>
  );
}
