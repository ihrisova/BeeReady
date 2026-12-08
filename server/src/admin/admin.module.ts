import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthGuard } from '../auth/auth.guard';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { CurrentUser } from '../common/request-user';
import type { User } from '../users/user.entity';
import {
  ListBugsQuery,
  ListUsersQuery,
  UpdateBugDto,
  UpdateUserDto,
  UsageQuery,
} from './admin.dto';
import { AdminAiController } from './admin-ai.controller';
import { AdminAiService } from './admin-ai.service';
import { ADMIN_ENTITIES, AdminService } from './admin.service';

@Controller('admin')
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  @Get('users')
  listUsers(@Query() query: ListUsersQuery) {
    return this.admin.listUsers(query);
  }

  @Get('users/:id')
  userDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.userDetail(id);
  }

  @Patch('users/:id')
  updateUser(
    @CurrentUser() actor: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.admin.updateUser(actor, id, dto);
  }

  @Delete('users/:id')
  @HttpCode(204)
  async deleteUser(@CurrentUser() actor: User, @Param('id', ParseUUIDPipe) id: string) {
    await this.admin.deleteUser(actor, id);
  }

  @Get('bugs')
  listBugs(@Query() query: ListBugsQuery) {
    return this.admin.listBugs(query);
  }

  @Patch('bugs/:id')
  updateBug(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBugDto) {
    return this.admin.updateBug(id, dto);
  }

  @Delete('bugs/:id')
  @HttpCode(204)
  async deleteBug(@Param('id', ParseUUIDPipe) id: string) {
    await this.admin.deleteBug(id);
  }

  /** Anonymous daily totals. There is deliberately no per-person activity feed. */
  @Get('usage')
  usage(@Query() query: UsageQuery) {
    return this.admin.usage(query);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature(ADMIN_ENTITIES)],
  controllers: [AdminController, AdminAiController],
  providers: [AdminService, AdminAiService],
})
export class AdminModule {}
