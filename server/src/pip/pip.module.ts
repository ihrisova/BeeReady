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
import { EventsService } from '../events/events.service';
import type { User } from '../users/user.entity';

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

const SYSTEM_PROMPT = [
  "You are Pip, BeeReady's warm, friendly bee assistant.",
  'You help people get ready for events on time: planning routines, pacing themselves, and staying calm.',
  'Reply in 1 to 3 short sentences of plain text. No markdown, no lists, no emoji spam.',
  'Be encouraging and never stressful or judgemental, even when someone is running late.',
].join(' ');

const MAX_MESSAGES = 12;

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

const ONBOARDING_PROMPT = [
  "You are Pip, BeeReady's warm bee assistant, getting to know a new user during onboarding.",
  'BeeReady helps people get ready for events on time (planning their getting-ready routine backwards from when they must leave).',
  'Ask ONE short, friendly follow-up question that would most help you plan their getting-ready time or coach them better.',
  'Do not repeat anything already answered or asked. Respect their gender and age: never assume make-up for someone who did not pick it.',
  'Avoid sensitive topics (health, religion, money, relationships status, appearance judgements).',
  'Good topics: coffee or breakfast habits, outfit decisions, commute, what usually makes them late, kids or pets, packing, music while getting ready.',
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

class ReadScheduleDto {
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

const READ_SCHEDULE_PROMPT = [
  "You are Pip, BeeReady's calendar assistant. The user sent a photo or screenshot of a schedule:",
  'a school or university timetable, a work rota or shift plan, a class list, a planner page, or similar.',
  'Extract every time block that belongs in their calendar.',
  'For a weekly timetable (columns or rows of weekdays), give each block "weekdays" as English day abbreviations ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun") exactly as the image shows them, and no date.',
  'Merge identical blocks that occur on several days into one block with several weekdays.',
  'For one-off entries with a specific date, give "date" as YYYY-MM-DD (use the provided today to infer the year) and no weekdays.',
  'Times are 24h "HH:MM". If only a start time is shown, assume 60 minutes. If a timetable uses numbered periods with times listed elsewhere, map them to those times.',
  'Pick kind from: ' + CAL_KINDS.join(', ') + '. Lessons/lectures/seminars = class, shifts = work, breaks/lunch = meal, sports/PE/gym = workout.',
  'Keep titles short (max 40 chars), in the language of the image. Put the room or place in "location" when shown.',
  'Ignore anything that is not a scheduled block. If the image is not a schedule, return an empty list.',
  'Reply with JSON only: {"summary": string (one short sentence describing what you found), "blocks": [{"title": string, "kind": string, "weekdays"?: string[], "date"?: string, "start": "HH:MM", "end": "HH:MM", "location"?: string}]}.',
].join(' ');

const DAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** "Mon" / "monday" → 1 (0 = Sunday). Bare numbers are read as 0 = Sunday. */
function dayIndex(v: unknown): number | null {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 0 && v <= 6 ? v : null;
  if (typeof v !== 'string') return null;
  const i = DAY_NAMES.indexOf(v.trim().toLowerCase().slice(0, 3));
  return i >= 0 ? i : null;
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
    private readonly events: EventsService,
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
  async chat(@CurrentUser() user: User, @Body() dto: ChatDto) {
    if (!this.openrouter.isConfigured()) throw new ServiceUnavailableException({ configured: false });

    const system = dto.context?.trim()
      ? `${SYSTEM_PROMPT}

Context about the user right now:
${dto.context.trim()}`
      : SYSTEM_PROMPT;
    const history = dto.messages.slice(-MAX_MESSAGES);

    let text: string;
    try {
      text = await this.openrouter.chat({
        messages: [{ role: 'system', content: system }, ...history],
        maxTokens: 200,
      });
    } catch (err) {
      this.logger.warn(`Pip chat failed: ${(err as Error).message}`);
      throw new BadGatewayException('Pip could not reach the language model');
    }

    await this.events.log(user.id, 'pip_chat', {
      messages: history.length,
      hasContext: !!dto.context,
      replyChars: text.length,
    });
    return { text };
  }

  /** One LLM-written follow-up question for onboarding. 503 when no key, so the app uses its own pool. */
  @Post('onboarding-question')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async onboardingQuestion(@Body() dto: OnboardingQuestionDto) {
    if (!this.openrouter.isConfigured()) throw new ServiceUnavailableException({ configured: false });
    const asked = dto.asked.length
      ? dto.asked.map((a, i) => `${i + 1}. Q: ${a.question} A: ${a.answer}`).join('\n')
      : 'none yet';
    let raw: string;
    try {
      raw = await this.openrouter.chat({
        messages: [
          { role: 'system', content: ONBOARDING_PROMPT },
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
      throw new BadGatewayException('Pip could not reach the language model');
    }
    const q = parseQuestion(raw);
    if (!q) throw new BadGatewayException('Pip got an unusable question back');
    return q;
  }

  /**
   * Read a photo of a timetable / rota and return calendar blocks for the app
   * to offer. Nothing is saved here: the person ticks what to add.
   */
  @Post('read-schedule')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async readSchedule(@CurrentUser() user: User, @Body() dto: ReadScheduleDto) {
    if (!this.openrouter.isConfigured()) throw new ServiceUnavailableException({ configured: false });
    if (!this.photoLimiter.take(user.id)) {
      throw new HttpException('Too many photos for now. Try again in a while.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const text = [
      `Today is ${days[dto.weekday]} ${dto.today}.`,
      dto.note ? `The user says: "${dto.note}"` : '',
      'Extract the schedule from this image.',
    ]
      .filter(Boolean)
      .join(' ');
    let raw: string;
    try {
      raw = await this.openrouter.chat({
        model: this.openrouter.visionModel(),
        messages: [
          { role: 'system', content: READ_SCHEDULE_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text },
              { type: 'image_url', image_url: { url: dto.image } },
            ],
          },
        ],
        maxTokens: 2500,
        temperature: 0.1,
        json: true,
        timeoutMs: 60_000,
      });
    } catch (err) {
      this.logger.warn(`Read schedule failed: ${(err as Error).message}`);
      throw new BadGatewayException('Pip could not read that image');
    }
    const result = parseBlocks(raw);
    await this.events.log(user.id, 'pip_photo', { blocks: result.blocks.length, imageKb: Math.round(dto.image.length / 1365) });
    return result;
  }
}

@Module({ controllers: [PipController] })
export class PipModule {}
