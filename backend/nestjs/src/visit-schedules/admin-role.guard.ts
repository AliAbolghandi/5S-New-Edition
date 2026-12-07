import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { AuthenticatedRequest } from '../auth/auth.types';

@Injectable()
export class AdminRoleGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (request.authUser?.roleCode !== 'ADMIN') {
      throw new ForbiddenException('دسترسی فقط برای مدیر سیستم مجاز است.');
    }
    return true;
  }
}
