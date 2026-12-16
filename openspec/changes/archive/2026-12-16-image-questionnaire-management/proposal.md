# Proposal

## Why

测试人员需要登录并完成管理员分配的图片问卷，管理员需要管理账号和问卷，并按题查看测试人员的正确与错误人数。当前项目为空，没有系统支持这套隔离答题与统计流程。

## What Changes

- 建立前后端分离的图片问卷管理系统，支持管理员与测试人员登录。
- 管理员创建和维护账号、导入题库、创建问卷、分配账号、发布和关闭问卷。
- 测试人员只访问分配给自己的已发布问卷，每页显示一题图片，完成所有题后提交。
- 同一用户可以重做，系统仅保留该用户该问卷最近一次完整提交用于统计。
- 管理员按题查看正确人数与错误人数，不提供用户端成绩反馈、选项分布或排名。
- 支持以 ZIP 同时导入 JSON 或 XML 题库及本地图片，并在导入前验证内容。

## Capabilities

### New Capabilities
- `account-access`: 管理员和测试人员身份、登录及角色访问权限。
- `questionnaire-management`: 图片题库导入、问卷创建、分配、发布与关闭。
- `assigned-questionnaire`: 按账号隔离的逐题答题及重做提交。
- `questionnaire-statistics`: 按最新答卷统计每题正确与错误人数。

### Modified Capabilities

无。

## Impact

新建 React + TypeScript 前端、NestJS + TypeScript（运行于 Node.js）后端、PostgreSQL 数据库及持久化题图存储。系统需处理认证、角色和问卷分配授权、JSON/XML/ZIP 解析、事务化答卷更新及部署备份。
