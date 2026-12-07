import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminModule } from './admin/admin.module';
import { AiModule } from './ai/ai.module';
import { AuthModule } from './auth/auth.module';
import { BugReport } from './bugs/bug-report.entity';
import { BugsModule } from './bugs/bugs.module';
import { ActivityEvent } from './events/activity-event.entity';
import { HealthController } from './health/health.controller';
import { InspirationModule } from './inspiration/inspiration.module';
import { PipModule } from './pip/pip.module';
import { AppSetting } from './settings/app-setting.entity';
import { SettingsModule } from './settings/settings.service';
import { UserState } from './state/user-state.entity';
import { StateModule } from './state/state.module';
import { TtsModule } from './tts/tts.module';
import { User } from './users/user.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.getOrThrow<string>('DATABASE_URL'),
        entities: [User, UserState, BugReport, ActivityEvent, AppSetting],
        // Dev convenience only. TODO: switch to TypeORM migrations before production.
        synchronize: config.get<string>('NODE_ENV') !== 'production',
      }),
    }),
    SettingsModule,
    AiModule,
    AuthModule,
    StateModule,
    BugsModule,
    PipModule,
    TtsModule,
    InspirationModule,
    AdminModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
