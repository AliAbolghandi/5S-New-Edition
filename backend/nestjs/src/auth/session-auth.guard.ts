import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthenticatedRequest } from './auth.types';

const SESSION_COOKIE_NAME = '5s.sid';

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.readSessionCookie(request.headers.cookie);

    if (!token) throw new UnauthorizedException('نشست معتبر نیست؛ دوباره وارد شوید.');

    const user = await this.authService.findUserBySessionToken(token);
    if (!user) throw new UnauthorizedException('نشست معتبر نیست؛ دوباره وارد شوید.');

    request.authUser = user;
    return true;
  }

  private readSessionCookie(header?: string): string | null {
    if (!header) return null;
    for (const part of header.split(';')) {
      const separator = part.indexOf('=');
      if (separator < 0 || part.slice(0, separator).trim() !== SESSION_COOKIE_NAME) continue;
      try {
        return decodeURIComponent(part.slice(separator + 1).trim());
      } catch {
        return null;
      }
    }
    return null;
  }
}
