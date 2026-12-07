import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import type { AuthedRequest } from '../common/request-user';

export const SESSION_COOKIE = 'br_session';

/** Verifies the br_session cookie, loads the user and rejects disabled accounts (401). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly users: UsersService,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token !== 'string' || !token) throw new UnauthorizedException();
    let sub: string | undefined;
    try {
      ({ sub } = await this.jwt.verifyAsync<{ sub: string }>(token));
    } catch {
      throw new UnauthorizedException();
    }
    const user = sub ? await this.users.findById(sub) : null;
    if (!user || user.disabled) throw new UnauthorizedException();
    req.user = user;
    return true;
  }
}
