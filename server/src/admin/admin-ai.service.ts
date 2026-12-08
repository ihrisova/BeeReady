import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ElevenLabsService } from '../ai/elevenlabs.service';
import { OpenRouterService } from '../ai/openrouter.service';
import { UpstreamError } from '../ai/upstream-error';
import { TtlCache } from '../common/ttl-cache';
import { SettingsService } from '../settings/settings.service';
import type {
  ModelsQuery,
  UpdateSettingsDto,
  UseVoiceDto,
  VoicesQuery,
} from './admin-ai.dto';

export interface VoiceItem {
  voiceId: string;
  name: string;
  source: 'mine' | 'library';
  category: string | null;
  description: string | null;
  labels: Record<string, string>;
  previewUrl: string | null;
  publicOwnerId: string | null;
  language: string | null;
}

type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null);

/** Per-token USD price string → USD per 1M tokens (null when unknown / negative). */
function perMillion(v: unknown): number | null {
  const n = typeof v === 'string' || typeof v === 'number' ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 1_000_000 * 10_000) / 10_000;
}

function camel(k: string) {
  return k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}

/** Maps upstream failures to HTTP errors: 503 when unconfigured, else 502 {message}. */
function rethrow(err: unknown): never {
  if (err instanceof HttpException) throw err;
  if (err instanceof UpstreamError) {
    if (err.status === 503) throw new ServiceUnavailableException({ configured: false });
    throw new BadGatewayException({ statusCode: 502, message: err.message });
  }
  throw new BadGatewayException({ statusCode: 502, message: (err as Error).message });
}

/** Local search + label filters (for "mine" and for the keyless library fallback). */
function filterVoices(items: VoiceItem[], q: VoicesQuery) {
  const needle = q.search?.trim().toLowerCase();
  const eq = (a: string | null | undefined, b?: string) => !b || (a ?? '').toLowerCase() === b.toLowerCase();
  return items.filter(
    (v) =>
      (!needle ||
        [v.name, v.description ?? '', ...Object.values(v.labels)].join(' ').toLowerCase().includes(needle)) &&
      eq(v.labels.gender, q.gender) &&
      eq(v.labels.accent, q.accent) &&
      eq(v.language, q.language),
  );
}

@Injectable()
export class AdminAiService {
  private readonly logger = new Logger(AdminAiService.name);
  private readonly libraryCache = new TtlCache<{ items: VoiceItem[]; hasMore: boolean }>(
    10 * 60_000,
    200,
  );

  constructor(
    private readonly config: ConfigService,
    private readonly settings: SettingsService,
    private readonly openrouter: OpenRouterService,
    private readonly eleven: ElevenLabsService,
  ) {}

  // ---------- settings ----------

  async getSettings() {
    const s = await this.settings.getAll();
    return {
      openrouterModel: s['openrouter.model'],
      elevenlabs: {
        voice: s['elevenlabs.voice'],
        modelId: s['elevenlabs.model'],
        tuning: s['elevenlabs.tuning'],
      },
      status: {
        openrouter: this.openrouter.isConfigured(),
        elevenlabs: this.eleven.isConfigured(),
        pinterest: !!this.config.get<string>('PINTEREST_ACCESS_TOKEN'),
      },
    };
  }

  async updateSettings(dto: UpdateSettingsDto) {
    if (dto.openrouterModel !== undefined) {
      await this.settings.set('openrouter.model', dto.openrouterModel);
    }
    const el = dto.elevenlabs;
    if (el?.voice) {
      const current = await this.settings.get('elevenlabs.voice');
      const same = current.voiceId === el.voice.voiceId;
      await this.settings.set('elevenlabs.voice', {
        voiceId: el.voice.voiceId,
        name: el.voice.name || (same ? current.name : el.voice.voiceId),
        previewUrl:
          el.voice.previewUrl !== undefined ? el.voice.previewUrl : same ? current.previewUrl : null,
      });
    }
    if (el?.modelId !== undefined) await this.settings.set('elevenlabs.model', el.modelId);
    if (el?.tuning) {
      const current = await this.settings.get('elevenlabs.tuning');
      const t = el.tuning;
      await this.settings.set('elevenlabs.tuning', {
        stability: t.stability ?? current.stability,
        similarityBoost: t.similarityBoost ?? current.similarityBoost,
        style: t.style ?? current.style,
        speakerBoost: t.speakerBoost ?? current.speakerBoost,
      });
    }
    return this.getSettings();
  }

