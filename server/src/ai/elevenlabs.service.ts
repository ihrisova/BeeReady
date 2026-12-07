import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response as ExpressResponse } from 'express';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { SettingsService, type TuningSetting } from '../settings/settings.service';
import { UpstreamError, upstreamMessage } from './upstream-error';

const BASE = 'https://api.elevenlabs.io';

@Injectable()
export class ElevenLabsService {
  private readonly logger = new Logger(ElevenLabsService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly settings: SettingsService,
  ) {}

  isConfigured() {
    return !!this.config.get<string>('ELEVENLABS_API_KEY');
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
    opts: { text: string; voiceId?: string; modelId?: string; tuning?: TuningSetting },
  ) {
    const key = this.config.get<string>('ELEVENLABS_API_KEY');
    if (!key) return res.status(503).json({ configured: false });
    const voiceId = opts.voiceId || (await this.settings.get('elevenlabs.voice')).voiceId;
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
