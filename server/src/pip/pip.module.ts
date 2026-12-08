import {
  BadGatewayException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Logger,
  Module,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { ElevenLabsService } from '../ai/elevenlabs.service';
import { OpenRouterService } from '../ai/openrouter.service';
import { UpstreamError } from '../ai/upstream-error';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { RateLimiter } from '../common/rate-limiter';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../common/request-user';
import type { User } from '../users/user.entity';
import { Lang, langName, tl, type AppLang } from '../common/lang';

class ChatMessageDto {
  @IsIn(['user', 'assistant'])
  role: 'user' | 'assistant';

  @IsString()
  @MaxLength(4000)
  content: string;
}

class ChatDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ChatMessageDto)
  messages: ChatMessageDto[];

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  context?: string;
}

const systemPrompt = (lang: AppLang) => [
  "You are Bibi (Биби in Bulgarian), BeeReady's warm, friendly bee assistant.",
  'You help people get ready for events on time: planning routines, pacing themselves, and staying calm.',
  `Always reply in natural, friendly ${langName(lang)}, whatever language the user writes in.`,
  "Reply in 1 to 3 short sentences of plain text. No markdown, no lists, no emoji spam. Write times in 24-hour form (e.g. 19:30).",
  "The context gives the user's local date, time and time zone: use them for anything about the time, never your own clock.",
  'Be encouraging and never stressful or judgemental, even when someone is running late.',
  'You can see photos. When seeing one would genuinely help (checking an outfit, hair or make-up, reading a schedule, invitation or ticket, ideas from what is in their fridge or wardrobe, a packing check),',
  `ask for it in your reply and end the reply with the tag [PHOTO: what to photograph, max 6 ${lang === 'en' ? 'English' : 'Bulgarian'} words]. Use the tag at most once and only when a photo really helps.`,
].join(' ');

const MAX_MESSAGES = 12;

/** Pulls Bibi's optional "[PHOTO: …]" request tag out of a chat reply. */
function splitPhotoTag(raw: string, lang: AppLang): { text: string; askPhoto?: string } {
  const m = raw.match(/\[\s*(?:PHOTO|СНИМКА)\s*:?\s*([^\]]*)\]/i);
  if (!m) return { text: raw.trim() };
  const text = raw.replace(m[0], '').replace(/\s{2,}/g, ' ').trim();
  return { text, askPhoto: m[1].trim().slice(0, 60) || tl(lang, 'снимка', 'a photo') };
}

class AskedDto {
  @IsString()
  @MaxLength(300)
  question: string;

  @IsString()
  @MaxLength(300)
  answer: string;
}

class OnboardingQuestionDto {
  /** Plain-text summary of what the person has already told Pip in onboarding. */
  @IsString()
  @MaxLength(2000)
  profile: string;

  @IsArray()
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => AskedDto)
  asked: AskedDto[];
}

export interface OnboardingQuestion {
  question: string;
  topic: string;
  options: string[];
}

const onboardingPrompt = (lang: AppLang) => [
  "You are Bibi (Биби in Bulgarian), BeeReady's warm bee assistant, getting to know a new user during onboarding.",
  'BeeReady helps people get ready for events on time (planning their getting-ready routine backwards from when they must leave).',
  'Ask ONE short, friendly follow-up question that would most help you plan their getting-ready time or coach them better.',
  'Do not repeat anything already answered or asked. Respect their gender and age: never assume make-up for someone who did not pick it.',
  'Avoid sensitive topics (health, religion, money, relationships status, appearance judgements).',
  'Good topics: coffee or breakfast habits, outfit decisions, commute, what usually makes them late, kids or pets, packing, music while getting ready.',
  `Write everything in natural, friendly ${langName(lang)}.`,
  'Reply with JSON only: {"question": string (max 90 chars), "topic": string (2-3 words, e.g. "Morning coffee"), "options": string[] (3-4 short answers, max 28 chars each)}.',
].join(' ');

/** Defensive parse of the model's JSON. Returns null if it isn't usable. */
function parseQuestion(raw: string): OnboardingQuestion | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const j = JSON.parse(match[0]) as Partial<OnboardingQuestion>;
    const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const question = clean(j.question, 140);
    const topic = clean(j.topic, 40);
    const options = Array.isArray(j.options)
      ? j.options.map((o) => clean(o, 40)).filter(Boolean).slice(0, 4)
      : [];
    if (!question || !topic || options.length < 2) return null;
    return { question, topic, options };
  } catch {
    return null;
  }
}

class PhotoDto {
  /** A JPEG/PNG/WebP data URL (the app downsizes photos before sending). */
  @IsString()
  @MaxLength(5_500_000)
  @Matches(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/)
  image: string;

