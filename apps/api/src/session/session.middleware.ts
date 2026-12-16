import type { INestApplication } from '@nestjs/common';
import type { Request, Response, NextFunction } from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';

const PostgresSessionStore = connectPgSimple(session);

export function configureSession(app: INestApplication) {
  const production = process.env.NODE_ENV === 'production';
  const secret = process.env.SESSION_SECRET;
  const database = process.env.DATABASE_URL;
  const origin = process.env.PUBLIC_ORIGIN;
  const insecureHttpAllowed = process.env.ALLOW_INSECURE_HTTP === 'true';
  const secureOrigin = origin?.startsWith('https://') === true;
  const allowedHttpOrigin = insecureHttpAllowed && origin?.startsWith('http://') === true;
  if (!database || (production && (!secret || secret.length < 32 || (!secureOrigin && !allowedHttpOrigin)))) {
    throw new Error('配置 DATABASE_URL。生产环境需要至少 32 字符的 SESSION_SECRET 和 HTTPS PUBLIC_ORIGIN。临时 HTTP 测试需显式设置 ALLOW_INSECURE_HTTP=true。');
  }
  const store = new PostgresSessionStore({ conString: database });
  if (production) app.getHttpAdapter().getInstance().set('trust proxy', 'loopback');

  app.use('/api', (request: Request, response: Response, next: NextFunction) => {
    response.set('Cache-Control', 'private, no-store');
    const unsafe = !['GET', 'HEAD', 'OPTIONS'].includes(request.method);
    if (unsafe && (request.get('sec-fetch-site') === 'cross-site' ||
      (request.headers.origin && request.headers.origin !== (origin ?? request.protocol + '://' + request.headers.host)))) {
      response.status(403).json({ message: '请求来源不受信任' });
      return;
    }
    next();
  });

  app.use(
    session({
      name: 'questionia.sid',
      secret: secret ?? 'local-development-only-change-before-deploy-32-bytes',
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        secure: production && secureOrigin,
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      },
      store,
    }),
  );

  return async () => { await Promise.resolve(store.close()); };
}
