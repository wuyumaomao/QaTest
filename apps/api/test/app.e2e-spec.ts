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
    await request(app.getHttpServer()).get('/api/health').expect(200).expect({ status: 'ok' });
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

  it.each([
    { length: 1, password: 'x' },
    { length: 257, password: 'x'.repeat(257) },
  ])('creates a tester and accepts login with a $length-character password', async ({ password }) => {
    const admin = request.agent(app.getHttpServer());
    await admin.post('/api/auth/login')
      .send({ username: 'admin-' + suffix, password: 'testing-password-123' }).expect(200);

    const username = 'tester-' + suffix;
    await admin.post('/api/admin/users').send({ username, password: '' }).expect(400);
    await admin.post('/api/admin/users').send({ username, password }).expect(201);
    await request(app.getHttpServer()).post('/api/auth/login').send({ username, password }).expect(200);
  });

  it('only accepts complete pairs and scores them regardless of selection order', async () => {
    const db = app.get(PrismaService);
    const username = 'tester-' + suffix;
    const password = 'testing-password-123';
    const tester = await app.get(AuthService).createAccount(username, password, 'TESTER');
    const bank = await db.questionnaire.create({
      data: {
        title: '四选二测试', status: 'PUBLISHED',
        assignments: { create: { userId: tester.id } },
        questions: { create: { position: 1, imagePath: 'one.png', correctOption: 'AC' } },
      },
      include: { questions: true },
    });
    try {
      const taker = request.agent(app.getHttpServer());
      const admin = request.agent(app.getHttpServer());
      await taker.post('/api/auth/login').send({ username, password }).expect(200);
      await admin.post('/api/auth/login').send({ username: 'admin-' + suffix, password }).expect(200);
      const path = '/api/questionnaires/' + bank.id;
      const questionId = bank.questions[0].id;
      const answerPath = path + '/questions/' + questionId + '/answer';
      const statisticsPath = '/api/admin/questionnaires/' + bank.id + '/statistics';
      await taker.put(answerPath).send({ options: ['A', 'A'] }).expect(400);
      await taker.put(answerPath).send({ options: ['C'] }).expect(200);
      await taker.get(path).expect(200).expect(({ body }) => {
        expect(body.questions).toEqual([{ id: questionId, position: 1, requiredChoices: 2 }]);
        expect(body.draft).toEqual({ [questionId]: 'C' });
      });
      await taker.post(path + '/submit').expect(400).expect(({ body }) => expect(body.missing).toEqual([1]));
      await taker.put(answerPath).send({ options: [] }).expect(200);
      await taker.get(path).expect(200).expect(({ body }) => expect(body.draft).toEqual({}));
      await taker.put(answerPath).send({ options: ['C', 'A'] }).expect(200);
      await taker.post(path + '/submit').expect(200);
      await admin.get(statisticsPath).expect(200).expect(({ body }) => {
        expect(body.rows).toEqual([{ position: 1, correct: 1, incorrect: 0 }]);
      });
      await taker.put(answerPath).send({ options: ['A', 'B'] }).expect(200);
      await taker.post(path + '/submit').expect(200);
      await admin.get(statisticsPath).expect(200).expect(({ body }) => {
        expect(body.rows).toEqual([{ position: 1, correct: 0, incorrect: 1 }]);
      });
    } finally { await db.questionnaire.delete({ where: { id: bank.id } }); }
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
