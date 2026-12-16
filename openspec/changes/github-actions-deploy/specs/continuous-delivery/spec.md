# Spec Delta

## Purpose

为图片问卷系统提供可重复的代码验证和 Linux 服务器更新流程，使合并前的质量检查与合并后的发布行为可见、可追踪，并保留服务器上的生产配置和持久化数据。

## ADDED Requirements

### Requirement: Pull Request 自动验证
GitHub Actions SHALL 在针对 `main` 的 Pull Request 中自动安装锁定依赖、构建应用并运行已配置的静态检查和自动化测试，且不访问生产服务器或生产密钥。

#### Scenario: Pull Request 检查通过
- **WHEN** Pull Request 中的代码能成功安装依赖、构建前后端、通过 lint、API 单元测试和 API 集成测试
- **THEN** CI 工作流报告成功且不触发部署

#### Scenario: Pull Request 检查失败
- **WHEN** 上述任一构建、lint 或测试步骤失败
- **THEN** CI 工作流报告失败并保留对应失败步骤，PR 检查不能作为通过的合并条件

### Requirement: 主分支自动部署
系统 SHALL 仅在代码推送到 `main` 后，通过 SSH 让部署服务器更新公开仓库代码并用 Docker Compose 构建、执行数据库迁移和启动应用。

#### Scenario: 合并到 main 后部署
- **WHEN** 已通过检查的 Pull Request 被合并到 `main`
- **THEN** 部署工作流连接配置的服务器，更新部署目录中的代码并完成 Compose 发布

#### Scenario: 部署配置不完整或发布失败
- **WHEN** SSH 部署配置缺失、服务器命令失败、迁移失败或服务未达到健康状态
- **THEN** 部署工作流以失败状态结束并保留失败步骤日志，不报告发布成功

### Requirement: 部署凭据和生产数据隔离
CI/CD SHALL 通过受保护的 GitHub Actions Secrets 提供 SSH 部署凭据，并 SHALL 保持生产应用环境文件、数据库数据和题图卷仅由服务器持有。

#### Scenario: 自动发布访问生产服务器
- **WHEN** `main` 更新触发部署
- **THEN** 工作流使用 Secrets 中的 SSH 私钥和经核验的主机指纹连接服务器，且不输出私钥或服务器环境文件内容

#### Scenario: 部署过程中保留应用数据
- **WHEN** Compose 构建或更新应用容器
- **THEN** 流程不删除 PostgreSQL 数据卷、题图数据卷或 `.env.production`
