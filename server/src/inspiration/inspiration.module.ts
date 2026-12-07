import {
  Body,
  Controller,
  Get,
  HttpCode,
  Injectable,
  Logger,
  Module,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { createHash } from 'node:crypto';
import { OpenRouterService } from '../ai/openrouter.service';
import { upstreamMessage } from '../ai/upstream-error';
import { AuthGuard } from '../auth/auth.guard';
import { TtlCache } from '../common/ttl-cache';
import {
  cleanPhrase,
  IRRELEVANT_KINDS,
  type IdeaInput,
  type IdeaResult,
  monthName,
  ruleIdeas,
  seasonName,
} from './idea-rules';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

// ---------- DTOs ----------

class SearchQuery {
  @IsString()
  @Transform(trim)
  @Length(1, 120)
  q: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 24;
}

class StyleDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  makeupStyle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  hairEffort?: string;
}

class IdeasDto {
  @IsString()
  @Transform(trim)
  @Length(1, 40)
  kind: string;

  @IsOptional()
  @IsString()
  @Transform(trim)
  @MaxLength(100)
  label = '';

  @IsOptional()
  @IsString()
  @Transform(trim)
  @MaxLength(100)
  occasion?: string;

  @IsOptional()
  @IsString()
  @Transform(trim)
  @MaxLength(140)
  eventTitle?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(600)
  minutes?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => StyleDto)
  style?: StyleDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  memories?: string[];
}

// ---------- Pinterest ----------

export interface Pin {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  width: number | null;
  height: number | null;
  dominantColor: string | null;
  link: string;
}

type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Picks the largest image from a Pinterest v5 `media` object, whatever its exact shape. */
function pickImage(media: unknown): { url: string; width: number | null; height: number | null } | null {
  if (!media || typeof media !== 'object') return null;
  const m = media as Raw;
  const candidates: { url: string; width: number | null; height: number | null }[] = [];
  const consider = (v: unknown) => {
    if (v && typeof v === 'object' && typeof (v as Raw).url === 'string') {
      const o = v as Raw;
      candidates.push({ url: o.url as string, width: num(o.width), height: num(o.height) });
    }
  };
  const images = m.images;
  if (Array.isArray(images)) images.forEach(consider);
  else if (images && typeof images === 'object') Object.values(images as Raw).forEach(consider);
  // Video pins / alternative shapes.
  consider(m);
  consider(m.cover_image_url ? { url: m.cover_image_url } : null);
  if (typeof m.image_url === 'string') candidates.push({ url: m.image_url, width: null, height: null });
  const usable = candidates.filter((c) => /^https:\/\//.test(c.url));
  if (!usable.length) return null;
  usable.sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
  return usable[0];
}

function parsePins(json: unknown): Pin[] {
  const items = (json as Raw | null)?.items;
  if (!Array.isArray(items)) return [];
  const pins: Pin[] = [];
  for (const it of items as Raw[]) {
    const id = typeof it?.id === 'string' || typeof it?.id === 'number' ? String(it.id) : '';
    if (!id) continue;
    const img = pickImage(it.media) ?? pickImage({ images: it.images });
    if (!img) continue;
    pins.push({
      id,
      title: str(it.title).slice(0, 300),
      description: str(it.description).slice(0, 500),
      imageUrl: img.url,
      width: img.width,
      height: img.height,
      dominantColor: str(it.dominant_color) || null,
      link: `https://www.pinterest.com/pin/${encodeURIComponent(id)}/`,
    });
  }
  return pins;
}

/**
 * Parses the model's {relevant, queries} JSON. Tolerates code fences and output cut off
 * by max_tokens (keeps every complete query string seen before the cut).
 */
function parseIdeasJson(text: string): { relevant?: unknown; queries?: unknown } | null {
  const start = text.indexOf('{');
  if (start < 0) return null;
  const body = text.slice(start);
  const end = body.lastIndexOf('}');
  if (end >= 0) {
    try {
      return JSON.parse(body.slice(0, end + 1)) as { relevant?: unknown; queries?: unknown };
    } catch {
      // fall through to salvage
    }
  }
  const rel = /"relevant"\s*:\s*(true|false)/.exec(body);
  if (!rel) return null;
  const queries: string[] = [];
  const qi = body.indexOf('"queries"');
  const open = qi >= 0 ? body.indexOf('[', qi) : -1;
  if (open >= 0) {
    const re = /"((?:[^"\\]|\\.)*)"\s*(?=[,\]])/g;
    const tail = body.slice(open + 1);
    for (let m = re.exec(tail); m; m = re.exec(tail)) queries.push(m[1]);
  }
  return { relevant: rel[1] === 'true', queries };
}

// ---------- service ----------

const IDEAS_SYSTEM_PROMPT = [
  'You predict Pinterest search phrases for someone getting ready for an event.',
  'Use the occasion, the time available for this step (for short steps prefer phrases like "5 minute ..." or "quick ..."),',
  'their style and preferences, and the current month/season for outfits.',
  'Each phrase is 2-6 words, written the way people search Pinterest, most relevant first. Return at most 4 queries.',
  'Every phrase must be about THIS step only (e.g. for a skincare step only skincare, never makeup, hair or outfits).',
  'If visual inspiration makes no sense for this step (e.g. waking up, coffee, tidying), set relevant to false and queries to [].',
  'Respond with strict JSON only: {"relevant": boolean, "queries": string[]}.',
].join(' ');

