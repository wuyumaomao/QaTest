# syntax=docker/dockerfile:1.7
FROM node:24-bookworm-slim AS runtime-base
WORKDIR /app
RUN useradd --system --uid 10001 --home /app appuser
ENV NODE_ENV=production PORT=3001 API_HOST=0.0.0.0
ENV npm_config_manage_package_manager_versions=false
RUN npm install --global --registry=https://registry.npmmirror.com --allow-scripts=pnpm pnpm@12.4.2

FROM runtime-base AS install
COPY apps/api/package.json package.json
COPY apps/api/prisma/schema.prisma prisma/schema.prisma
COPY apps/api/prisma/migrations/ prisma/migrations/
RUN printf '{"name":"questionia-api-image","private":true,"type":"module","dependencies":{}}\n' > package.json \
    && printf 'packages: []\nallowBuilds:\n  "@prisma/client": true\n  "@prisma/engines": true\n  esbuild: true\n  prisma: true\n' > pnpm-workspace.yaml \
    && pnpm add --config.registry=https://registry.npmmirror.com \
       @nestjs/authorization@1.0.0 @nestjs/common@12.6.3 \
       @nestjs/core@12.6.3 @nestjs/platform-express@12.6.3 \
       @prisma/client@6.19.0 connect-pg-simple@10.0.0 dotenv@16.6.1 \
       express-session@1.19.0 fast-xml-parser@5.12.1 prisma@6.19.0 \
       pg@8.23.1 reflect-metadata@0.2.2 rxjs@7.8.1 sharp@0.35.6 yauzl@3.4.0 zod@4.6.7 \
       typescript@6.0.3 tsx@4.21.0 @types/node@24.10.0 \
       @types/connect-pg-simple@7.0.3 @types/express@5.0.3 \
       @types/express-session@1.19.0 @types/yauzl@3.4.0 \
    && pnpm exec prisma generate --schema prisma/schema.prisma

FROM install AS build
COPY apps/api/nest-cli.json nest-cli.json
COPY apps/api/tsconfig.json tsconfig.json
COPY apps/api/tsconfig.build.json tsconfig.build.json
COPY apps/api/src src
RUN node -e "const fs = require('node:fs'); const config = JSON.parse(fs.readFileSync('tsconfig.build.json')); config.compilerOptions.types = ['node']; fs.writeFileSync('tsconfig.container.json', JSON.stringify(config));" \
    && pnpm exec tsc -p tsconfig.container.json

FROM runtime-base AS migrate
COPY --from=install /app/node_modules node_modules
COPY --from=install /app/package.json package.json
COPY --from=install /app/prisma prisma
CMD ["pnpm", "exec", "prisma", "migrate", "deploy", "--schema", "prisma/schema.prisma"]

FROM runtime-base AS runtime
COPY --from=install --chown=appuser:appuser /app/node_modules node_modules
COPY --from=install --chown=appuser:appuser /app/package.json package.json
COPY --from=build --chown=appuser:appuser /app/dist dist
COPY --from=install --chown=appuser:appuser /app/prisma prisma
ENV QUESTION_IMAGE_DIR=/var/lib/questionia/images
RUN mkdir -p /var/lib/questionia/images && chown -R appuser:appuser /var/lib/questionia
USER appuser
VOLUME ["/var/lib/questionia/images"]
EXPOSE 3001
HEALTHCHECK --interval=20s --timeout=3s --start-period=20s --retries=5 CMD ["node", "-e", "fetch('http://127.0.0.1:3001/api/health').then(response => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "dist/main.js"]
