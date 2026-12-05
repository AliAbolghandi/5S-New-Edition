import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { LoginDto } from './dto/login.dto';
import { AuthService } from './auth.service';
import { SessionAuthGuard } from './session-auth.guard';
import { AllowedOriginGuard } from './allowed-origin.guard';
import { AuthenticatedRequest } from './auth.types';

const SESSION_COOKIE_NAME = '5s.sid';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @UseGuards(AllowedOriginGuard)
  @Post('login')
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.login(body.phoneNumber, body.password);
    response.cookie(SESSION_COOKIE_NAME, result.token, this.authService.cookieOptions());
    return { user: result.user };
  }

  @UseGuards(SessionAuthGuard)
  @Get('me')
  currentUser(@Req() request: AuthenticatedRequest) {
    return { user: request.authUser };
  }

  @UseGuards(AllowedOriginGuard, SessionAuthGuard)
  @Post('logout')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const token = this.readSessionCookie(request.headers.cookie);
    if (token) await this.authService.logout(token);
    response.clearCookie(SESSION_COOKIE_NAME, this.authService.cookieOptions());
    return { success: true };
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
