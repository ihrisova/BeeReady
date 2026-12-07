import { Body, Controller, Module, Post, Req, Res } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import type { Request, Response } from 'express';
import { ElevenLabsService } from '../ai/elevenlabs.service';
import { RateLimiter } from '../common/rate-limiter';

class TtsDto {
  @IsString()
  @MinLength(1)
  @MaxLength(600)
  text: string;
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
      return res.status(429).json({ statusCode: 429, message: 'Too many speech requests' });
    }
    await this.eleven.streamSpeech(res, { text: dto.text });
  }
}

@Module({ controllers: [TtsController] })
export class TtsModule {}
