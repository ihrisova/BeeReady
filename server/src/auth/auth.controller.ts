import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Patch,
  Post,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import type { CookieOptions, Response } from 'express';
import { CurrentUser } from '../common/request-user';
import { Lang, tl, type AppLang } from '../common/lang';
import { toPublicUser, type User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { AuthGuard, SESSION_COOKIE } from './auth.guard';
import { LoginDto, SignupDto, UpdateMeDto } from './auth.dto';

const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
// Compared against when the email is unknown so response timing does not
// reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('beeready-timing-dummy', 10);

@Controller('auth')
export class AuthController {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.get('NODE_ENV') === 'production',
      path: '/',
    };
  }

  private async setSession(res: Response, user: User) {
    const token = await this.jwt.signAsync({ sub: user.id });
    res.cookie(SESSION_COOKIE, token, { ...this.cookieOptions(), maxAge: SESSION_MS });
  }

  @Post('signup')
  async signup(@Body() dto: SignupDto, @Res({ passthrough: true }) res: Response, @Lang() lang: AppLang) {
    if (await this.users.emailExists(dto.email)) {
      throw new ConflictException(tl(lang, 'Вече има акаунт с този имейл', 'There is already an account with this email'));
    }
    const user = await this.users.create(dto);
    await this.setSession(res, user);
    return { user: toPublicUser(user) };
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response, @Lang() lang: AppLang) {
    const found = await this.users.findByEmailWithPassword(dto.email);
    const ok = await bcrypt.compare(dto.password, found?.passwordHash ?? DUMMY_HASH);
    if (!found || !ok) throw new UnauthorizedException(tl(lang, 'Грешен имейл или парола', 'Wrong email or password'));
    if (found.disabled) throw new ForbiddenException(tl(lang, 'Този акаунт е деактивиран', 'This account has been disabled'));
    const user = (await this.users.findById(found.id))!;
    await this.users.touchLastSeen(user, true);
    await this.setSession(res, user);
    return { user: toPublicUser(user) };
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  @Get('me')
  @UseGuards(AuthGuard)
  async me(@CurrentUser() user: User) {
    await this.users.touchLastSeen(user);
    return { user: toPublicUser(user) };
  }

  /** The person can set or change their gender / age range later (onboarding, profile). */
  @Patch('me')
  @UseGuards(AuthGuard)
  async updateMe(@CurrentUser() user: User, @Body() dto: UpdateMeDto) {
    const updated = await this.users.updateAbout(user.id, dto);
    return { user: toPublicUser(updated) };
  }
}
