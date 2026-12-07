import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ActivityEvent } from './activity-event.entity';

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(@InjectRepository(ActivityEvent) private readonly events: Repository<ActivityEvent>) {}

  /** Logging failures never break the calling request. */
  async log(userId: string | null, type: string, meta?: Record<string, unknown> | null) {
    try {
      await this.events.save(this.events.create({ userId, type, meta: meta ?? null }));
    } catch (err) {
      this.logger.warn(`Failed to log event ${type}: ${(err as Error).message}`);
    }
  }
}