@Injectable()
export class InspirationService {
  private readonly logger = new Logger(InspirationService.name);
  private readonly searchCache = new TtlCache<Pin[]>(60 * 60_000, 200);
  private readonly ideasCache = new TtlCache<IdeaResult>(24 * 60 * 60_000, 1000);

  constructor(
    private readonly config: ConfigService,
    private readonly openrouter: OpenRouterService,
  ) {}

  /** Official Pinterest API v5 partner search only. No scraping, no unofficial endpoints. */
  async search(q: string, limit: number) {
    const query = q.trim();
    const searchUrl = `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(query)}`;
    const token = this.config.get<string>('PINTEREST_ACCESS_TOKEN');
    if (!token) return { configured: false, query, pins: [] as Pin[], searchUrl };

    const cacheKey = `${query.toLowerCase()}|${limit}`;
    const hit = this.searchCache.get(cacheKey);
    if (hit) return { configured: true, query, pins: hit, searchUrl };

    const params = new URLSearchParams({
      term: query,
      country_code: 'US',
      locale: 'en-US',
      limit: String(limit),
    });
    try {
      const res = await fetch(`https://api.pinterest.com/v5/search/partner/pins?${params}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        const error = await upstreamMessage(res);
        this.logger.warn(`Pinterest search ${res.status}: ${error}`);
        return { configured: true, error, query, pins: [] as Pin[], searchUrl };
      }
      const pins = parsePins(await res.json()).slice(0, limit);
      this.searchCache.set(cacheKey, pins);
      return { configured: true, query, pins, searchUrl };
    } catch (err) {
      const error = `Pinterest request failed: ${(err as Error).message}`;
      this.logger.warn(error);
      return { configured: true, error, query, pins: [] as Pin[], searchUrl };
    }
  }

  async ideas(input: IdeaInput): Promise<IdeaResult> {
    const key = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    const hit = this.ideasCache.get(key);
    if (hit) return hit;

    const rules = ruleIdeas(input);
    // Steps that never need visual inspiration skip the LLM entirely.
    if (IRRELEVANT_KINDS.has(input.kind.trim().toLowerCase())) return rules;
    if (this.openrouter.isConfigured()) {
      const llm = await this.llmIdeas(input);
      if (llm) {
        this.ideasCache.set(key, llm);
        return llm;
      }
      // LLM failed: serve rules but retry the LLM again soon.
      this.ideasCache.set(key, rules, 5 * 60_000);
      return rules;
    }
    this.ideasCache.set(key, rules);
    return rules;
  }

  private async llmIdeas(input: IdeaInput): Promise<IdeaResult | null> {
    const now = new Date();
    const payload = {
      step: { kind: input.kind, label: input.label, minutes: input.minutes ?? null },
      occasion: input.occasion ?? null,
      eventTitle: input.eventTitle ?? null,
      style: input.style ?? null,
      preferences: input.memories ?? [],
      month: monthName(now),
      season: seasonName(now),
    };
    try {
      const text = await this.openrouter.chat({
        messages: [
          { role: 'system', content: IDEAS_SYSTEM_PROMPT },
          { role: 'user', content: JSON.stringify(payload) },
        ],
        maxTokens: 300,
        temperature: 0.4,
        timeoutMs: 6_000,
        json: true,
      });
      const parsed = parseIdeasJson(text);
      if (!parsed) return null;
      if (typeof parsed.relevant !== 'boolean' || !Array.isArray(parsed.queries)) return null;
      const queries: string[] = [];
      for (const q of parsed.queries) {
        const p = typeof q === 'string' ? cleanPhrase(q) : null;
        if (p && !queries.includes(p)) queries.push(p);
        if (queries.length === 4) break;
      }
      if (!parsed.relevant) return { queries: [], source: 'llm', relevant: false };
      if (!queries.length) return null;
      return { queries, source: 'llm', relevant: true };
    } catch (err) {
      this.logger.warn(`Idea prediction via LLM failed, using rules: ${(err as Error).message}`);
      return null;
    }
  }
}

// ---------- controller ----------

@Controller('inspiration')
@UseGuards(AuthGuard)
export class InspirationController {
  constructor(private readonly inspiration: InspirationService) {}

  @Get('search')
  search(@Query() query: SearchQuery) {
    return this.inspiration.search(query.q, query.limit);
  }

  @Post('ideas')
  @HttpCode(200)
  ideas(@Body() dto: IdeasDto) {
    return this.inspiration.ideas({
      kind: dto.kind,
      label: dto.label ?? '',
      occasion: dto.occasion || undefined,
      eventTitle: dto.eventTitle || undefined,
      minutes: dto.minutes,
      style: dto.style ? { makeupStyle: dto.style.makeupStyle, hairEffort: dto.style.hairEffort } : undefined,
      memories: dto.memories?.map((m) => m.trim()).filter(Boolean),
    });
  }
}

@Module({
  controllers: [InspirationController],
  providers: [InspirationService],
})
export class InspirationModule {}
