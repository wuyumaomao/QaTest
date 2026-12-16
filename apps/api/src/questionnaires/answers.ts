import type { Option } from '@prisma/client';
import { z } from 'zod';

export const optionSchema = z.enum(['A', 'B', 'C', 'D']);
type Letter = z.infer<typeof optionSchema>;

export const distinctOptions = z.array(optionSchema).max(2)
  .refine(letters => new Set(letters).size === letters.length, '选项不能重复');

export function selectionCode(letters: readonly Letter[]): Option {
  return [...letters].sort().join('') as Option;
}
