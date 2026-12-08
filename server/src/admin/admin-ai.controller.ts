import { Body, Controller, Get, HttpCode, Post, Put, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { ElevenLabsService } from '../ai/elevenlabs.service';
import { AuthGuard } from '../auth/auth.guard';
import { Roles, RolesGuard } from '../auth/roles.guard';
import {
  ModelsQuery,
  PreviewVoiceDto,
  TestModelDto,
  UpdateSettingsDto,
  UseVoiceDto,
  VoicesQuery,
} from './admin-ai.dto';
import { AdminAiService } from './admin-ai.service';

const DEFAULT_PREVIEW_TEXT = 'Здравей, аз съм Биби. Хайде да се приготвим навреме.';

/** Admin AI / voice configuration. Secret keys are never returned, only whether they are set. */
@Controller('admin')
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class AdminAiController {
  constructor(
    private readonly ai: AdminAiService,
    private readonly eleven: ElevenLabsService,
  ) {}

  @Get('settings')
  getSettings() {
    return this.ai.getSettings();
  }

  @Put('settings')
  updateSettings(@Body() dto: UpdateSettingsDto) {
    return this.ai.updateSettings(dto);
  }

  @Get('ai/models')
  models(@Query() query: ModelsQuery) {
    return this.ai.models(query);
  }

  @Post('ai/test')
  @HttpCode(200)
  test(@Body() dto: TestModelDto) {
    return this.ai.testModel(dto.model);
  }

  // Declared before any parameterised voices route so "models" is not treated as an id.
  @Get('voices/models')
  ttsModels() {
    return this.ai.ttsModels();
  }

  @Get('voices')
  voices(@Query() query: VoicesQuery) {
    return this.ai.voices(query);
  }

  @Post('voices/use')
  @HttpCode(200)
  useVoice(@Body() dto: UseVoiceDto) {
    return this.ai.useVoice(dto);
  }

  @Post('voices/preview')
  async preview(@Body() dto: PreviewVoiceDto, @Res() res: Response) {
    await this.eleven.streamSpeech(res, {
      text: dto.text?.trim() || DEFAULT_PREVIEW_TEXT,
      voiceId: dto.voiceId,
      modelId: dto.modelId,
    });
  }
}