  /** The person's local date, YYYY-MM-DD, for resolving "tomorrow" or dates without a year. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  today: string;

  @IsInt()
  @Min(0)
  @Max(6)
  weekday: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;

  /** What the photo is for, when the app or Bibi asked for one. "any" lets Bibi work it out. */
  @IsOptional()
  @IsIn(['any', 'schedule', 'look'])
  purpose?: 'any' | 'schedule' | 'look';

  /** What Bibi asked to see, e.g. "тоалета ти за срещата". */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  asked?: string;

  /** The same plain-text context the chat sends (time, live routine, preferences). */
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  context?: string;
}

const CAL_KINDS = [
  'class', 'work', 'study', 'workout', 'meal', 'free', 'travel', 'social', 'appointment', 'errand', 'routine', 'other',
] as const;
type CalKind = (typeof CAL_KINDS)[number];

export interface ReadBlock {
  title: string;
  kind: CalKind;
  weekdays?: number[];
  date?: string;
  start: string;
  end: string;
  location?: string;
}

const photoPrompt = (lang: AppLang) => [
  "You are Bibi (Биби in Bulgarian), BeeReady's warm bee assistant. BeeReady helps people get ready for events on time and calmly.",
  'The user sent you a photo. First work out what it is and what they want, from their note, what you asked for and the picture itself. It could be anything, for example:',
  'an outfit, hair, make-up or nails they want your opinion on; a schedule, timetable, rota or planner page; an invitation, ticket or booking with a date and time;',
  'their fridge or breakfast; a packed bag; their wardrobe; a product; or something else entirely.',
  `Reply like a kind, honest friend in natural ${langName(lang)}: 1 to 3 short sentences of plain text, no markdown, no lists, at most one emoji.`,
  'For looks: be specific and encouraging, mention what works, and give at most one practical, quick tip that fits the occasion and the time they have. Never comment on body shape, weight or skin flaws.',
  'For invitations or tickets: say what and when you found, in 24-hour time.',
  `Also offer up to 3 short follow-up phrases the user could tap to say next to you, in ${lang === 'en' ? 'English' : 'Bulgarian'}, max 40 chars each. When the photo shows an event with a time, one of them should plan it, phrased like "${tl(lang, 'Вечеря в 20:00 утре', 'Dinner at 20:00 tomorrow')}".`,
  '',
  'Only when the photo is a schedule, extract every time block that belongs in their calendar:',
  'For a weekly timetable (columns or rows of weekdays), give each block "weekdays" as English day abbreviations ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun") exactly as the image shows them, and no date.',
  'Merge identical blocks that occur on several days into one block with several weekdays.',
  'For one-off entries with a specific date, give "date" as YYYY-MM-DD (use the provided today to infer the year) and no weekdays.',
  'Times are 24h "HH:MM". If only a start time is shown, assume 60 minutes. If a timetable uses numbered periods with times listed elsewhere, map them to those times.',
  'Pick kind from: ' + CAL_KINDS.join(', ') + '. Lessons/lectures/seminars = class, shifts = work, breaks/lunch = meal, sports/PE/gym = workout.',
  'Keep titles short (max 40 chars), in the language of the image. Leave out teacher names and other details. Put the room or place in "location" when shown.',
  'Ignore anything that is not a scheduled block. If the image is not a schedule, "blocks" is an empty list.',
  '',
  `Reply with JSON only: {"topic": "look" | "schedule" | "event" | "food" | "packing" | "other", "reply": string, "summary": string (schedules only: one short ${lang === 'en' ? 'English' : 'Bulgarian'} sentence on what you found, else ""), "suggestions": string[], "blocks": [{"title": string, "kind": string, "weekdays"?: string[], "date"?: string, "start": "HH:MM", "end": "HH:MM", "location"?: string}]}.`,
].join(' ');

/** A short, honest reason for a failed photo read that the person can act on. */
function photoError(lang: AppLang, err: Error): string {
  const m = err.message.toLowerCase();
  if (/timeout|timed out|aborted/.test(m)) {
    return tl(
      lang,
      'Снимката е много подробна и четенето отне твърде дълго. Опитай пак или снимай по-малка част (например само един ден).',
      'The photo is very detailed and reading it took too long. Try again or photograph a smaller part (for example one day).',
    );
  }
  if (/credit|payment|402|quota/.test(m)) {
    return tl(lang, 'AI връзката на сървъра няма достатъчно кредит в момента.', 'The AI connection on the server is out of credit right now.');
  }
  if (/image|size|too large|dimension/.test(m)) {
    return tl(lang, 'AI моделът не прие тази снимка. Опитай с екранна снимка или по-малка снимка.', 'The AI model did not accept this photo. Try a screenshot or a smaller photo.');
  }
  return tl(lang, 'Биби не успя да прочете снимката. Опитай пак след малко.', 'Bibi could not read the photo. Try again in a moment.');
}

