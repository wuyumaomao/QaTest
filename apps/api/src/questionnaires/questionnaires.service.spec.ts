import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PrismaService } from '../prisma/prisma.service.js';
import { QuestionnairesService } from './questionnaires.service.js';

it('清理数据库提交失败留下的题图和临时目录', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'questionia-import-'));
  const previous = process.env.QUESTION_IMAGE_DIR;
  process.env.QUESTION_IMAGE_DIR = directory;
  const database = {
    questionnaire: { findUnique: vi.fn().mockResolvedValue(null) },
    $transaction: async (operation: (tx: unknown) => Promise<unknown>) => {
      await operation({ questionnaire: { create: vi.fn().mockResolvedValue({}) } });
      expect(await readdir(directory)).toHaveLength(1);
      throw new Error('数据库提交失败');
    },
  };
  try {
    const zip = await readFile(new URL('../../../../examples/sample-json.zip', import.meta.url));
    const service = new QuestionnairesService(database as unknown as PrismaService);
    await expect(service.importZip(zip)).rejects.toThrow('数据库提交失败');
    expect(await readdir(directory)).toEqual([]);
  } finally {
    if (previous === undefined) delete process.env.QUESTION_IMAGE_DIR;
    else process.env.QUESTION_IMAGE_DIR = previous;
    await rm(directory, { recursive: true, force: true });
  }
});
