import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthService } from './auth/auth.service.js';

@Module({ imports: [PrismaModule], providers: [AuthService] })
class CreateAdminModule {}

const username = process.env.QUESTIONIA_ADMIN_USERNAME?.trim();
const password = process.env.QUESTIONIA_ADMIN_PASSWORD;
if (!username || username.length > 100 || !password || password.length < 12 || password.length > 256) {
  console.error('请设置 QUESTIONIA_ADMIN_USERNAME 和至少 12 个字符的 QUESTIONIA_ADMIN_PASSWORD。');
  process.exitCode = 1;
} else {
  const app = await NestFactory.createApplicationContext(CreateAdminModule, { logger: ['error'] });
  try {
    await app.get(AuthService).createAccount(username, password, 'ADMIN');
    console.log('管理员账号已创建。');
  } finally { await app.close(); }
}
