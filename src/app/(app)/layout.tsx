"use client";

import { AssistantSheet, AssistantSurface } from "@/components/assistant/AssistantPanel";
import { FloatingDock, SideNav } from "@/components/shell/Navigation";
import { OfflineBanner } from "@/components/shell/OfflineBanner";
import { useRequireAuth } from "@/components/shell/useRequireAuth";

/**
 * Desktop is purpose-built, not a stretched phone: navigation on the left,
 * a generous working canvas in the middle, and Pip's stage permanently on
 * the right where conversations and timelines have room to breathe.
 *
 * The page segment is always rendered (pages render nothing until the store
 * has a profile), so Next's instant-navigation validation can see it.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { ready, offline } = useRequireAuth();

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1560px]">
      {ready && <SideNav />}
      <main className="min-w-0 flex-1 px-5 pb-36 pt-6 sm:px-8 lg:px-10 lg:pb-12 lg:pt-10">
        {offline && <OfflineBanner />}
        {children}
      </main>
      {ready && (
        <>
          <aside className="sticky top-0 hidden h-dvh w-[400px] shrink-0 py-4 pr-4 lg:block xl:w-[430px]">
            <div className="surface-2 h-full overflow-hidden rounded-[32px]">
              <AssistantSurface />
            </div>
          </aside>
          <FloatingDock />
          <AssistantSheet />
        </>
      )}
    </div>
  );
}
