import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TtlCache } from '../common/ttl-cache';
import { SettingsService } from '../settings/settings.service';
import { UpstreamError, upstreamMessage } from './upstream-error';

export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  /** Plain text, or text + image parts for vision models. */
  content: string | ContentPart[];
}

export interface OpenRouterModel {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  pricing?: { prompt?: string; completion?: string };
}

@Injectable()
export class OpenRouterService {
  private readonly modelsCache = new TtlCache<OpenRouterModel[]>(10 * 60_000, 1);

  constructor(
    private readonly config: ConfigService,
    private readonly settings: SettingsService,
  ) {}

  isConfigured() {
    return !!this.config.get<string>('OPENROUTER_API_KEY');
  }

  currentModel() {
    return this.settings.get('openrouter.model');
  }

  /** Model used for reading images; must accept image input. */
  visionModel() {
    return this.config.get<string>('OPENROUTER_VISION_MODEL') || 'anthropic/claude-haiku-5.5';
  }

  /** Chat completion. Throws UpstreamError on any failure (including timeouts). */
  async chat(opts: {
    messages: ChatMessage[];
    model?: string;
    maxTokens?: number;
    temperature?: number;
    timeoutMs?: number;
    json?: boolean;
  }): Promise<string> {
    const apiKey = this.config.get<string>('OPENROUTER_API_KEY');
    if (!apiKey) throw new UpstreamError('OpenRouter is not configured', 503);
    let res: Response;
    try {
      res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'http://localhost:3000',
          'X-Title': 'BeeReady',
        },
        body: JSON.stringify({
          model: opts.model || (await this.currentModel()),
          max_tokens: opts.maxTokens ?? 200,
          ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
          ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
          messages: opts.messages,
        }),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
      });
    } catch (err) {
      throw new UpstreamError(`OpenRouter request failed: ${(err as Error).message}`);
    }
    if (!res.ok) throw new UpstreamError(await upstreamMessage(res), res.status);
    const json = (await res.json().catch(() => ({}))) as {
      choices?: { message?: { content?: string } }[];
      error?: { message?: string };
    };
    if (json.error?.message) throw new UpstreamError(json.error.message);
    const text = json.choices?.[0]?.message?.content?.trim() ?? '';
    if (!text) throw new UpstreamError('Empty reply from the language model');
    return text;
  }

  /** Public model catalogue (no key needed), cached for 10 minutes. */
  async listModels(): Promise<OpenRouterModel[]> {
    const hit = this.modelsCache.get('all');
    if (hit) return hit;
    let res: Response;
    try {
      res = await fetch('https://openrouter.ai/api/v1/models', {
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      throw new UpstreamError(`OpenRouter request failed: ${(err as Error).message}`);
    }
    if (!res.ok) throw new UpstreamError(await upstreamMessage(res), res.status);
    const json = (await res.json()) as { data?: OpenRouterModel[] };
    const models = Array.isArray(json.data) ? json.data.filter((m) => typeof m?.id === 'string') : [];
    this.modelsCache.set('all', models);
    return models;
  }
}
