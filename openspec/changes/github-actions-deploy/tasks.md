# Tasks

## 1. Pull Request 持续集成

- [ ] 1.1 新增针对 `main` Pull Request 的 Actions CI 工作流，使用冻结 lockfile 安装依赖，并验证 `pnpm build` 与 `pnpm lint` 在 GitHub Ubuntu runner 上通过。
- [ ] 1.2 配置临时 PostgreSQL 服务和独立 `_test` 数据库，执行 Prisma 迁移、API 单元测试与 API e2e 测试，并验证测试失败会使 PR 检查失败。

## 2. 主分支自动部署

- [ ] 2.1 新增只对已通过 CI 的 `main` 更新运行的 SSH 部署工作流，要求服务器主机、用户名、部署目录、私钥和主机指纹均通过 GitHub Secrets 配置，且采用严格主机密钥校验。
- [ ] 2.2 在服务器固定目录安全更新至 `origin/main`，运行 Compose 构建和启动等待命令，并验证迁移或容器健康检查失败会导致 Actions 任务失败。
- [ ] 2.3 增补服务器、部署账户、GitHub Secrets、分支保护、首次部署和故障排查文档，并核对示例命令不会输出生产环境文件或删除持久卷。

## 3. 集成验证

- [ ] 3.1 验证工作流 YAML、OpenSpec 严格校验和文档中的 Actions 变量名称一致，并通过 Pull Request 与 `main` 部署事件确认工作流触发范围符合规格。
