import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import yazl from 'yazl';
import { readArchive } from './archive.js';
import { maxZipBytes } from './archive.js';

function packageZip(entries: { name: string; data: Buffer | string }[]) {
  const zip = new yazl.ZipFile();
  for (const entry of entries) zip.addBuffer(Buffer.from(entry.data), entry.name);
  zip.end();
  return new Promise<Buffer>((resolveBuffer, reject) => {
    const chunks: Buffer[] = [];
    zip.outputStream.on('data', chunk => chunks.push(Buffer.from(chunk)));
    zip.outputStream.on('end', () => resolveBuffer(Buffer.concat(chunks)));
    zip.outputStream.on('error', reject);
  });
}

describe('題庫 ZIP 匯入', () => {
  it('JSON 与 XML 示例包包含同一套题目', async () => {
    const [json, xml] = await Promise.all(['json', 'xml'].map(async extension => {
      const path = new URL('../../../../examples/sample-' + extension + '.zip', import.meta.url);
      return readArchive(await readFile(path));
    }));
    expect(json.manifest).toEqual(xml.manifest);
    expect(json.images).toEqual(xml.images);
  });

  it('读取 XML 和 PNG，并拒绝缺图、错误文件类型和超限上传', async () => {
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#ffffff' } }).png().toBuffer();
    const base = '<questionnaire><title>測試</title><questions><question><image>images/one.png</image><answer>C</answer></question></questions></questionnaire>';
    const valid = await packageZip([{ name: 'questions.xml', data: base }, { name: 'images/one.png', data: png }]);
    const archive = await readArchive(valid);
    expect(archive.manifest.questions).toEqual([{ image: 'images/one.png', answer: 'C' }]);
    expect(archive.images.get('images/one.png')?.bytes.length).toBeGreaterThan(0);

    await expect(readArchive(await packageZip([{ name: 'questions.xml', data: base }]))).rejects.toThrow('未找到题图');
    await expect(readArchive(await packageZip([{ name: 'questions.xml', data: base }, { name: 'images/one.png', data: '不是图片' }]))).rejects.toThrow('题图格式有误');
    await expect(readArchive(Buffer.alloc(maxZipBytes + 1))).rejects.toThrow();
  });
});
