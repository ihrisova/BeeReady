"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUp, ImagePlus, RefreshCw, RotateCcw, Timer, X } from "lucide-react";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import { Button, IconButton } from "@/components/ui/Button";
import { g, tr } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { Gender, PhotoRequest } from "@/lib/types";

type Facing = "user" | "environment";
type Status = "starting" | "live" | "denied" | "unavailable" | "error";
const TIMERS = [0, 3, 10] as const;

/** What Bibi says at the top of the camera, depending on why it opened. */
function promptFor(req: PhotoRequest, gender?: Gender): { title: string; hint: string } {
  if (req.asked) return { title: tr(`Покажи ми ${req.asked.replace(/^(снимка на|снимай)\s+/i, "")}`, `Show me ${req.asked.replace(/^(снимка на|снимай|a photo of)\s+/i, "")}`), hint: tr(`Снимай, когато си ${g(gender, "готова", "готов")}. Ще ти кажа какво мисля.`, `Take it when you're ready. I'll tell you what I think.`) };
  if (req.purpose === "look") return { title: tr("Покажи ми как изглеждаш", "Show me how you look"), hint: tr("Сложи телефона и пусни таймера за снимка в цял ръст.", "Prop up your phone and use the timer for a full-length photo.") };
  if (req.purpose === "schedule") return { title: tr("Снимай графика", "Photograph the schedule"), hint: tr("Направо отпред и добре осветен, за да прочета часовете.", "Straight on and well lit, so I can read the times.") };
  return { title: tr("Покажи ми каквото искаш", "Show me anything"), hint: tr("Тоалет, график, покана, хладилника… Ще помогна с каквото е.", "An outfit, a schedule, an invitation, your fridge… I'll help with whatever it is.") };
}

/**
 * BeeReady's own camera: a live preview with front/back switch and a self-timer
 * (for full-length mirror shots), then a still to retake or send to Bibi with an
 * optional note. Falls back to the photo picker when there's no camera or access.
 */
interface CameraProps {
  request: PhotoRequest | null;
  onClose: () => void;
  onCapture: (file: File, note: string) => void;
  onPickInstead: () => void;
}

export function CameraCapture(props: CameraProps) {
  // The sheet mounts fresh on every open, so its state always starts clean.
  return <AnimatePresence>{props.request && <CameraSheet key="camera" {...props} request={props.request} />}</AnimatePresence>;
}