const TOPICS = ['look', 'schedule', 'event', 'food', 'packing', 'other'] as const;
type PhotoTopic = (typeof TOPICS)[number];

/** Defensive parse of Bibi's photo answer: a reply, follow-up chips and any calendar blocks. */
function parsePhoto(raw: string): { topic: PhotoTopic; reply: string; summary: string; suggestions: string[]; blocks: ReadBlock[] } {
  const { summary, blocks } = parseBlocks(raw);
  let j: Record<string, unknown> = {};
  try {
    j = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? '{}') as Record<string, unknown>;
  } catch {
    /* keep defaults */
  }
  const topic = (TOPICS as readonly string[]).includes(j.topic as string) ? (j.topic as PhotoTopic) : blocks.length ? 'schedule' : 'other';
  const reply = typeof j.reply === 'string' ? j.reply.trim().slice(0, 600) : '';
  const suggestions = Array.isArray(j.suggestions)
    ? j.suggestions.filter((s): s is string => typeof s === 'string' && !!s.trim()).map((s) => s.trim().slice(0, 48)).slice(0, 3)
    : [];
  return { topic, reply, summary, suggestions, blocks };
}

const DAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/** Bulgarian day names (по, вт, ср, че, пе, съ, не), in case the model copies them from the image. */
const BG_DAY_PREFIX: [string, number][] = [['пон', 1], ['вт', 2], ['ср', 3], ['чет', 4], ['пет', 5], ['съб', 6], ['нед', 0]];

/** "Mon" / "monday" → 1 (0 = Sunday). Bare numbers are read as 0 = Sunday. */
function dayIndex(v: unknown): number | null {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 0 && v <= 6 ? v : null;
  if (typeof v !== 'string') return null;
  const t = v.trim().toLowerCase();
  const i = DAY_NAMES.indexOf(t.slice(0, 3));
  if (i >= 0) return i;
  const bg = BG_DAY_PREFIX.find(([p]) => t.startsWith(p));
  return bg ? bg[1] : null;
}

const HHMM = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const pad2 = (n: string) => n.padStart(2, '0');

/** Defensive parse of the model's JSON into clean blocks (max 60). */
function parseBlocks(raw: string): { summary: string; blocks: ReadBlock[] } {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return { summary: '', blocks: [] };
  let j: { summary?: unknown; blocks?: unknown };
  try {
    j = JSON.parse(match[0]) as typeof j;
  } catch {
    return { summary: '', blocks: [] };
  }
  const blocks: ReadBlock[] = [];
  for (const b of Array.isArray(j.blocks) ? j.blocks.slice(0, 60) : []) {
    if (!b || typeof b !== 'object') continue;
    const o = b as Record<string, unknown>;
    const title = typeof o.title === 'string' ? o.title.trim().slice(0, 60) : '';
    const time = (v: unknown) => {
      const m = typeof v === 'string' ? v.trim().match(HHMM) : null;
      return m ? `${pad2(m[1])}:${m[2]}` : null;
    };
    const start = time(o.start);
    let end = time(o.end);
    if (!title || !start) continue;
    if (!end || end <= start) {
      const [h, m] = start.split(':').map(Number);
      const t = Math.min(23 * 60 + 59, h * 60 + m + 60);
      end = `${pad2(String(Math.floor(t / 60)))}:${pad2(String(t % 60))}`;
    }
    const kind = (CAL_KINDS as readonly string[]).includes(o.kind as string) ? (o.kind as CalKind) : 'other';
    const weekdays = Array.isArray(o.weekdays)
      ? [...new Set(o.weekdays.map(dayIndex).filter((d): d is number => d !== null))].sort()
      : [];
    const date = typeof o.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : undefined;
    if (!date && !weekdays.length) continue;
    const location = typeof o.location === 'string' && o.location.trim() ? o.location.trim().slice(0, 60) : undefined;
    blocks.push({ title, kind, start, end, ...(date ? { date } : { weekdays }), ...(location ? { location } : {}) });
  }
  const summary = typeof j.summary === 'string' ? j.summary.trim().slice(0, 200) : '';
  return { summary, blocks };
}

@Controller('pip')
export class PipController {
  private readonly logger = new Logger(PipController.name);

  constructor(
    private readonly openrouter: OpenRouterService,
    private readonly eleven: ElevenLabsService,
  ) {}

  /** 20 photo reads per user per hour: vision calls are the expensive ones. */
  private readonly photoLimiter = new RateLimiter(20, 60 * 60 * 1000);

  @Get('status')
  status() {
    return { llm: this.openrouter.isConfigured(), tts: this.eleven.isConfigured() };
  }

