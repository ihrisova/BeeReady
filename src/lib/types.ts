import type { MascotId, ThemeId } from "./themes";
export type ActivityKind =
  | "wake"
  | "shower"
  | "skincare"
  | "makeup"
  | "hair"
  | "outfit"
  | "breakfast"
  | "coffee"
  | "pack"
  | "nails"
  | "workout"
  | "tidy"
  | "shave"
  | "custom";

export interface ActivityTemplate {
  id: string;
  kind: ActivityKind;
  label: string;
  minutes: number;
  /** Smallest sensible duration when Pip needs to compress the plan. */
  minMinutes: number;
  /** Optional activities can be skipped entirely when time is short. */
  optional?: boolean;
}

export interface Routine {
  id: string;
  name: string;
  occasion: Occasion;
  activities: ActivityTemplate[];
  bufferMinutes: number;
}

export type Occasion = "work" | "date" | "dinner" | "gym" | "party" | "school" | "interview" | "travel" | "everyday";

export interface PlannedEvent {
  id: string;
  title: string;
  occasion: Occasion;
  /** Epoch ms when the user needs to arrive / the event starts. */
  at: number;
  travelMinutes: number;
  routineId: string;
}

export type SessionActivityStatus = "upcoming" | "active" | "done" | "skipped";

export interface SessionActivity extends ActivityTemplate {
  status: SessionActivityStatus;
  plannedMinutes: number;
  startedAt?: number;
  completedAt?: number;
}

export interface ScheduleDelta {
  activityId: string;
  label: string;
  from: number;
  to: number;
}

export interface ScheduleChange {
  id: string;
  at: number;
  summary: string;
  reason: string;
  deltas: ScheduleDelta[];
}

export interface ActiveSession {
  id: string;
  eventId?: string;
  title: string;
  occasion: Occasion;
  /** When the user needs to leave the house (event time minus travel). */
  leaveAt: number;
  eventAt: number;
  startedAt: number;
  bufferMinutes: number;
  activities: SessionActivity[];
  changes: ScheduleChange[];
  completedAt?: number;
}

export interface HistoryActivity {
  kind: ActivityKind;
  label: string;
  planned: number;
  actual: number;
}

export interface HistoryEntry {
  id: string;
  title: string;
  occasion: Occasion;
  date: number;
  activities: HistoryActivity[];
  /** Positive = left early, negative = left late (minutes). */
  marginMinutes: number;
  adjustments: number;
  sample?: boolean;
}

export type MemoryCategory = "routine" | "timing" | "style" | "preference" | "life";

export interface Memory {
  id: string;
  text: string;
  category: MemoryCategory;
  source: "onboarding" | "learned" | "you";
  createdAt: number;
  pinned?: boolean;
}

export type Gender = "woman" | "man" | "nonbinary" | "unspecified";
export type AgeRange = "under18" | "18-24" | "25-34" | "35-44" | "45-54" | "55+";
export type Household = "solo" | "partner" | "kids" | "housemates";

export type Punctuality = "early" | "ontime" | "late" | "varies";
export type CoachTone = "gentle" | "direct" | "cheerful";

export interface Profile {
  name: string;
  prepFor: Occasion[];
  punctuality: Punctuality;
  bufferMinutes: number;
  coachTone: CoachTone;
  voiceEnabled: boolean;
  makeupStyle: "none" | "minimal" | "full";
  hairEffort: "wash-and-go" | "styled" | "elaborate";
  morningPerson: "lark" | "inbetween" | "owl";
  /** Self-described; tailors onboarding questions, suggestions and the default theme. */
  gender?: Gender;
  ageRange?: AgeRange;
  /** Only asked when shaving is part of the routine. */
  shaveStyle?: "daily" | "stubble" | "beard";
  household?: Household;
  activities: ActivityTemplate[];
  createdAt: number;
}

export type ThemePref = "auto" | "light" | "dark";

