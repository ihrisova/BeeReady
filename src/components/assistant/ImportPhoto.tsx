"use client";

import { useRef, type ReactNode } from "react";
import { usePip } from "./PipProvider";

/**
 * A button that picks a photo (timetable, rota, class schedule, screenshot)
 * and hands it to Pip, who reads it and offers calendar blocks.
 */
export function ImportPhotoButton({ children, className = "", label = "Upload a schedule photo" }: { children: ReactNode; className?: string; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const { sendImage } = usePip();
  return (
    <>
      <button type="button" aria-label={label} title={label} className={className} onClick={() => input.current?.click()}>
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void sendImage(file);
        }}
      />
    </>
  );
}
