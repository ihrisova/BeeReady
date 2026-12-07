import {
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Module,
  Post,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { Repository } from 'typeorm';
import { AuthGuard } from '../auth/auth.guard';
import { RateLimiter } from '../common/rate-limiter';
import { CurrentUser } from '../common/request-user';
import { EventsService } from '../events/events.service';
import type { User } from '../users/user.entity';
import { BUG_SEVERITIES, BugReport, type BugSeverity, toBugDto } from './bug-report.entity';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class CreateBugDto {
  @IsString()
  @Transform(trim)
  @Length(3, 140)
  title: string;

  @IsString()
  @Transform(trim)
  @Length(10, 5000)
  description: string;

  @IsOptional()
  @IsIn([...BUG_SEVERITIES])
  severity?: BugSeverity;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  page?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  userAgent?: string;
}

@Controller('bugs')
@UseGuards(AuthGuard)
export class BugsController {
  private readonly limiter = new RateLimiter(10, 60 * 60 * 1000);

  constructor(
    @InjectRepository(BugReport) private readonly bugs: Repository<BugReport>,
    private readonly events: EventsService,
  ) {}

  @Post()
  async create(@CurrentUser() user: User, @Body() dto: CreateBugDto) {
    if (!this.limiter.take(user.id)) {
      throw new HttpException(
        'You have sent a lot of reports recently. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const bug = await this.bugs.save(
      this.bugs.create({
        userId: user.id,
        title: dto.title,
        description: dto.description,
        severity: dto.severity ?? 'medium',
        page: dto.page ?? '',
        userAgent: dto.userAgent ?? '',
      }),
    );
    await this.events.log(user.id, 'bug_reported', { bugId: bug.id, severity: bug.severity });
    return { bug: toBugDto(bug) };
  }

  @Get('mine')
  async mine(@CurrentUser() user: User) {
    const rows = await this.bugs.find({ where: { userId: user.id }, order: { createdAt: 'DESC' } });
    return rows.map(toBugDto);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([BugReport])],
  controllers: [BugsController],
})
export class BugsModule {}
