import { Injectable, UnauthorizedException } from '@nestjs/common';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthenticatedAccount } from './user.types.js';

function deriveKey(
  password: string,
  salt: string,
  length: number,
  options?: { N: number; r: number; p: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, length, options ?? {}, (error, key) =>
      error ? reject(error) : resolve(key as Buffer),
    );
  });
}

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async verifyCredentials(username: string, password: string): Promise<AuthenticatedAccount> {
    const account = await this.prisma.user.findUnique({ where: { username } });
    const hash = account?.passwordHash ??
      'scrypt:16384:8:1:00000000000000000000000000000000:00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000';
    const valid = await this.verifyPassword(password, hash);

    if (!valid || !account || !account.isActive) {
      throw new UnauthorizedException('账号或密码错误');
    }

    return { id: account.id, username: account.username, role: account.role };
  }

  async findActiveAccount(id: string): Promise<AuthenticatedAccount | null> {
    return this.prisma.user.findFirst({
      where: { id, isActive: true },
      select: { id: true, username: true, role: true },
    });
  }

  async createAccount(username: string, password: string, role: 'ADMIN' | 'TESTER') {
    const passwordHash = await this.hashPassword(password);
    return this.prisma.user.create({
      data: { username, passwordHash, role },
      select: { id: true, username: true, role: true, isActive: true, createdAt: true },
    });
  }

  async listAccounts() {
    return this.prisma.user.findMany({
      select: { id: true, username: true, role: true, isActive: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async setAccountActive(id: string, isActive: boolean) {
    return this.prisma.user.update({
      where: { id },
      data: { isActive },
      select: { id: true, username: true, role: true, isActive: true },
    });
  }

  async resetPassword(id: string, password: string) {
    const passwordHash = await this.hashPassword(password);
    await this.prisma.$transaction(async (transaction) => {
      await transaction.user.update({ where: { id }, data: { passwordHash } });
      await transaction.$executeRaw`DELETE FROM \"session\" WHERE sess -> 'user' ->> 'id' = ${id}`;
    });
  }

  private async hashPassword(password: string): Promise<string> {
    const salt = randomBytes(16).toString('hex');
    const derivedKey = await deriveKey(password, salt, 64);
    return `scrypt:16384:8:1:${salt}:${derivedKey.toString('hex')}`;
  }

  private async verifyPassword(password: string, hash: string): Promise<boolean> {
    const [, cost, blockSize, parallelization, salt, storedKey] = hash.split(':');
    if (!salt || !storedKey) {
      return false;
    }

    const expected = Buffer.from(storedKey, 'hex');
    const actual = await deriveKey(password, salt, expected.length, {
      N: Number(cost),
      r: Number(blockSize),
      p: Number(parallelization),
    });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }
}
