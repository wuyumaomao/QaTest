import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { z } from 'zod';

export const options = ['A', 'B', 'C', 'D'] as const;
export const imagePath = /^images\/(?:[\p{L}\p{N}_ -]+\/)*[\p{L}\p{N}_. -]+\.(?:png|jpe?g|webp)$/iu;
const manifestSchema = z.strictObject({
  title: z.string().trim().min(1).max(120),
  questions: z.array(z.strictObject({
    image: z.string().max(240).regex(imagePath).refine(path => !path.split('/').some(part => part === '..' || part === '.'), '图片路径不能包含相对目录'),
    answer: z.enum(options),
  })).min(1).max(250),
});
export type Manifest = z.infer<typeof manifestSchema>;

export function parseManifest(name: string, content: string): Manifest {
  let value: unknown;
  try {
    if (name === 'questions.json') {
      value = JSON.parse(content.replace(/^\uFEFF/, ''));
    } else {
      if (/<!\s*(DOCTYPE|ENTITY)/i.test(content) || XMLValidator.validate(content) !== true) {
        throw new Error('Invalid XML');
      }
      const parser = new XMLParser({ parseTagValue: false, isArray: (_, path) => path === 'questionnaire.questions.question' });
      const root = parser.parse(content).questionnaire;
      value = { title: root?.title, questions: root?.questions?.question };
    }
  } catch {
    throw new Error('题库清单格式有误，请检查 ' + name);
  }
  const parsed = manifestSchema.safeParse(value);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.join('.') || '清单';
    throw new Error('请检查题库字段 ' + field + '，每题需要包内图片路径和 A、B、C、D 之一作为答案');
  }
  return parsed.data;
}
