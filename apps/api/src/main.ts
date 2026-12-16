import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.config.js';

const productionBuild = process.env.NODE_ENV === 'production';
const image = process.env.QUESTION_IMAGE_DIR;
if (productionBuild && (!image || !image.startsWith('/var/lib/questionia/'))) {
  throw new Error('生产环境 QUESTION_IMAGE_DIR 必须指向 /var/lib/questionia 下的持久卷。');
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const closeSession = configureApp(app);
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? 3001), process.env.API_HOST ?? '127.0.0.1');
  app.getHttpServer().once('close', closeSession);
}
await bootstrap();
