import { BadRequestException, ConflictException, Injectable, NotFoundException, type OnModuleInit } from '@nestjs/common';
import { Prisma, type Option, type QuestionnaireStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { PrismaService } from '../prisma/prisma.service.js';
import { readArchive } from './archive.js';
import { correctOption } from './manifest.js';
import { buildStatisticsReport, type QuestionnaireStatistics, type QuestionCounts } from './statistics-report.js';

@Injectable()
export class QuestionnairesService implements OnModuleInit {
  constructor(private readonly db: PrismaService) {}

  private get uploads() { return resolve(process.env.QUESTION_IMAGE_DIR ?? 'uploads'); }

  async onModuleInit() {
    await mkdir(this.uploads, { recursive: true });
    const directories = await readdir(this.uploads, { withFileTypes: true });
    const idPattern = /^(?:[.]stage-)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
    for (const directory of directories) {
      if (!directory.isDirectory() || !idPattern.test(directory.name)) continue;
      const staged = directory.name.startsWith('.stage-');
      if (staged || !await this.db.questionnaire.findUnique({ where: { id: directory.name }, select: { id: true } })) {
        await rm(join(this.uploads, directory.name), { recursive: true, force: true });
      }
    }
  }

  async importZip(bytes: Buffer) {
    let archive: Awaited<ReturnType<typeof readArchive>>;
    try { archive = await readArchive(bytes); }
    catch (error) { throw new BadRequestException(error instanceof Error ? error.message : '无法读取题库'); }

    const id = randomUUID();
    const stage = join(this.uploads, '.stage-' + id);
    const target = join(this.uploads, id);
    try {
      await mkdir(stage, { recursive: true });
      const filenames = new Map<string, string>();
      for (const [path, image] of archive.images) {
        const filename = (filenames.size + 1) + '.' + image.extension;
        await writeFile(join(stage, filename), image.bytes, { flag: 'wx' });
        filenames.set(path, filename);
      }
      const questions: Prisma.QuestionCreateWithoutQuestionnaireInput[] = [];
      for (const [index, item] of archive.manifest.questions.entries()) {
        questions.push({ position: index + 1, imagePath: filenames.get(item.image)!, correctOption: correctOption(item.answer) });
      }
      return await this.db.$transaction(async tx => {
        const result = await tx.questionnaire.create({ data: {
          id, title: archive.manifest.title, questions: { create: questions },
        } });
        await rename(stage, target);
        return result;
      });
    } catch (error) {
      // A connection can fail after commit. Keep the final directory if the row is durable.
      const persisted = await this.db.questionnaire.findUnique({ where: { id }, select: { id: true } }).catch(() => undefined);
      await rm(stage, { recursive: true, force: true });
      if (persisted === null) await rm(target, { recursive: true, force: true });
      throw error;
    }
  }

  listAdmin() {
    return this.db.questionnaire.findMany({ orderBy: { createdAt: 'desc' }, include: {
      _count: { select: { questions: true } },
      assignments: { select: { userId: true } },
    } });
  }

  private async lock(tx: Prisma.TransactionClient, id: string) {
    const [row] = await tx.$queryRaw<{ status: QuestionnaireStatus }[]>`SELECT status FROM "Questionnaire" WHERE id = ${id} FOR UPDATE`;
    if (!row) throw new NotFoundException('问卷不存在');
    return row;
  }

  async assign(id: string, userIds: string[]) {
    return this.db.$transaction(async tx => {
      await this.lock(tx, id);
      const count = await tx.user.count({ where: { id: { in: userIds }, role: 'TESTER' } });
      if (count !== userIds.length) throw new BadRequestException('分配对象须为有效的测试人员账号');
      await tx.assignment.deleteMany({ where: { questionnaireId: id, userId: { notIn: userIds } } });
      await tx.assignment.createMany({ data: userIds.map(userId => ({ userId, questionnaireId: id })), skipDuplicates: true });
      return { userIds };
    });
  }

  setStatus(id: string, status: 'PUBLISHED' | 'CLOSED') {
    return this.db.$transaction(async tx => {
      const current = await this.lock(tx, id);
      if (current.status === status) return { status };
      if (status === 'PUBLISHED' && await tx.question.count({ where: { questionnaireId: id } }) === 0) {
        throw new ConflictException('问卷中没有题目');
      }
      await tx.questionnaire.update({ where: { id }, data: { status } });
      return { status };
    });
  }

  listAssigned(userId: string) {
    return this.db.questionnaire.findMany({
      where: { assignments: { some: { userId } }, status: { in: ['PUBLISHED', 'CLOSED'] } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, title: true, status: true, _count: { select: { questions: true } },
        submissions: { where: { userId }, select: { submittedAt: true } } },
    });
  }

  async detail(id: string, userId: string) {
    const result = await this.db.assignment.findFirst({
      where: { userId, questionnaireId: id, questionnaire: { status: 'PUBLISHED' } },
      select: { draftAnswers: { select: { questionId: true, selectedOption: true } }, questionnaire: { select: { id: true, title: true,
        questions: { select: { id: true, position: true, correctOption: true }, orderBy: { position: 'asc' } },
      } } },
    });
    if (!result) throw new NotFoundException('问卷不可作答');
    const { questions, ...questionnaire } = result.questionnaire;
    return {
      ...questionnaire,
      questions: questions.map(({ id, position, correctOption }) => ({ id, position, requiredChoices: correctOption.length })),
      draft: Object.fromEntries(result.draftAnswers.map(answer => [answer.questionId, answer.selectedOption])),
    };
  }

  async image(id: string, questionId: string, userId: string) {
    const question = await this.db.question.findFirst({
      where: { id: questionId, questionnaireId: id, questionnaire: { status: 'PUBLISHED', assignments: { some: { userId } } } },
      select: { imagePath: true },
    });
    if (!question) throw new NotFoundException('题图不存在');
    const extension = extname(question.imagePath).toLowerCase();
    try {
      return { bytes: await readFile(join(this.uploads, id, question.imagePath)),
        type: extension === '.png' ? 'image/png' : extension === '.webp' ? 'image/webp' : 'image/jpeg' };
    } catch { throw new NotFoundException('题图不存在'); }
  }

  private async withOpen<T>(id: string, userId: string, action: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.db.$transaction(async tx => {
      const row = await this.lock(tx, id);
      const assignment = await tx.assignment.findUnique({ where: { userId_questionnaireId: { userId, questionnaireId: id } } });
      if (!assignment || row.status !== 'PUBLISHED') throw new NotFoundException('问卷不可作答');
      return action(tx);
    });
  }

  saveAnswer(id: string, userId: string, questionId: string, option: Option | null) {
    return this.withOpen(id, userId, async tx => {
      const question = await tx.question.findFirst({ where: { id: questionId, questionnaireId: id }, select: { correctOption: true } });
      if (!question) {
        throw new NotFoundException('题目不存在');
      }
      if (option && option.length > question.correctOption.length) {
        throw new BadRequestException('所选选项数量超过本题要求');
      }
      if (!option) {
        await tx.draftAnswer.deleteMany({ where: { userId, questionId, questionnaireId: id } });
        return { saved: true };
      }
      await tx.draftAnswer.upsert({
        where: { userId_questionId: { userId, questionId } },
        create: { userId, questionnaireId: id, questionId, selectedOption: option },
        update: { selectedOption: option },
      });
      return { saved: true };
    });
  }

  submit(id: string, userId: string) {
    return this.withOpen(id, userId, async tx => {
      const questions = await tx.question.findMany({ where: { questionnaireId: id }, orderBy: { position: 'asc' }, select: { id: true, position: true, correctOption: true } });
      const answers = await tx.draftAnswer.findMany({ where: { userId, questionnaireId: id }, select: { questionId: true, selectedOption: true } });
      const selections = Object.fromEntries(answers.map(answer => [answer.questionId, answer.selectedOption]));
      const missing = questions.filter(question => selections[question.id]?.length !== question.correctOption.length).map(question => question.position);
      if (!questions.length || missing.length) throw new BadRequestException({ message: '请完成全部题目后提交', missing });
      const submittedAt = new Date();
      const submission = await tx.submission.upsert({
        where: { userId_questionnaireId: { userId, questionnaireId: id } },
        create: { userId, questionnaireId: id, submittedAt }, update: { submittedAt },
      });
      await tx.answer.deleteMany({ where: { submissionId: submission.id } });
      await tx.answer.createMany({ data: questions.map(question => ({ submissionId: submission.id,
        questionnaireId: id, questionId: question.id, selectedOption: selections[question.id] })) });
      await tx.draftAnswer.deleteMany({ where: { userId, questionnaireId: id } });
      return { submittedAt };
    });
  }

  async statistics(id: string) {
    const [questionnaire] = await this.readStatistics([id]);
    return questionnaire;
  }

  async statisticsReport(ids: string[]) {
    return buildStatisticsReport(await this.readStatistics(ids));
  }

  private async readStatistics(ids: string[]) {
    const rows = await this.db.$queryRaw<(Omit<QuestionCounts, 'position'> & { id: string; title: string; position: number | null })[]>`
      SELECT bank.id, bank.title, q.position,
        count(*) FILTER (WHERE a."selectedOption" = q."correctOption" AND assigned."userId" IS NOT NULL)::int AS correct,
        count(*) FILTER (WHERE a."selectedOption" <> q."correctOption" AND assigned."userId" IS NOT NULL)::int AS incorrect
      FROM "Questionnaire" bank
      LEFT JOIN "Question" q ON q."questionnaireId" = bank.id
      LEFT JOIN "Answer" a ON a."questionId" = q.id
      LEFT JOIN "Submission" s ON s.id = a."submissionId"
      LEFT JOIN "Assignment" assigned ON assigned."questionnaireId" = q."questionnaireId" AND assigned."userId" = s."userId"
      WHERE bank.id IN (${Prisma.join(ids)})
      GROUP BY bank.id, bank.title, q.position ORDER BY bank.id, q.position
    `;
    const byId = new Map<string, QuestionnaireStatistics>();
    for (const { id, title, position, correct, incorrect } of rows) {
      let item = byId.get(id);
      if (!item) {
        item = { id, title, rows: [] };
        byId.set(id, item);
      }
      if (position !== null) item.rows.push({ position, correct, incorrect });
    }
    return ids.map(id => {
      const result = byId.get(id);
      if (!result) throw new NotFoundException('问卷不存在');
      return result;
    });
  }
}
