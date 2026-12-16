# 图片问卷

系统结构与数据流见[实现说明](docs/implementation.md)。从 FastAPI 转到 NestJS 可看[FastAPI 项目对照说明](docs/fastapi-to-nestjs.md)。

管理员创建测试账号，导入并分配图片问卷，发布后可在结果统计页查看每题答对、答错人数。测试人员一次看一张含 A、B、C、D 的题图，必答所有题目。系统只统计每人每份问卷最近一次完整提交。

## Windows 本地启动

需要 Node.js 24、pnpm 12 和 Docker Compose。以下命令在项目根目录运行。

~~~powershell
pnpm install --frozen-lockfile
docker compose up -d --wait postgres
Copy-Item apps/api/.env.example apps/api/.env
pnpm --filter api db:deploy
pnpm --filter api db:generate
pnpm build
~~~

也可以用 Docker Compose 启动完整应用栈：项目会分别构建 React/Nginx 前端、NestJS API 和数据库迁移镜像，PostgreSQL 与题图使用持久化卷。服务器部署步骤见 [Docker 部署](docs/docker-deployment.md)。本地数据库运行在根目录的开发环境文件和独立 Compose 项目中。

~~~powershell
Copy-Item .env.production.example .env.production
# 编辑 .env.production 设置本机测试密码与 PUBLIC_ORIGIN
docker compose --env-file .env.production -p questionia-imagetest -f compose.prod.yaml build
docker compose --env-file .env.production -p questionia-imagetest -f compose.prod.yaml up -d --wait
~~~

首次启动时创建管理员。把用户名和密码设为你自己的值，密码至少 12 个字符。密码写入环境变量后可执行以下命令。

~~~powershell
$env:QUESTIONIA_ADMIN_USERNAME = 'admin'
$adminSecret = Read-Host '管理员密码' -AsSecureString
$env:QUESTIONIA_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $adminSecret).Password
try { pnpm --filter api admin:create }
finally { Remove-Item Env:QUESTIONIA_ADMIN_PASSWORD }
pnpm dev
~~~

打开终端中 Vite 显示的地址，通常是 http://localhost:5173。后台依次创建测试账号、上传题库、分配账号、发布问卷。需要在其他设备上使用时，按 [服务器部署](docs/deployment.md) 配置 HTTPS 站点。

如果已有本项目的 PostgreSQL 可用，使用实际连接地址填写 apps/api/.env 的 DATABASE_URL。运行中的 PostgreSQL 容器可能已经占用 5437，可修改开发 Compose 的宿主机端口，并同步更新连接地址。题图本地默认保存在 apps/api/uploads。

## 题库样例

- [JSON + 图片 ZIP](examples/sample-json.zip)
- [XML + 图片 ZIP](examples/sample-xml.zip)
- [题库格式说明](docs/question-bank.md)

## 验证

~~~powershell
pnpm build
pnpm lint
pnpm --filter api test
openspec validate --all --strict
~~~

API 测试使用已迁移的本地 PostgreSQL。运行 pnpm --filter api test:e2e 前，设置 DATABASE_URL 到一个专用测试库并执行 pnpm --filter api db:deploy。浏览器测试另用数据库名以 _browser_test 结尾的库，先对该库执行同一迁移，再将连接地址设为 QUESTIONIA_BROWSER_TEST_DATABASE_URL。运行 pnpm exec playwright install chromium 后执行 pnpm exec playwright test。也可以通过 QUESTIONIA_BROWSER_EXECUTABLE 指定本机 Chromium 或 Edge 的可执行文件。
