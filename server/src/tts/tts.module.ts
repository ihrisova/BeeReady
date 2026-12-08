import { Body, Controller, Get, Module, Post, Req, Res, UseGuards } from '@nestjs/common';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import type { Request, Response } from 'express';
import { ElevenLabsService } from '../ai/elevenlabs.service';
import { RateLimiter } from '../common/rate-limiter';
import { langOf, tl } from '../common/lang';

class TtsDto {
  @IsString()
  @MinLength(1)
  @MaxLength(600)
  text: string;

  /** A voice the person picked (must be one of GET /voices); otherwise the app default. */
  @IsOptional()
  @Matches(/^[A-Za-z0-9]{8,40}$/)
  voiceId?: string;
}

/** Public ElevenLabs proxy so the API key never reaches the browser. Voice/model/tuning come from settings. */
@Controller('tts')
export class TtsController {
  private readonly limiter = new RateLimiter(60, 60_000);

  constructor(private readonly eleven: ElevenLabsService) {}

  @Post()
  async speak(@Body() dto: TtsDto, @Req() req: Request, @Res() res: Response) {
    if (!this.eleven.isConfigured()) return res.status(204).end();
    if (!this.limiter.take(req.ip ?? 'unknown')) {
      return res.status(429).json({ statusCode: 429, message: tl(langOf(req), 'Твърде много заявки за реч', 'Too many speech requests') });
    }
    await this.eleven.streamSpeech(res, { text: dto.text, voiceId: dto.voiceId, lang: langOf(req) });
  }
}

/** Voices every signed-in person can choose from in Profile (no admin needed). */
@Controller('voices')
export class VoicesController {
  constructor(private readonly eleven: ElevenLabsService) {}

  @Get()
  @UseGuards(AuthGuard)
  async list() {
    if (!this.eleven.isConfigured()) return { configured: false, defaultVoiceId: null, items: [] };
    const [items, defaultVoiceId] = await Promise.all([this.eleven.accountVoices(), this.eleven.resolveVoice()]);
    return { configured: true, defaultVoiceId, items };
  }
}

@Module({ controllers: [TtsController, VoicesController] })
export class TtsModule {}
