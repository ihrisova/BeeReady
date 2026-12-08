"use client";

import { Fragment, useEffect, useState } from "react";
import { setLangInternal } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { Language } from "@/lib/types";

/**
 * Applies the saved language. The server and the first client render are always Bulgarian
 * (the saved setting lives in localStorage), so the language is applied after hydration and the
 * tree is remounted with a new key: every `tr()` call then re-runs in the new language.
 * Always renders its children (Next 16 cacheComponents rule).
 */
export function LanguageRoot({ children }: { children: React.ReactNode }) {
  const { settings, hydrated } = useApp();
  const wanted: Language = settings.language === "en" ? "en" : "bg";
  const [applied, setApplied] = useState<Language>("bg");

  useEffect(() => {
    if (!hydrated) return;
    setLangInternal(wanted);
    document.documentElement.lang = wanted;
    // Remount once the module-level language is set; deferred so it isn't a synchronous setState in the effect.
    if (wanted !== applied) queueMicrotask(() => setApplied(wanted));
  }, [wanted, applied, hydrated]);

  return <Fragment key={applied}>{children}</Fragment>;
}
