import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityEvent } from '../events/activity-event.entity';
import { EventsController } from '../events/events.controller';
import { EventsService } from '../events/events.service';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { RolesGuard } from './roles.guard';

/** Global core module: users, sessions, guards and activity logging. */
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([User, ActivityEvent]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: '30d' },
      }),
    }),
  ],
  controllers: [AuthController, EventsController],
  providers: [UsersService, EventsService, AuthGuard, RolesGuard],
  exports: [UsersService, EventsService, AuthGuard, RolesGuard, JwtModule, TypeOrmModule],
})
export class AuthModule {}
