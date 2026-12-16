import yauzl, { type Entry, type ZipFile } from 'yauzl';
import sharp from 'sharp';
import { imagePath, parseManifest } from './manifest.js';

export const maxZipBytes = 32 * 1024 * 1024;
const maxExpanded = 100 * 1024 * 1024;
const maxImage = 12 * 1024 * 1024;
const manifests = new Set(['questions.json', 'questions.xml']);
const formats: Record<string, string> = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', webp: 'webp' };

async function readEntry(zip: ZipFile, entry: Entry) {
  const stream = await new Promise<NodeJS.ReadableStream>((resolve, reject) => {
    zip.openReadStream(entry, (error, data) => error ? reject(error) : resolve(data));
  });
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export async function readArchive(data: Buffer) {
  if (!data.length || data.length > maxZipBytes) throw new Error('ZIP 文件须小于 32 MB');
  const zip = await new Promise<ZipFile>((resolve, reject) => {
    yauzl.fromBuffer(data, { lazyEntries: true, strictFileNames: true, validateEntrySizes: true }, (error, archive) => error ? reject(error) : resolve(archive));
  });
  const files = new Map<string, Buffer>();
  const seen = new Set<string>();
  let expanded = 0;
  try {
    await new Promise<void>((resolve, reject) => {
      zip.once('error', reject);
      zip.once('end', resolve);
      zip.on('entry', (entry: Entry) => {
        void (async () => {
          const name = entry.fileName;
          const directory = name.endsWith('/');
          const mode = (entry.externalFileAttributes >>> 16) & 0xf000;
          if (seen.has(name.toLowerCase()) || seen.size >= 300 || (mode !== 0 && mode !== (directory ? 0x4000 : 0x8000))) {
            throw new Error('ZIP 包有重复文件、特殊文件或过多文件');
          }
          seen.add(name.toLowerCase());
          if (directory) {
            if (!/^images\/(?:[\p{L}\p{N}_ -]+\/)*$/u.test(name)) throw new Error('ZIP 目录结构有误');
          } else {
            if (!manifests.has(name) && !imagePath.test(name)) throw new Error('ZIP 包只接受清单和 images 目录内的题图');
            expanded += entry.uncompressedSize;
            if (expanded > maxExpanded || entry.uncompressedSize > (manifests.has(name) ? 256 * 1024 : maxImage)) {
              throw new Error('ZIP 解压后的文件超出大小限制');
            }
            files.set(name, await readEntry(zip, entry));
          }
          zip.readEntry();
        })().catch(reject);
      });
      zip.readEntry();
    });
  } finally {
    zip.close();
  }
  const names = [...manifests].filter(name => files.has(name));
  if (names.length !== 1) throw new Error('ZIP 根目录须放一份 questions.json 或 questions.xml');
  const name = names[0];
  const manifest = parseManifest(name, new TextDecoder('utf-8', { fatal: true }).decode(files.get(name)!));
  const images = new Map<string, { bytes: Buffer; extension: string }>();
  let processedBytes = 0;
  for (const { image } of manifest.questions) {
    if (images.has(image)) continue;
    const bytes = files.get(image);
    if (!bytes) throw new Error('未找到题图 ' + image);
    try {
      const extension = image.split('.').at(-1)!.toLowerCase();
      const input = sharp(bytes, { limitInputPixels: 24_000_000, failOn: 'warning' });
      const metadata = await input.metadata();
      if (metadata.format !== formats[extension] || (metadata.pages ?? 1) > 1) throw new Error('Invalid image');
      const output = await input.toBuffer();
      processedBytes += output.length;
      if (output.length > maxImage || processedBytes > maxExpanded) throw new Error('Processed image limit');
      images.set(image, { bytes: output, extension });
    } catch {
      throw new Error('题图格式有误或尺寸过大 ' + image);
    }
  }
  return { manifest, images };
}