  @Post('chat')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async chat(@Body() dto: ChatDto, @Lang() lang: AppLang) {
    if (!this.openrouter.isConfigured()) throw new ServiceUnavailableException({ configured: false });

    const system = dto.context?.trim()
      ? `${systemPrompt(lang)}

Context about the user right now:
${dto.context.trim()}`
      : systemPrompt(lang);
    const history = dto.messages.slice(-MAX_MESSAGES);

    let text: string;
    try {
      text = await this.openrouter.chat({
        messages: [{ role: 'system', content: system }, ...history],
        maxTokens: 200,
      });
    } catch (err) {
      this.logger.warn(`Pip chat failed: ${(err as Error).message}`);
      throw new BadGatewayException(tl(lang, 'Биби не успя да се свърже с езиковия модел', 'Bibi could not reach the language model'));
    }

    // Privacy: chats are never logged, not even as counts.
    return splitPhotoTag(text, lang);
  }

  /** One LLM-written follow-up question for onboarding. 503 when no key, so the app uses its own pool. */
  @Post('onboarding-question')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async onboardingQuestion(@Body() dto: OnboardingQuestionDto, @Lang() lang: AppLang) {
    if (!this.openrouter.isConfigured()) throw new ServiceUnavailableException({ configured: false });
    const asked = dto.asked.length
      ? dto.asked.map((a, i) => `${i + 1}. Q: ${a.question} A: ${a.answer}`).join('\n')
      : 'none yet';
    let raw: string;
    try {
      raw = await this.openrouter.chat({
        messages: [
          { role: 'system', content: onboardingPrompt(lang) },
          {
            role: 'user',
            content: `What they told me so far:\n${dto.profile}\n\nFollow-up questions already asked:\n${asked}`,
          },
        ],
        maxTokens: 220,
        temperature: 0.8,
        json: true,
        timeoutMs: 15_000,
      });
    } catch (err) {
      this.logger.warn(`Onboarding question failed: ${(err as Error).message}`);
      throw new BadGatewayException(tl(lang, 'Биби не успя да се свърже с езиковия модел', 'Bibi could not reach the language model'));
    }
    const q = parseQuestion(raw);
    if (!q) throw new BadGatewayException(tl(lang, 'Биби получи неизползваем въпрос', 'Bibi got an unusable question'));
    return q;
  }

  /**
   * Look at any photo the person sends (an outfit, a timetable, an invitation,
   * the fridge…) and reply to it. Schedules also come back as calendar blocks
   * for the app to offer; nothing is saved here, the person ticks what to add.
   */
  @Post('photo')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async photo(@CurrentUser() user: User, @Body() dto: PhotoDto, @Lang() lang: AppLang) {
    if (!this.openrouter.isConfigured()) throw new ServiceUnavailableException({ configured: false });
    if (!this.photoLimiter.take(user.id)) {
      throw new HttpException(tl(lang, 'Твърде много снимки за кратко. Опитай пак след малко.', 'Too many photos in a short time. Try again in a bit.'), HttpStatus.TOO_MANY_REQUESTS);
    }
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const focus =
      dto.purpose === 'schedule'
        ? 'They want this schedule added to their calendar.'
        : dto.purpose === 'look'
          ? 'They want your honest, kind opinion on how they look.'
          : '';
    const text = [
      `Today is ${days[dto.weekday]} ${dto.today}.`,
      dto.context?.trim() ? `Context: ${dto.context.trim()}` : '',
      dto.asked ? `You asked them for a photo of: "${dto.asked}".` : '',
      focus,
      dto.note ? `The user says: "${dto.note}"` : 'The user sent the photo without a note.',
    ]
      .filter(Boolean)
      .join('\n');
    // A dense weekly timetable means one JSON block per lesson, so allow a long answer and
    // plenty of time, and try once more on a timeout or upstream hiccup before giving up.
    const read = () =>
      this.openrouter.chat({
        model: this.openrouter.visionModel(),
        messages: [
          { role: 'system', content: photoPrompt(lang) },
          {
            role: 'user',
            content: [
              { type: 'text', text },
              { type: 'image_url', image_url: { url: dto.image } },
            ],
          },
        ],
        maxTokens: 8000,
        temperature: 0.1,
        json: true,
        timeoutMs: 100_000,
      });
    let raw: string;
    try {
      raw = await read();
    } catch (first) {
      const status = first instanceof UpstreamError ? first.status : undefined;
      this.logger.warn(`Photo read failed (attempt 1): ${(first as Error).message}`);
      if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) {
        throw new BadGatewayException(photoError(lang, first as Error));
      }
      try {
        raw = await read();
      } catch (second) {
        this.logger.warn(`Photo read failed (attempt 2): ${(second as Error).message}`);
        throw new BadGatewayException(photoError(lang, second as Error));
      }
    }
    // Privacy: photos and what they show are never logged.
    return parsePhoto(raw);
  }
}

@Module({ controllers: [PipController] })
export class PipModule {}
