import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response as ExpressResponse } from 'express';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { SettingsService, type TuningSetting } from '../settings/settings.service';
import { UpstreamError, upstreamMessage } from './upstream-error';

const BASE = 'https://api.elevenlabs.io';

/** A voice people can pick for Pip (the voices on the server's ElevenLabs account). */
export interface PublicVoice {
  voiceId: string;
  name: string;
  description: string | null;
  gender: string | null;
  accent: string | null;
  previewUrl: string | null;
}

const VOICES_TTL_MS = 10 * 60_000;
/** Models that accept a language_code (Bulgarian by default, English when the app is in English). */
const LANGUAGE_CODE_MODELS = /^(eleven_turbo_v2_5|eleven_flash_v2_5|eleven_v3)/;

@Injectable()
export class ElevenLabsService {
  private readonly logger = new Logger(ElevenLabsService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly settings: SettingsService,
  ) {}

  private voicesCache: { at: number; items: PublicVoice[] } | null = null;
  /** Whether this key may speak with voices copied from the voice library (free plans may not). */
  private libraryVoicesAllowed: boolean | null = null;

  isConfigured() {
    return !!this.config.get<string>('ELEVENLABS_API_KEY');
  }

  /** The account's voices (premade + added), cached for 10 minutes. Empty when not configured. */
  async accountVoices(): Promise<PublicVoice[]> {
    if (!this.isConfigured()) return [];
    if (this.voicesCache && Date.now() - this.voicesCache.at < VOICES_TTL_MS) return this.voicesCache.items;
    type Raw = Record<string, unknown>;
    const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    try {
      const json = await this.request<{ voices?: Raw[] }>('/v1/voices', { requireKey: true });
      const raw = (json.voices ?? []).filter((v) => typeof v?.voice_id === 'string');
      const library = raw.filter((v) => v.category === 'professional');
      if (library.length && this.libraryVoicesAllowed === null) {
        this.libraryVoicesAllowed = await this.canSpeakWith(String(library[0].voice_id));
      }
      const items = raw
        .filter((v) => v.category !== 'professional' || this.libraryVoicesAllowed)
        .map((v) => {
          const labels = (v.labels && typeof v.labels === 'object' ? v.labels : {}) as Raw;
          const fullName = str(v.name) ?? String(v.voice_id);
          // Premade names look like "Sarah - Mature, Reassuring"; keep the name, use the rest as a description.
          const [name, ...rest] = fullName.split(/\s+[-–]\s+/);
          return {
            voiceId: String(v.voice_id),
            name: name.trim(),
            description: rest.join(' – ') || str(labels.description) || str(v.description),
            gender: str(labels.gender),
            accent: str(labels.accent),
            previewUrl: str(v.preview_url),
          } satisfies PublicVoice;
        });
      this.voicesCache = { at: Date.now(), items };
      return items;
    } catch (err) {
      this.logger.warn(`Could not list voices: ${(err as Error).message}`);
      return this.voicesCache?.items ?? [];
    }
  }

  /**
   * One tiny request to see if a library voice works with this key. Free ElevenLabs plans
   * answer "Free users cannot use library voices via the API"; then those voices are hidden.
   */
  private async canSpeakWith(voiceId: string): Promise<boolean> {
    const key = this.config.get<string>('ELEVENLABS_API_KEY');
    if (!key) return false;
    try {
      const res = await fetch(`${BASE}/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
        method: 'POST',
        headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
        body: JSON.stringify({ text: 'Да.', model_id: 'eleven_flash_v2_5' }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return true;
      const message = await upstreamMessage(res);
      this.logger.log(`Library voices unavailable for this key: ${message}`);
      return false;
    } catch {
      return true; // network hiccup: don't hide voices on a guess
    }
  }

  /**
   * The voice to speak with: the person's pick if it is one of the account's voices, else the
   * admin's setting, else (when that voice is not on the account) the first available voice.
   */
  async resolveVoice(requested?: string): Promise<string> {
    const configured = (await this.settings.get('elevenlabs.voice')).voiceId;
    const voices = await this.accountVoices();
    if (!voices.length) return configured;
    if (requested && voices.some((v) => v.voiceId === requested)) return requested;
    if (voices.some((v) => v.voiceId === configured)) return configured;
    // Library voices added by the admin are on the account too, so this only triggers for a stale id.
    return voices.find((v) => v.gender === 'female')?.voiceId ?? voices[0].voiceId;
  }

  /** JSON request to the ElevenLabs API. The key is sent when configured (or required). */
  async request<T>(path: string, init: RequestInit & { requireKey?: boolean } = {}): Promise<T> {
    const key = this.config.get<string>('ELEVENLABS_API_KEY');
    if (init.requireKey && !key) throw new UpstreamError('ElevenLabs is not configured', 503);
    let res: Response;
    try {
      res = await fetch(`${BASE}${path}`, {
        ...init,
        headers: {
          Accept: 'application/json',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...(key ? { 'xi-api-key': key } : {}),
          ...(init.headers as Record<string, string> | undefined),
        },
        signal: init.signal ?? AbortSignal.timeout(20_000),
      });
    } catch (err) {
      throw new UpstreamError(`ElevenLabs request failed: ${(err as Error).message}`);
    }
    if (!res.ok) throw new UpstreamError(await upstreamMessage(res), res.status);
    return (await res.json()) as T;
  }

  /**
   * Streams speech for `text` into an Express response as audio/mpeg. Voice, model and
   * tuning default to the current settings. Writes a 502 JSON body on upstream failure.
   */
  async streamSpeech(
    res: ExpressResponse,
    opts: { text: string; voiceId?: string; modelId?: string; tuning?: TuningSetting; lang?: 'bg' | 'en' },
  ) {
    const key = this.config.get<string>('ELEVENLABS_API_KEY');
    if (!key) return res.status(503).json({ configured: false });
    const voiceId = await this.resolveVoice(opts.voiceId);
    const modelId = opts.modelId || (await this.settings.get('elevenlabs.model'));
    const t = opts.tuning ?? (await this.settings.get('elevenlabs.tuning'));
    try {
      const upstream = await fetch(
        `${BASE}/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream`,
        {
          method: 'POST',
          headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
          body: JSON.stringify({
            text: opts.text,
            model_id: modelId,
            ...(LANGUAGE_CODE_MODELS.test(modelId) ? { language_code: opts.lang ?? 'bg' } : {}),
            voice_settings: {
              stability: t.stability,
              similarity_boost: t.similarityBoost,
              style: t.style,
              use_speaker_boost: t.speakerBoost,
            },
          }),
          signal: AbortSignal.timeout(30_000),
        },
      );
      if (!upstream.ok || !upstream.body) {
        const message = await upstreamMessage(upstream);
        this.logger.warn(`ElevenLabs ${upstream.status}: ${message}`);
        return res.status(502).json({ statusCode: 502, message: `Speech service failed: ${message}` });
      }
      res.status(200);
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'no-store');
      const stream = Readable.fromWeb(upstream.body as unknown as WebReadableStream);
      stream.on('error', (err) => {
        this.logger.warn(`TTS stream error: ${err.message}`);
        res.destroy(err);
      });
      stream.pipe(res);
    } catch (err) {
      this.logger.warn(`ElevenLabs request failed: ${(err as Error).message}`);
      if (!res.headersSent) res.status(502).json({ statusCode: 502, message: 'Speech service failed' });
    }
  }
}
