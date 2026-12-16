import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { Can } from '@nestjs/authorization';
import { AdministratorPolicy } from '../auth/administrator.policy.js';
import { AuthService } from '../auth/auth.service.js';

const createAccountSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(12).max(256),
});
const resetPasswordSchema = z.object({ password: z.string().min(12).max(256) });
const updateStatusSchema = z.object({ isActive: z.boolean() });

@Controller('api/admin/users')
export class UsersController {
  constructor(private readonly authService: AuthService) {}

  @Get()
  @Can(AdministratorPolicy, 'manage')
  list() {
    return this.authService.listAccounts();
  }

  @Post()
  @Can(AdministratorPolicy, 'manage')
  create(@Body({ schema: createAccountSchema }) body: z.infer<typeof createAccountSchema>) {
    return this.authService.createAccount(body.username, body.password, 'TESTER');
  }

  @Patch(':id/status')
  @Can(AdministratorPolicy, 'manage')
  updateStatus(
    @Param('id', { schema: z.string().min(1) }) id: string,
    @Body({ schema: updateStatusSchema }) body: z.infer<typeof updateStatusSchema>,
  ) {
    return this.authService.setAccountActive(id, body.isActive);
  }

  @Post(':id/password')
  @Can(AdministratorPolicy, 'manage')
  resetPassword(
    @Param('id', { schema: z.string().min(1) }) id: string,
    @Body({ schema: resetPasswordSchema }) body: z.infer<typeof resetPasswordSchema>,
  ) {
    return this.authService.resetPassword(id, body.password);
  }
}
