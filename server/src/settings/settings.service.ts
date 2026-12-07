import { Global, Injectable, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppSetting } from './app-setting.entity';

export interface VoiceSetting {
  voiceId: string;
  name: string;
  previewUrl: string | null;
}

export interface TuningSetting {
  stability: number;
  similarityBoost: number;
  style: number;
  speakerBoost: boolean;
}

export interface SettingsMap {
  'openrouter.model': string;
  'elevenlabs.voice': VoiceSetting;
  'elevenlabs.model': string;
  'elevenlabs.tuning': TuningSetting;
}
export type SettingKey = keyof SettingsMap;

const CACHE_MS = 30_000;

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);

@Injectable()
export class SettingsService {
  private cache: { rows: Map<string, unknown>; at: number } | null = null;

  constructor(
    @InjectRepository(AppSetting) private readonly repo: Repository<AppSetting>,
    private readonly config: ConfigService,
  ) {}

  defaults(): SettingsMap {
    return {
      'openrouter.model': this.config.get<string>('OPENROUTER_MODEL') || 'anthropic/claude-haiku-5.5',
      'elevenlabs.voice': {
        voiceId: this.config.get<string>('ELEVENLABS_VOICE_ID') || '21m00Tcm4TlvDq8kAjBY',
        name: 'Rachel',
        previewUrl: null,
      },
      'elevenlabs.model': this.config.get<string>('ELEVENLABS_MODEL_ID') || 'eleven_turbo_v2_5',
      'elevenlabs.tuning': { stability: 0.45, similarityBoost: 0.8, style: 0.25, speakerBoost: true },
    };
  }

  private async rows() {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.rows;
    const rows = new Map<string, unknown>();
    try {
      for (const r of await this.repo.find()) rows.set(r.key, r.value);
    } catch {
      // DB hiccup: fall back to defaults rather than failing chat/TTS.
    }
    this.cache = { rows, at: Date.now() };
    return rows;
  }

  /** Stored value merged over the default, so a partial or stale row never breaks callers. */
  async get<K extends SettingKey>(key: K): Promise<SettingsMap[K]> {
    const def = this.defaults()[key];
    const stored = (await this.rows()).get(key);
    if (stored === undefined || stored === null) return def;
    if (isObj(def)) {
      return (isObj(stored) ? { ...(def as object), ...stored } : def) as SettingsMap[K];
    }
    return (typeof stored === typeof def && stored !== '' ? stored : def) as SettingsMap[K];
  }

  async getAll(): Promise<SettingsMap> {
    return {
      'openrouter.model': await this.get('openrouter.model'),
      'elevenlabs.voice': await this.get('elevenlabs.voice'),
      'elevenlabs.model': await this.get('elevenlabs.model'),
      'elevenlabs.tuning': await this.get('elevenlabs.tuning'),
    };
  }

  async set<K extends SettingKey>(key: K, value: SettingsMap[K]) {
    await this.repo.save(this.repo.create({ key, value }));
    this.cache = null;
  }
}

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([AppSetting])],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
