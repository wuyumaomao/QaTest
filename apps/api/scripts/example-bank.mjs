import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import sharp from 'sharp';
import yazl from 'yazl';

const questions = [{ image: 'images/01.png', answer: 'B' }, { image: 'images/02.png', answer: 'C' }];
const title = '图形匹配示例';
const folder = new URL('../../../examples/', import.meta.url);
await mkdir(folder, { recursive: true });
async function picture(selected) {
  const colors = ['#30765e', '#335ea8', '#b85739', '#835293'];
  const boxes = colors.map((color, i) => '<g transform="translate(' + (44 + i*143) + ',135)"><rect width="123" height="115" rx="8" fill="#ebf0ec"/><circle cx="61" cy="52" r="24" fill="' + color + '"/><text x="61" y="98" text-anchor="middle">' + 'ABCD'[i] + '</text></g>').join('');
  return sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="280" font-family="sans-serif" font-size="20"><rect width="640" height="280" fill="white"/><circle cx="320" cy="67" r="30" fill="' + colors[selected] + '"/>' + boxes + '</svg>')).png().toBuffer();
}
const pictures = await Promise.all([picture(1), picture(2)]);
for (const extension of ['json', 'xml']) {
  const zip = new yazl.ZipFile();
  const manifest = extension === 'json' ? JSON.stringify({ title, questions }, null, 2) : '<questionnaire><title>' + title + '</title><questions>' + questions.map(item => '<question><image>' + item.image + '</image><answer>' + item.answer + '</answer></question>').join('') + '</questions></questionnaire>';
  zip.addBuffer(Buffer.from(manifest), 'questions.' + extension);
  questions.forEach((question, i) => zip.addBuffer(pictures[i], question.image));
  zip.end();
  await pipeline(zip.outputStream, createWriteStream(new URL('sample-' + extension + '.zip', folder)));
}
