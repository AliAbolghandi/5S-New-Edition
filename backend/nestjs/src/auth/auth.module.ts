import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SessionAuthGuard } from './session-auth.guard';
import { AllowedOriginGuard } from './allowed-origin.guard';

@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionAuthGuard, AllowedOriginGuard],
  exports: [AuthService, SessionAuthGuard, AllowedOriginGuard],
})
export class AuthModule {}
