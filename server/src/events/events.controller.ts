import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { IsIn } from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import { CLIENT_EVENT_TYPES } from './activity-event.entity';
import { EventsService } from './events.service';

class CreateEventDto {
  @IsIn([...CLIENT_EVENT_TYPES])
  type: string;
}

/** Signed-in only (to stop spam), but the event is stored without the person or any details. */
@Controller('events')
@UseGuards(AuthGuard)
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Post()
  @HttpCode(204)
  async create(@Body() dto: CreateEventDto) {
    await this.events.count(dto.type);
  }
}
