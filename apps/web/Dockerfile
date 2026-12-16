# syntax=docker/dockerfile:1.7
FROM node:24-bookworm-slim AS build
WORKDIR /build
RUN npm install --global --registry=https://registry.npmmirror.com --allow-scripts=pnpm pnpm@12.4.2
COPY apps/web/package.json /build/apps/web/package.json
COPY pnpm-lock.yaml /build/apps/web/pnpm-lock.yaml
COPY apps/web/index.html apps/web/vite.config.ts apps/web/tsconfig*.json /build/apps/web/
COPY apps/web/.oxlintrc.json /build/apps/web/.oxlintrc.json
COPY apps/web/src /build/apps/web/src
RUN cd /build/apps/web && pnpm install --no-frozen-lockfile --config.registry=https://registry.npmmirror.com && pnpm build

FROM nginx:1.27-alpine AS runtime
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /build/apps/web/dist/ /usr/share/nginx/html/
EXPOSE 80
HEALTHCHECK --interval=20s --timeout=3s --start-period=5s --retries=5 CMD ["CMD-SHELL", "wget -q -O /dev/null http://127.0.0.1/ || exit 1"]
