"use client";

import type { ReactNode } from "react";
import type { PhotoRequest } from "@/lib/types";
import { usePip } from "./PipProvider";
import { tr } from "@/lib/i18n";

/**
 * A button that shows Bibi a photo: anything at all (an outfit, a timetable,
 * an invitation…). `mode="camera"` opens BeeReady's own camera, `mode="pick"`
 * the system photo picker. `request` says what the photo is for, when known.
 */
export function PhotoButton({
  children,
  className = "",
  label = tr("Покажи на Биби снимка", "Show Bibi a photo"),
  mode = "camera",
  request,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
  mode?: "camera" | "pick";
  request?: PhotoRequest | (() => PhotoRequest);
}) {
  const { openCamera, pickPhoto } = usePip();
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={className}
      onClick={() => {
        const req = typeof request === "function" ? request() : request;
        if (mode === "camera") openCamera(req);
        else pickPhoto(req);
      }}
    >
      {children}
    </button>
  );
}
