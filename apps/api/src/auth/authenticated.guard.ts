import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';
import { PUBLIC_ROUTE } from './public.decorator.js';
import type { AuthenticatedAccount } from './user.types.js';

type AuthenticatedRequest = Request & { user?: AuthenticatedAccount; session?: Request['session'] & { user?: AuthenticatedAccount } };

@Injectable()
export class AuthenticatedGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (Reflect.getMetadata(PUBLIC_ROUTE, context.getHandler())) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.session?.user?.id;
    const user = userId ? await this.authService.findActiveAccount(userId) : null;
    if (!user) {
      throw new UnauthorizedException();
    }
    request.user = user;
    return true;
  }
}
