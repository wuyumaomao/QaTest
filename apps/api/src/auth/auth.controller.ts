import { Body, Controller, Get, HttpCode, Post, Res, UnauthorizedException } from '@nestjs/common';
import { z } from 'zod';
import type { Response } from 'express';
import { Public } from './public.decorator.js';
import { Can } from '@nestjs/authorization';
import { CurrentUser } from './current-user.decorator.js';
import { AuthService } from './auth.service.js';
import type { AuthenticatedAccount } from './user.types.js';

const credentialsSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(256),
});

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Public()
  @Can.Anyone()
  @HttpCode(200)
  async login(
    @Body({ schema: credentialsSchema }) credentials: z.infer<typeof credentialsSchema>,
    @Res({ passthrough: true }) response: Response,
  ) {
    const user = await this.authService.verifyCredentials(credentials.username, credentials.password);
    await new Promise<void>((resolve, reject) => {
      response.req.session.regenerate((error) => (error ? reject(error) : resolve()));
    });
    response.req.session.user = user;
    return { user };
  }

  @Post('logout')
  @Public()
  @Can.Anyone()
  @HttpCode(204)
  async logout(@Res({ passthrough: true }) response: Response): Promise<void> {
    response.clearCookie('questionia.sid');
    await new Promise<void>((resolve, reject) => {
      response.req.session.destroy((error) => (error ? reject(error) : resolve()));
    });
  }

  @Get('me')
  @Can.Anyone()
  me(@CurrentUser() user: AuthenticatedAccount) {
    if (!user) {
      throw new UnauthorizedException();
    }
    return user;
  }
}
