# Proposal

## Why

目前项目没有自动化的 Pull Request 检查和服务器部署流程。开发者需要手动运行检查，并在代码更新后登录服务器执行拉取、构建和启动命令，容易遗漏检查或部署步骤。

## What Changes

- 为 Pull Request 添加 GitHub Actions CI，安装锁定版本的依赖，构建前后端，运行 lint、API 单元测试和使用临时 PostgreSQL 数据库的 API 集成测试。
- 限制自动部署只由合并到 `main` 的更新触发。通过 GitHub Actions 使用 SSH 登录服务器，在固定项目目录拉取公开仓库代码，再运行 Docker Compose 构建和更新服务。
- 在仓库文档中说明服务器准备、GitHub Actions 部署变量和 SSH 密钥配置、部署目录以及排查方式。
- 生产 `.env.production`、数据库与题图持久卷保留在服务器，CI 不读取生产应用密钥，也不重建或删除持久卷。

## Capabilities

### New Capabilities

- `continuous-delivery`: 自动验证 Pull Request，并在合并到主分支后部署到 Linux 服务器。

### Modified Capabilities

无。

## Impact

- 新增 `.github/workflows/` 下的 GitHub Actions 工作流。
- 新增 CI 的 PostgreSQL 服务容器配置，复用项目现有 pnpm、NestJS、Vite、Vitest 与 Prisma 工作方式。
- 修改 Docker 部署文档，记录仓库变量、SSH 凭据、服务器端部署目录和运行流程。
- GitHub 仓库设置需要提供服务器 SSH 地址、用户名、部署目录、SSH 私钥和已核验的 SSH 主机指纹。
- 服务器需要安装 Docker Compose，部署用户须能读取公开仓库并运行 Docker Compose。生产环境变量和持久化数据继续由服务器管理。