export interface Settings {
  /** Light or dark mode. */
  theme: ThemePref;
  /** Colour theme, see src/lib/themes.ts. */
  palette: ThemeId;
  /** Pip's look; "auto" follows the theme. */
  mascot: MascotId | "auto";
  voiceReplies: boolean;
  /** ElevenLabs voice the person picked for Pip; unset uses the app default. */
  voiceId?: string;
  voiceName?: string;
  /** App language; unset means Bulgarian. */
  language?: Language;
  /** Send anonymous usage counts to the admin dashboard. Unset means yes. */
  shareUsage?: boolean;
}

export type Language = "bg" | "en";

/* ---------------- Calendar (productivity schedule) ---------------- */

export type CalendarKind = "class" | "work" | "study" | "workout" | "meal" | "free" | "travel" | "social" | "appointment" | "errand" | "routine" | "other";

/**
 * One block in the person's calendar: a class, a shift, a study session...
 * Dates and times are local wall-clock strings so a weekly timetable stays at
 * 9:00 whatever the time zone. `repeat` makes it weekly on those weekdays
 * (0 = Sunday), starting at `date` and ending at `until` (inclusive) if set.
 */
export interface CalendarItem {
  id: string;
  title: string;
  kind: CalendarKind;
  /** YYYY-MM-DD: the day (or the first day, when repeating). */
  date: string;
  /** HH:MM, 24h. */
  start: string;
  end: string;
  repeat?: number[];
  until?: string;
  location?: string;
  note?: string;
  source: "you" | "pip" | "photo" | "sample";
  /** Dates (YYYY-MM-DD) on which this was ticked off. */
  doneOn?: string[];
  createdAt: number;
}

/** A block Pip read from a photo, before the person accepts it. */
export interface ImportedBlock {
  title: string;
  kind: CalendarKind;
  /** Weekly on these weekdays, or a single date. */
  weekdays?: number[];
  date?: string;
  start: string;
  end: string;
  location?: string;
}

/* ---------------- Conversation ---------------- */

export interface PlanOption {
  id: string;
  name: string;
  blurb: string;
  activities: ActivityTemplate[];
  bufferMinutes: number;
  startAt: number;
}

export type AssistantCard =
  | { type: "schedule"; title: string; occasion: Occasion; eventAt: number; leaveAt: number; travelMinutes: number; activities: ActivityTemplate[]; bufferMinutes: number; startAt: number }
  | { type: "alternatives"; title: string; eventAt: number; leaveAt: number; travelMinutes: number; occasion: Occasion; options: PlanOption[] }
  | { type: "estimate"; label: string; kind: ActivityKind; minutes: number; range: [number, number]; basis: string }
  | { type: "change"; change: ScheduleChange }
  | { type: "risk"; level: RiskLevel; slackMinutes: number; finishAt: number; leaveAt: number; note: string }
  | { type: "confirm-memory"; text: string; category: MemoryCategory; resolved?: "saved" | "dismissed" }
  | { type: "inspiration"; queries: string[] }
  | { type: "import"; summary: string; blocks: ImportedBlock[]; resolved?: "added" | "dismissed"; added?: number }
  /** Bibi asks to see something: opens the camera or the photo picker. */
  | { type: "photo-request"; asked: string; purpose: PhotoPurpose; resolved?: boolean }
  /** Short follow-up phrases the person can tap to say next. */
  | { type: "suggestions"; items: string[] };

/** What a photo is for: "any" lets Bibi work it out from the picture. */
export type PhotoPurpose = "any" | "schedule" | "look";

/** Options for sending Bibi a photo or opening the camera. */
export interface PhotoRequest {
  purpose?: PhotoPurpose;
  /** What Bibi asked to see, shown in the camera and sent with the photo. */
  asked?: string;
  note?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "pip";
  text: string;
  cards?: AssistantCard[];
  at: number;
  via?: "voice" | "text";
  /** Small JPEG thumbnails (data URLs) of images the person sent. */
  images?: string[];
}

/** A finished conversation kept in chat history. */
export interface ChatThread {
  id: string;
  title: string;
  startedAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export type RiskLevel = "calm" | "tight" | "late";

export type MascotState =
  | "idle"
  | "listening"
  | "processing"
  | "speaking"
  | "success"
  | "concern"
  | "error"
  | "sleeping";
