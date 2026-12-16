# Design

## Context

参见 `proposal.md` 的 Why。项目已有 `pnpm build`、`pnpm lint`、API Vitest 单元测试和要求独立 `_test` 数据库的 API e2e 测试。生产 Compose 从服务器工作树构建应用镜像，迁移服务完成后才启动 API，应用数据保存在命名卷中。GitHub 仓库为公开仓库。

## Goals / Non-Goals

**Goals:**

- 在 Pull Request 中运行可重复的构建、静态检查、API 单元测试与临时 PostgreSQL e2e 测试。
- 合并或直接推送至 `main` 时，只部署通过同一提交 CI 的代码。
- 通过 SSH 在服务器现有部署目录运行 Git 和 Docker Compose，使用该目录中的 `.env.production`。
- 对构建、迁移、容器健康状态和 SSH 错误给出明确的工作流失败状态。

**Non-Goals:**

- 不将应用镜像发布到 GHCR 或其他镜像仓库。
- 不由 GitHub Actions 创建服务器、域名、TLS 证书、数据库凭据或管理员账号。
- 不在工作流中读取、传输或重写生产 `.env.production`，也不删除 Compose 持久卷。
- 不为目前未配置前端单元测试的应用虚构测试套件。

## Decisions

### 使用一条 CI 工作流和一条部署工作流

PR 工作流在 Ubuntu runner 上使用仓库声明的 pnpm 版本与冻结 lockfile 安装依赖，启动临时 PostgreSQL 服务，生成 Prisma Client，执行 `pnpm build`、`pnpm lint`、API 单元测试和 API e2e 测试。e2e 使用独立数据库名以 `_test` 结尾，按现有约定先应用 Prisma 迁移。无需 Playwright 浏览器测试，因为此次变更不涉及浏览器功能，且浏览器测试依赖单独数据库与浏览器安装配置。

部署工作流仅响应 `main` 分支更新，并设置 `needs: CI` 或等效的同提交验证依赖。选择服务器端构建而非 Actions 构建并推送 GHCR 镜像，因为用户已选择服务器 Compose 构建，公开代码可由服务器直接拉取，避免增加镜像仓库登录和镜像生命周期管理。

### 服务器部署使用 SSH 和固定目录

GitHub 仓库 Actions Secrets 保存服务器主机、SSH 用户、部署绝对路径、专用 SSH 私钥与 SSH 主机指纹。工作流通过部署用户登录后，在固定路径确认这是预期 Git 工作树，再执行 `git fetch`、切到 `main` 并重置到 `origin/main`，随后执行 `docker compose --env-file .env.production -f compose.prod.yaml up -d --build --wait`。工作流不运行 `down -v`，也不将工作树中 `.env.production` 的值传回 runner。

专用 SSH 密钥在服务器上仅授权给部署账户。主机指纹在 Secrets 中预先设置，SSH 客户端采用严格主机密钥检查，不在每次运行时盲目接受未知主机。服务器须预先克隆公开仓库、创建 `.env.production`、安装 Docker Compose，并授予部署账户运行 Docker 的权限。

### PR 保护规则由 GitHub 仓库设置启用

工作流生成并展示稳定的 CI 检查名称。仓库管理员需在 GitHub 分支保护或 Rulesets 中要求该检查通过，并限制直接向 `main` 推送，才能强制所有更新遵循 PR 流程。工作流本身负责 CI 和部署，不自动修改 GitHub 仓库设置。

### SSH 部署失败行为

在远端命令中启用严格 shell 错误处理，任一 Git、Docker Compose 构建、数据库迁移或健康检查失败都会使 Actions 部署任务失败。Docker Compose 使用持久卷保存数据库和题图，不使用删除卷的命令。自动回滚不纳入首版，失败时保留前后版本日志供人工修复，并可重新运行部署任务。

## Risks / Trade-offs

- [服务器无法连接 npm 或 Docker 镜像仓库] → Actions 构建通过也无法保证服务器构建成功，部署任务会失败并给出远端命令日志，需修复服务器出网或配置可用镜像源后重跑。
- [SSH 私钥泄露] → 使用只授予部署账户的专用密钥并保存在 GitHub Secrets，轮换密钥时从服务器撤销旧公钥。
- [数据库迁移不可逆或服务更新失败] → 由 Compose 迁移任务先于 API 健康启动，保留数据库持久卷并部署前备份。首版不自动回滚数据库迁移。
- [未保护的 main] → 仓库设置中的 required status check 与 PR 限制需由管理员配置，工作流文档需说明这一独立步骤。

## Migration Plan

1. 在 GitHub 仓库配置 SSH Secrets 与主分支保护规则。
2. 在服务器创建专用部署账户，安装 Docker Compose，克隆公开仓库并准备生产 `.env.production`。
3. 合并工作流后观察 Actions 的 CI 和部署运行，确认 Compose 服务健康及题图、数据库卷存在。
4. 回滚时可重新部署上一个已验证提交；如果迁移已执行，则按数据库备份恢复策略处理，不能假定应用镜像回退会撤销数据库变更。