  // ---------- OpenRouter ----------

  async models(query: ModelsQuery) {
    let all;
    try {
      all = await this.openrouter.listModels();
    } catch (err) {
      rethrow(err);
    }
    const q = query.search?.trim().toLowerCase() ?? '';
    const rank = (id: string) => {
      if (!q) return 2;
      const lid = id.toLowerCase();
      const slug = lid.includes('/') ? lid.slice(lid.indexOf('/') + 1) : lid;
      if (lid === q || slug === q) return 0;
      if (lid.startsWith(q) || slug.startsWith(q)) return 1;
      return 2;
    };
    const filtered = all
      .filter(
        (m) =>
          !q ||
          m.id.toLowerCase().includes(q) ||
          (m.name ?? '').toLowerCase().includes(q) ||
          (m.description ?? '').toLowerCase().includes(q),
      )
      .map((m) => ({ m, r: rank(m.id) }))
      .sort((a, b) => a.r - b.r || (a.m.name ?? a.m.id).localeCompare(b.m.name ?? b.m.id));

    const items = filtered.slice(0, query.limit).map(({ m }) => {
      const promptPrice = perMillion(m.pricing?.prompt);
      const completionPrice = perMillion(m.pricing?.completion);
      const desc = (m.description ?? '').trim();
      return {
        id: m.id,
        name: m.name ?? m.id,
        contextLength: typeof m.context_length === 'number' ? m.context_length : null,
        promptPrice,
        completionPrice,
        description: desc.length > 200 ? `${desc.slice(0, 197)}...` : desc,
        free: m.id.endsWith(':free') || (promptPrice === 0 && completionPrice === 0),
      };
    });
    return { items, total: filtered.length };
  }

  async testModel(model: string) {
    if (!this.openrouter.isConfigured()) throw new ServiceUnavailableException({ configured: false });
    const started = Date.now();
    try {
      const text = await this.openrouter.chat({
        model,
        maxTokens: 60,
        messages: [{ role: 'user', content: 'Say hi as Bibi (Биби), a friendly bee assistant, in one short Bulgarian sentence.' }],
      });
      return { text, ms: Date.now() - started };
    } catch (err) {
      rethrow(err);
    }
  }

  // ---------- ElevenLabs ----------

  private normaliseMine(v: Raw): VoiceItem {
    const labels: Record<string, string> = {};
    if (v.labels && typeof v.labels === 'object') {
      for (const [k, val] of Object.entries(v.labels as Raw)) {
        if (typeof val === 'string' && val) labels[camel(k)] = val;
      }
    }
    return {
      voiceId: String(v.voice_id),
      name: str(v.name) ?? String(v.voice_id),
      source: 'mine',
      category: str(v.category),
      description: str(v.description) ?? labels.description ?? null,
      labels,
      previewUrl: str(v.preview_url),
      publicOwnerId: null,
      language: labels.language ?? str((v.fine_tuning as Raw | undefined)?.language) ?? null,
    };
  }

  private normaliseLibrary(v: Raw): VoiceItem {
    const labels: Record<string, string> = {};
    for (const k of ['gender', 'accent', 'age', 'use_case', 'descriptive', 'locale']) {
      const val = str(v[k]);
      if (val) labels[camel(k)] = val;
    }
    return {
      voiceId: String(v.voice_id),
      name: str(v.name) ?? String(v.voice_id),
      source: 'library',
      category: str(v.category),
      description: str(v.description),
      labels,
      previewUrl: str(v.preview_url),
      publicOwnerId: str(v.public_owner_id),
      language: str(v.language),
    };
  }

