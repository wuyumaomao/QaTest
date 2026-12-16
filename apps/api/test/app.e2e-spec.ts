import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.config.js';
import { AuthService } from '../src/auth/auth.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { randomUUID } from 'node:crypto';

if (!process.env.DATABASE_URL || !new URL(process.env.DATABASE_URL).pathname.endsWith('_test')) {
  throw new Error('API 集成测试需要数据库名以 _test 结尾的独立 DATABASE_URL。');
}

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  let suffix: string;
  let closeSession: () => Promise<void>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    closeSession = configureApp(app);
    await app.init();
    suffix = randomUUID();
    const admin = await app.get(AuthService).createAccount(`admin-${suffix}`, 'testing-password-123', 'ADMIN');
    expect(admin.role).toBe('ADMIN');
  });

  it('authenticates administrator sessions and protects user management', async () => {
    await request(app.getHttpServer()).post('/api/auth/login')
      .send({ username: 'admin-' + suffix, password: 'wrong-password' }).expect(401);
    await request(app.getHttpServer()).post('/api/auth/login')
      .set('Origin', 'https://other.example').send({ username: 'admin-' + suffix, password: 'testing-password-123' }).expect(403);
    const admin = request.agent(app.getHttpServer());
    await admin
      .post('/api/auth/login')
      .send({ username: `admin-${suffix}`, password: 'testing-password-123' })
      .expect(200);
    await admin.get('/api/auth/me').expect(200).expect(({ body }) => {
      expect(body.role).toBe('ADMIN');
      expect(body.passwordHash).toBeUndefined();
    });

    const tester = await admin
      .post('/api/admin/users')
      .send({ username: `tester-${suffix}`, password: 'testing-password-123' })
      .expect(201);
    expect(tester.body.passwordHash).toBeUndefined();

    const testerAgent = request.agent(app.getHttpServer());
    await testerAgent
      .post('/api/auth/login')
      .send({ username: `tester-${suffix}`, password: 'testing-password-123' })
      .expect(200);
    await testerAgent.get('/api/admin/users').expect(403);
    await testerAgent.get('/api/auth/me').expect(200).expect(({ body }) => expect(body.role).toBe('TESTER'));
    await request(app.getHttpServer()).get('/api/admin/users').expect(401);

    await admin
      .post(`/api/admin/users/${tester.body.id}/password`)
      .send({ password: 'another-password-456' })
      .expect(201);
    await testerAgent.get('/api/auth/me').expect(401);
    await testerAgent.post('/api/auth/login')
      .send({ username: 'tester-' + suffix, password: 'another-password-456' }).expect(200);
    await admin.patch('/api/admin/users/' + tester.body.id + '/status').send({ isActive: false }).expect(200);
    await testerAgent.get('/api/auth/me').expect(401);
    await admin.post('/api/auth/logout').expect(204);
    await admin.get('/api/auth/me').expect(401);
  });

  afterEach(async () => {
    if (!app) return;
    try {
      const db = app.get(PrismaService);
      const users = await db.user.findMany({ where: { username: { in: ['admin-' + suffix, 'tester-' + suffix] } }, select: { id: true } });
      await db.$transaction([
        ...users.map(({ id }) => db.session.deleteMany({ where: { sess: { path: ['user', 'id'], equals: id } } })),
        db.user.deleteMany({ where: { id: { in: users.map(user => user.id) } } }),
      ]);
    } finally { await app.close(); await closeSession(); }
  });
});
