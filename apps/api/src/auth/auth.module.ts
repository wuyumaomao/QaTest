import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AuthenticatedGuard } from './authenticated.guard.js';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthenticatedGuard,
    { provide: APP_GUARD, useExisting: AuthenticatedGuard },
  ],
  exports: [AuthService],
})
export class AuthModule {}