  async voices(q: VoicesQuery) {
    try {
      if (q.source === 'mine') {
        const json = await this.eleven.request<{ voices?: Raw[] }>('/v1/voices', {
          requireKey: true,
        });
        const all = filterVoices(
          (json.voices ?? [])
            .filter((v) => typeof v?.voice_id === 'string')
            .map((v) => this.normaliseMine(v)),
          q,
        );
        const start = q.page * q.pageSize;
        return { items: all.slice(start, start + q.pageSize), hasMore: all.length > start + q.pageSize };
      }

      if (!this.eleven.isConfigured()) {
        // Without an API key ElevenLabs only serves the first 3 library voices and rejects
        // search/filters, so fetch those 3 and filter locally. `limited` tells the UI why.
        let base: VoiceItem[] | undefined = this.libraryCache.get('anon')?.items;
        if (!base) {
          const json = await this.eleven.request<{ voices?: Raw[] }>(
            '/v1/shared-voices?page_size=3&page=0',
          );
          base = (json.voices ?? [])
            .filter((v) => typeof v?.voice_id === 'string')
            .map((v) => this.normaliseLibrary(v));
          this.libraryCache.set('anon', { items: base, hasMore: false });
        }
        return {
          items: q.page === 0 ? filterVoices(base, q).slice(0, q.pageSize) : [],
          hasMore: false,
          limited: true,
        };
      }

      const params = new URLSearchParams({ page_size: String(q.pageSize), page: String(q.page) });
      if (q.search?.trim()) params.set('search', q.search.trim());
      if (q.gender) params.set('gender', q.gender);
      if (q.accent) params.set('accent', q.accent);
      if (q.language) params.set('language', q.language);
      const key = params.toString();
      const hit = this.libraryCache.get(key);
      if (hit) return hit;
      const json = await this.eleven.request<{ voices?: Raw[]; has_more?: boolean }>(
        `/v1/shared-voices?${key}`,
      );
      const result = {
        items: (json.voices ?? [])
          .filter((v) => typeof v?.voice_id === 'string')
          .map((v) => this.normaliseLibrary(v)),
        hasMore: !!json.has_more,
      };
      this.libraryCache.set(key, result);
      return result;
    } catch (err) {
      rethrow(err);
    }
  }

  async useVoice(dto: UseVoiceDto) {
    if (!this.eleven.isConfigured()) throw new ServiceUnavailableException({ configured: false });
    let voiceId = dto.voiceId;
    if (dto.source === 'library') {
      if (!dto.publicOwnerId) {
        throw new BadRequestException('publicOwnerId is required for library voices');
      }
      try {
        const added = await this.eleven.request<{ voice_id?: string }>(
          `/v1/voices/add/${encodeURIComponent(dto.publicOwnerId)}/${encodeURIComponent(dto.voiceId)}`,
          { method: 'POST', body: JSON.stringify({ new_name: dto.name }), requireKey: true },
        );
        if (typeof added.voice_id === 'string' && added.voice_id) voiceId = added.voice_id;
      } catch (err) {
        const msg = (err as Error).message.toLowerCase();
        if (err instanceof UpstreamError && /already|exist|duplicate/.test(msg)) {
          this.logger.log(`Library voice ${dto.voiceId} already in account; continuing`);
        } else {
          rethrow(err);
        }
      }
    }
    await this.settings.set('elevenlabs.voice', {
      voiceId,
      name: dto.name,
      previewUrl: dto.previewUrl ?? null,
    });
    return this.getSettings();
  }

  async ttsModels() {
    try {
      const json = await this.eleven.request<Raw[]>('/v1/models', { requireKey: true });
      return (Array.isArray(json) ? json : [])
        .filter((m) => m?.can_do_text_to_speech === true)
        .map((m) => ({
          modelId: String(m.model_id),
          name: str(m.name) ?? String(m.model_id),
          description: str(m.description),
          languages: Array.isArray(m.languages)
            ? (m.languages as Raw[]).map((l) => str(l?.name)).filter((n): n is string => !!n)
            : [],
        }));
    } catch (err) {
      rethrow(err);
    }
  }
}
