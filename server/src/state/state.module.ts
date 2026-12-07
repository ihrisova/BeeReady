import { Body, Controller, Get, Module, Put, UseGuards } from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { IsObject } from 'class-validator';
import { Repository } from 'typeorm';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../common/request-user';
import type { User } from '../users/user.entity';
import { UserState } from './user-state.entity';

class PutStateDto {
  @IsObject()
  data: Record<string, unknown>;
}

/** Whole-blob sync of the frontend's persisted app state (last write wins). */
@Controller('me/state')
@UseGuards(AuthGuard)
export class StateController {
  constructor(@InjectRepository(UserState) private readonly states: Repository<UserState>) {}

  @Get()
  async get(@CurrentUser() user: User) {
    const row = await this.states.findOne({ where: { userId: user.id } });
    return { data: row?.data ?? null, updatedAt: row?.updatedAt ?? null };
  }

  @Put()
  async put(@CurrentUser() user: User, @Body() dto: PutStateDto) {
    const saved = await this.states.save(this.states.create({ userId: user.id, data: dto.data }));
    return { updatedAt: saved.updatedAt };
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([UserState])],
  controllers: [StateController],
})
export class StateModule {}
