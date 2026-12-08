import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ActivityEvent } from './activity-event.entity';

/**
 * Anonymous usage counts for the admin dashboard.
 *
 * Privacy rules: an event is only a type and a time. It is never linked to a person and never
 * carries details (no occasions, step counts, chat or photo data). Chats, photos, logins,
 * sign-ups and bug reports are not logged as events at all. The admin API only ever returns
 * totals, so rows saved before this change (which may still have a user id) are never shown.
 */
@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(@InjectRepository(ActivityEvent) private readonly events: Repository<ActivityEvent>) {}

  /** Count one anonymous event. Logging failures never break the calling request. */
  async count(type: string) {
    try {
      await this.events.save(this.events.create({ userId: null, type, meta: null }));
    } catch (err) {
      this.logger.warn(`Failed to count event ${type}: ${(err as Error).message}`);
    }
  }
}
