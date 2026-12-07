import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { IsIn, IsObject, IsOptional } from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../common/request-user';
import type { User } from '../users/user.entity';
import { CLIENT_EVENT_TYPES } from './activity-event.entity';
import { EventsService } from './events.service';

class CreateEventDto {
  @IsIn([...CLIENT_EVENT_TYPES])
  type: string;

  @IsOptional()
  @IsObject()
  meta?: Record<string, unknown>;
}

@Controller('events')
@UseGuards(AuthGuard)
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Post()
  @HttpCode(204)
  async create(@CurrentUser() user: User, @Body() dto: CreateEventDto) {
    await this.events.log(user.id, dto.type, dto.meta ?? null);
  }
}