function CameraSheet({ request, onClose, onCapture, onPickInstead }: CameraProps & { request: PhotoRequest }) {
  const reduce = useReducedMotion();
  const { profile } = useApp();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const shutter = useRef<HTMLButtonElement>(null);
  // A schedule is shot with the back camera, everything else with the front one.
  const [facing, setFacing] = useState<Facing>(request.purpose === "schedule" ? "environment" : "user");
  const [status, setStatus] = useState<Status>("starting");
  const [canFlip, setCanFlip] = useState(false);
  const [timer, setTimer] = useState<(typeof TIMERS)[number]>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [shot, setShot] = useState<{ url: string; file: File } | null>(null);
  const [note, setNote] = useState("");
  const [flash, setFlash] = useState(false);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  // Start (or restart, on flip) the live preview.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("unavailable");
        return;
      }
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stop();
        stream.current = s;
        if (video.current) {
          video.current.srcObject = s;
          await video.current.play().catch(() => {});
        }
        setStatus("live");
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        if (!cancelled) setCanFlip(devices.filter((d) => d.kind === "videoinput").length > 1);
      } catch (e) {
        if (cancelled) return;
        const name = (e as DOMException)?.name;
        setStatus(name === "NotAllowedError" || name === "SecurityError" ? "denied" : name === "NotFoundError" || name === "OverconstrainedError" ? "unavailable" : "error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [facing, stop]);

  // Release the camera as soon as it closes.
  useEffect(() => stop, [stop]);

  useEffect(() => () => void (shot && URL.revokeObjectURL(shot.url)), [shot]);

  const take = useCallback(() => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // Keep the shot as the person saw it in the (mirrored) front-camera preview.
    if (facing === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `bibi-${Date.now()}.jpg`, { type: "image/jpeg" });
        setShot({ url: URL.createObjectURL(blob), file });
      },
      "image/jpeg",
      0.92,
    );
    if (!reduce) {
      setFlash(true);
      setTimeout(() => setFlash(false), 180);
    }
  }, [facing, reduce]);

  const press = useCallback(() => {
    if (status !== "live" || countdown !== null) return;
    if (!timer) return take();
    setCountdown(timer);
  }, [status, countdown, timer, take]);

  // Self-timer countdown.
  useEffect(() => {
    if (countdown === null) return;
    const t = setTimeout(() => {
      if (countdown <= 1) {
        setCountdown(null);
        take();
      } else setCountdown(countdown - 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [countdown, take]);

  // Esc closes (or cancels the timer); Space takes the shot.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (countdown !== null) setCountdown(null);
        else onClose();
      } else if (e.key === " " && !shot && (e.target as HTMLElement)?.tagName !== "INPUT") {
        e.preventDefault();
        press();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [countdown, shot, press, onClose]);

  useEffect(() => {
    if (status === "live" && !shot) shutter.current?.focus();
  }, [status, shot]);

  const prompt = promptFor(request, profile?.gender);
  const failed = status === "denied" || status === "unavailable" || status === "error";

  return (
    <motion.div
      key="camera"
      className="fixed inset-0 z-[70] flex items-end justify-center bg-scrim/40 sm:items-center sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-label={tr("Камера на Биби", "Bibi's camera")}
        className="surface-3 flex h-[94dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-[34px] sm:h-auto sm:max-h-[92dvh] sm:rounded-[34px]"
        initial={reduce ? { opacity: 0 } : { y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={reduce ? { opacity: 0 } : { y: 40, opacity: 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 32 }}
      >
        {/* Bibi says what to show */}
        <header className="flex items-start gap-3 px-5 pb-3 pt-4">
          <div className="-ml-1 shrink-0">
            <BeeMascot state={countdown !== null ? "listening" : shot ? "success" : failed ? "concern" : "idle"} size={56} />
          </div>
          <div className="min-w-0 flex-1 pt-1">
            <p className="display text-[21px] leading-tight text-ink">{prompt.title}</p>
            <p className="mt-0.5 text-[13.5px] text-ink-3">{shot ? tr("Изглежда добре? Добави бележка, ако искаш.", "Looks good? Add a note if you like.") : prompt.hint}</p>
          </div>
          <IconButton label={tr("Затвори камерата", "Close camera")} variant="ghost" className="size-10" onClick={onClose}>
            <X className="size-5" />
          </IconButton>
        </header>

        {/* Viewfinder */}
        <div className="relative mx-4 min-h-0 flex-1 overflow-hidden rounded-[26px] bg-paper-2 ring-1 ring-line sm:aspect-[3/4] sm:flex-none">
          <video
            ref={video}
            playsInline
            muted
            aria-label={tr("Изглед от камерата", "Camera view")}
            className={`absolute inset-0 size-full object-cover transition-opacity duration-300 ${status === "live" && !shot ? "opacity-100" : "opacity-0"} ${facing === "user" ? "-scale-x-100" : ""}`}
          />
          {shot && (
            // eslint-disable-next-line @next/next/no-img-element -- a local object-URL still
            <img src={shot.url} alt={tr("Снимката, която направи", "The photo you took")} className="absolute inset-0 size-full object-cover" />
          )}

          {status === "starting" && !shot && (
            <p className="absolute inset-0 flex items-center justify-center text-[14px] text-ink-3">{tr("Включвам камерата…", "Starting the camera…")}</p>
          )}

          {failed && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="display text-[20px] leading-tight text-ink">
                {status === "denied" ? tr("Нямам достъп до камерата", "No access to the camera") : status === "unavailable" ? tr("Не намирам камера", "No camera found") : tr("Камерата не тръгна", "The camera didn't start")}
              </p>
              <p className="max-w-[320px] text-[14px] text-ink-2">
                {status === "denied"
                  ? tr("Разреши камерата от иконката до адреса в браузъра или избери снимка от устройството.", "Allow the camera from the icon next to the browser's address bar, or choose a photo from your device.")
                  : tr("Можеш да избереш снимка от устройството вместо това.", "You can choose a photo from your device instead.")}
              </p>
              <Button variant="honey" icon={<ImagePlus className="size-4" />} onClick={onPickInstead}>
                {tr("Избери снимка", "Choose a photo")}
              </Button>
            </div>
          )}

          {/* Framing guide for schedules */}
          {status === "live" && !shot && request.purpose === "schedule" && (
            <div aria-hidden className="pointer-events-none absolute inset-[9%] rounded-[18px] border-2 border-dashed border-white/80" />
          )}

          <AnimatePresence>
            {countdown !== null && countdown > 0 && (
              <motion.span
                key={countdown}
                aria-live="assertive"
                initial={reduce ? { opacity: 0 } : { scale: 1.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 flex items-center justify-center font-display text-[120px] font-bold text-white drop-shadow-[0_2px_12px_rgb(0_0_0/0.35)]"
              >
                {countdown}
              </motion.span>
            )}
          </AnimatePresence>
          {flash && <span aria-hidden className="absolute inset-0 bg-white" />}

          {/* Timer + flip, over the preview */}
          {status === "live" && !shot && countdown === null && (
            <div className="absolute inset-x-3 top-3 flex justify-between">
              <button
                type="button"
                onClick={() => setTimer((t) => TIMERS[(TIMERS.indexOf(t) + 1) % TIMERS.length])}
                aria-label={timer ? tr(`Таймер ${timer} секунди. Смени`, `Timer ${timer} seconds. Change`) : tr("Без таймер. Включи таймер", "No timer. Turn on timer")}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-paper/85 px-3.5 text-[13.5px] font-semibold text-ink shadow-1 transition hover:bg-paper"
              >
                <Timer className="size-4" /> {timer ? tr(`${timer} с`, `${timer} s`) : tr("Таймер", "Timer")}
              </button>
              {canFlip && (
                <IconButton label={tr("Смени камерата", "Switch camera")} variant="ghost" className="size-10 bg-paper/85 text-ink shadow-1 hover:bg-paper" onClick={() => {
                    setStatus("starting");
                    setFacing((f) => (f === "user" ? "environment" : "user"));
                  }}>
                  <RefreshCw className="size-4.5" />
                </IconButton>
              )}
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          {shot ? (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                onCapture(shot.file, note.trim());
              }}
            >
              <label htmlFor="camera-note" className="sr-only">
                {tr("Бележка към Биби", "Note to Bibi")}
              </label>
              <input
                id="camera-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={300}
                autoComplete="off"
                placeholder={tr("Бележка (по желание), напр. „за среща довечера“", "Note (optional), e.g. “for a date tonight”")}
                className="surface-1 h-12 rounded-full px-4 text-[15px] text-ink placeholder:text-ink-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-honey"
              />
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" icon={<RotateCcw className="size-4" />} onClick={() => setShot(null)}>
                  {tr("Снимай пак", "Retake")}
                </Button>
                <Button type="submit" variant="honey" className="flex-1" icon={<ArrowUp className="size-4.5" />} autoFocus>
                  {tr("Изпрати на Биби", "Use photo")}
                </Button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-[1fr_auto_1fr] items-center">
              <button
                type="button"
                onClick={onPickInstead}
                className="inline-flex items-center gap-1.5 justify-self-start rounded-full px-3 py-2 text-[14px] font-medium text-ink-2 transition hover:bg-ink/[0.05] hover:text-ink"
              >
                <ImagePlus className="size-4.5" /> {tr("Галерия", "Gallery")}
              </button>
              <motion.button
                ref={shutter}
                type="button"
                onClick={countdown !== null ? () => setCountdown(null) : press}
                disabled={status !== "live"}
                whileTap={reduce ? undefined : { scale: 0.92 }}
                aria-label={countdown !== null ? tr("Спри таймера", "Stop timer") : timer ? tr(`Снимай след ${timer} секунди`, `Take photo in ${timer} seconds`) : tr("Снимай", "Take photo")}
                className="flex size-[76px] items-center justify-center rounded-full ring-4 ring-honey/60 transition disabled:opacity-40"
              >
                <span className={`block transition-all ${countdown !== null ? "size-7 rounded-[8px] bg-clay" : "btn-honey size-[60px] rounded-full"}`} />
              </motion.button>
              <span className="hidden justify-self-end pr-2 text-[12.5px] text-ink-4 sm:block">{status === "live" ? tr("Интервал = снимка", "Space = take photo") : ""}</span>
            </div>
          )}
        </div>
      </motion.section>
    </motion.div>
  );
}
