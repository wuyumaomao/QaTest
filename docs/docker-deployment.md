# Docker 部署

生产环境由 Docker Compose 启动 PostgreSQL、数据库迁移任务、NestJS API 和 React/Nginx 前端。前端和 API 是独立镜像，PostgreSQL 使用官方镜像。PostgreSQL 数据和导入的题图放在 Docker 持久卷中。Nginx 将 `/api/` 请求转发给 API。

## 在 Linux 服务器部署

服务器需要安装 Docker Engine 和 Docker Compose 插件。将项目代码检出到服务器，然后在项目根目录操作。Compose 会在服务器上构建三个应用镜像，PostgreSQL 镜像则直接从镜像仓库拉取。

1. 复制 `.env.production.example` 为 `.env.production`。设置长随机 `POSTGRES_PASSWORD` 和 `SESSION_SECRET`，把 `DATABASE_URL` 中的密码同步为数据库密码，并将 `PUBLIC_ORIGIN` 改成实际的 HTTPS 域名。修改 `WEB_BIND` 和 `WEB_PORT` 以匹配服务器的 HTTPS 反向代理。不要把含真实密码的 `.env.production` 提交到代码仓库。
2. 在 DNS 中把域名指向服务器，并配置 HTTPS 反向代理，将站点流量转发到 `127.0.0.1:8080`（或所配置的端口）。Compose 中的 Nginx 提供网页并代理 `/api/`。
3. 如果暂时只用公网 IP 做 HTTP 自测，设置 `PUBLIC_ORIGIN=http://<公网IP>`、`ALLOW_INSECURE_HTTP=true` 和 `WEB_BIND=0.0.0.0`，并在云安全组开放 `WEB_PORT`。此模式会通过未加密 HTTP 传输登录信息，只用于短期自测。正式使用应配置 HTTPS，并改回 `ALLOW_INSECURE_HTTP=false`、`WEB_BIND=127.0.0.1`。
4. 构建并启动服务。首次启动会等待 PostgreSQL 健康检查，再执行数据库迁移，最后启动 API 和网页服务。

~~~sh
docker compose --env-file .env.production -f compose.prod.yaml build
docker compose --env-file .env.production -f compose.prod.yaml up -d --wait
~~~

首次创建管理员时，在 API 容器中运行 `node dist/create-admin.js`，并通过 `QUESTIONIA_ADMIN_USERNAME` 和 `QUESTIONIA_ADMIN_PASSWORD` 环境变量提供账号与密码。完成后登录管理端，创建测试账号、导入题库并分配问卷。

~~~sh
docker compose --env-file .env.production -f compose.prod.yaml run --rm \
  -e QUESTIONIA_ADMIN_USERNAME=admin \
  -e QUESTIONIA_ADMIN_PASSWORD='替换为至少 12 个字符的管理员密码' \
  api node dist/create-admin.js
~~~

查看运行状态和日志：

~~~sh
docker compose --env-file .env.production -f compose.prod.yaml ps
docker compose --env-file .env.production -f compose.prod.yaml logs -f api
~~~

升级时先更新服务器上的代码，再重新构建并启动。数据库迁移任务会在 API 之前运行。

~~~sh
git pull
docker compose --env-file .env.production -f compose.prod.yaml build
docker compose --env-file .env.production -f compose.prod.yaml up -d --wait
~~~

## 本机验证

可以在 Windows Docker Desktop 或 Linux Docker 上用同一套生产 Compose 配置试运行。仓库根目录的 `.env.production` 是本机测试配置，部署到服务器时应独立生成正式密钥和域名。

~~~powershell
docker compose --env-file .env.production -p questionia-imagetest -f compose.prod.yaml build
docker compose --env-file .env.production -p questionia-imagetest -f compose.prod.yaml up -d --wait
~~~

测试结束后仅移除这套测试栈：

~~~powershell
docker compose --env-file .env.production -p questionia-imagetest -f compose.prod.yaml down
~~~

不要在生产环境使用 `down -v`，它会删除数据库和题图持久卷。生产备份与恢复见[服务器部署说明](deployment.md#备份与恢复)。
