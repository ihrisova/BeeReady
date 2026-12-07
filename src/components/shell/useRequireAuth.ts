"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useApp } from "@/lib/store";

/**
 * Client-side guard for signed-in areas. Returns true once the user is signed
 * in, their saved state has synced, and (unless `allowNoProfile`) they have
 * finished onboarding. Redirects otherwise. "offline" (backend unreachable)
 * keeps working from the local copy so the app never bricks.
 */
export function useRequireAuth({ allowNoProfile = false }: { allowNoProfile?: boolean } = {}) {
  const { status, synced } = useAuth();
  const { hydrated, profile } = useApp();
  const router = useRouter();
  const path = usePathname();
  const offline = status === "offline";
  const authReady = (status === "authed" && synced) || (offline && hydrated);

  useEffect(() => {
    if (status === "anon") router.replace(`/login?next=${encodeURIComponent(path)}`);
    else if (authReady && !profile && !allowNoProfile) router.replace("/onboarding");
  }, [status, authReady, profile, allowNoProfile, router, path]);

  return { ready: authReady && (allowNoProfile || Boolean(profile)), offline };
}
