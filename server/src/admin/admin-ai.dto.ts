import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class VoiceDto {
  @IsString()
  @Transform(trim)
  @Length(1, 100)
  voiceId: string;

  @IsOptional()
  @IsString()
  @Transform(trim)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(1000)
  previewUrl?: string | null;
}

export class TuningDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  stability?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  similarityBoost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  style?: number;

  @IsOptional()
  @IsBoolean()
  speakerBoost?: boolean;
}

export class ElevenLabsSettingsDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => VoiceDto)
  voice?: VoiceDto;

  @IsOptional()
  @IsString()
  @Transform(trim)
  @Length(1, 100)
  modelId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => TuningDto)
  tuning?: TuningDto;
}

export class UpdateSettingsDto {
  @IsOptional()
  @IsString()
  @Transform(trim)
  @Length(1, 200)
  openrouterModel?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => ElevenLabsSettingsDto)
  elevenlabs?: ElevenLabsSettingsDto;
}

export class ModelsQuery {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit = 50;
}

export class TestModelDto {
  @IsString()
  @Transform(trim)
  @Length(1, 200)
  model: string;
}

export class VoicesQuery {
  @IsOptional()
  @IsIn(['mine', 'library'])
  source: 'mine' | 'library' = 'library';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  gender?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  accent?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  language?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  page = 0;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 30;
}

export class UseVoiceDto {
  @IsString()
  @Length(1, 100)
  voiceId: string;

  @IsIn(['mine', 'library'])
  source: 'mine' | 'library';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  publicOwnerId?: string;

  @IsString()
  @Transform(trim)
  @Length(1, 100)
  name: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(1000)
  previewUrl?: string | null;
}

export class PreviewVoiceDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  voiceId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  modelId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 300)
  text?: string;
}
