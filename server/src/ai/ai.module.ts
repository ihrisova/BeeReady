import { Global, Module } from '@nestjs/common';
import { ElevenLabsService } from './elevenlabs.service';
import { OpenRouterService } from './openrouter.service';

@Global()
@Module({
  providers: [OpenRouterService, ElevenLabsService],
  exports: [OpenRouterService, ElevenLabsService],
})
export class AiModule {}
