import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedAccount } from './user.types.js';

type AuthenticatedRequest = Request & { user?: AuthenticatedAccount };

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedAccount | undefined =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
