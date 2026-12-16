import { BadRequestException, Body, Controller, Get, Header, HttpCode, Param, Post, Put, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import { AdministratorPolicy } from '../auth/administrator.policy.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedAccount } from '../auth/user.types.js';
import { maxZipBytes } from './archive.js';
import { distinctOptions, optionSchema, selectionCode } from './answers.js';
import { QuestionnairesService } from './questionnaires.service.js';
import { statisticsCsv } from './statistics-report.js';

const assignmentSchema = z.strictObject({ userIds: z.array(z.string().min(1).max(64)).max(1000).transform(ids => [...new Set(ids)]) });
const statusSchema = z.strictObject({ status: z.enum(['PUBLISHED', 'CLOSED']) });
const answerSchema = z.union([z.strictObject({ option: optionSchema }), z.strictObject({ options: distinctOptions })]);
const reportSchema = z.strictObject({ questionnaireIds: z.array(z.string().min(1).max(64)).min(1)
  .transform(ids => [...new Set(ids)]) });
type ReportRequest = z.infer<typeof reportSchema>;

@Controller('api/admin/questionnaires')
@Can(AdministratorPolicy, 'manage')
export class AdminQuestionnairesController {
  constructor(private readonly service: QuestionnairesService) {}

  @Get()
  list() { return this.service.listAdmin(); }

  @Post('import')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: maxZipBytes, files: 1, parts: 2 } }))
  import(@UploadedFile() file: { buffer: Buffer } | undefined) {
    if (!file?.buffer) throw new BadRequestException('请选择 ZIP 文件');
    return this.service.importZip(file.buffer);
  }

  @Put(':id/assignments')
  assign(@Param('id') id: string, @Body({ schema: assignmentSchema }) body: z.infer<typeof assignmentSchema>) {
    return this.service.assign(id, body.userIds);
  }

  @Put(':id/status')
  status(@Param('id') id: string, @Body({ schema: statusSchema }) body: z.infer<typeof statusSchema>) {
    return this.service.setStatus(id, body.status);
  }

  @Get(':id/statistics')
  statistics(@Param('id') id: string) { return this.service.statistics(id); }

  @Post('statistics/report')
  @HttpCode(200)
  report(@Body({ schema: reportSchema }) body: ReportRequest) {
    return this.service.statisticsReport(body.questionnaireIds);
  }

  @Post('statistics/export')
  @HttpCode(200)
  async export(@Body({ schema: reportSchema }) body: ReportRequest) {
    const report = await this.service.statisticsReport(body.questionnaireIds);
    return new StreamableFile(Buffer.from(statisticsCsv(report), 'utf8'), {
      type: 'text/csv; charset=utf-8', disposition: 'attachment; filename="questionnaire-statistics.csv"',
    });
  }
}

@Controller('api/questionnaires')
@Can(AdministratorPolicy, 'take')
export class AssignedQuestionnairesController {
  constructor(private readonly service: QuestionnairesService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedAccount) { return this.service.listAssigned(user.id); }

  @Get(':id')
  detail(@CurrentUser() user: AuthenticatedAccount, @Param('id') id: string) { return this.service.detail(id, user.id); }

  @Get(':id/questions/:questionId/image')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async image(@CurrentUser() user: AuthenticatedAccount, @Param('id') id: string, @Param('questionId') questionId: string) {
    const image = await this.service.image(id, questionId, user.id);
    return new StreamableFile(image.bytes, { type: image.type });
  }

  @Put(':id/questions/:questionId/answer')
  save(@CurrentUser() user: AuthenticatedAccount, @Param('id') id: string, @Param('questionId') questionId: string,
    @Body({ schema: answerSchema }) body: z.infer<typeof answerSchema>) {
    const option = 'option' in body ? body.option : body.options.length ? selectionCode(body.options) : null;
    return this.service.saveAnswer(id, user.id, questionId, option);
  }

  @Post(':id/submit')
  @HttpCode(200)
  submit(@CurrentUser() user: AuthenticatedAccount, @Param('id') id: string) { return this.service.submit(id, user.id); }
}
