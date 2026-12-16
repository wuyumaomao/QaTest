# 图片问卷系统实现说明

本文按运行路径说明首版系统如何实现。系统由 React + TypeScript 网页端、NestJS + TypeScript API 和 PostgreSQL 数据库组成。题图导入后存放在服务器的持久目录。

## 1. 代码如何分工

| 部分 | 入口 | 职责 |
| --- | --- | --- |
| 网页应用 | apps/web/src/App.tsx | 登录，按账号角色打开管理端或答题端 |
| 管理端 | apps/web/src/Admin.tsx、apps/web/src/StatisticsPanel.tsx | 管理账号、导入与分配问卷、发布问卷、统计及 CSV 导出 |
| 答题端 | apps/web/src/Tester.tsx | 展示每页一道图片题，保存选择并提交答卷 |
| API | apps/api/src/questionnaires、apps/api/src/auth、apps/api/src/users | 验证请求，执行业务规则和数据访问 |
| 数据库模型 | apps/api/prisma/schema.prisma | 定义账号、问卷、题目、分配、答题草稿、提交和答案 |
| 数据库迁移 | apps/api/prisma/migrations | 按版本创建和更新 PostgreSQL 表 |

开发时，pnpm workspace 同时运行 Vite 网页开发服务器和 NestJS API。Vite 将 /api 请求转发给本地 API。生产环境中，HTTPS 代理提供前端静态文件，并把 API 请求转发到 NestJS。[部署说明](deployment.md)

## 2. 数据如何组织

数据库采用 PostgreSQL，NestJS 使用 Prisma 查询、事务和执行迁移。

- User 存用户名、密码摘要、角色和启用状态。
- Questionnaire 存问卷标题与草稿、已发布或已关闭状态。
- Question 存题序、题图相对路径和正确选项。
- Assignment 用用户 ID 与问卷 ID 的复合主键记录分配关系。一份问卷可以分给多人。
- DraftAnswer 按用户和题目单独保存尚未提交的选择，修改一道题不会覆盖其他题的草稿答案。
- Submission 用用户 ID 与问卷 ID 唯一约束，每人每份问卷仅保留一条当前完整答卷。
- Answer 保存当前答卷中每道题的选择，并用复合外键确认答案属于这份问卷中的题目。

问卷数据库记录通过 UUID 关联到服务器图片目录。例如问卷 ID 为 9f…，题目图片保存在 <题图目录>/9f…/1.png。题图文件名由服务器生成，数据库只保存生成的相对路径。

## 3. 登录与权限检查

管理员在创建账号时，后端先用 Node.js 的 scrypt 生成加盐密码摘要，再写入 PostgreSQL。登录验证对有效账号和不存在的账号都执行密码哈希校验，失败时返回相同的账号或密码错误提示。

登录成功后，系统更新会话 ID，通过 HttpOnly、SameSite Cookie 标识浏览器会话。会话内容保存在 PostgreSQL。每次访问受保护 API 时，守卫重新读取账号状态和角色，所以被停用的账号无法继续使用现有会话。修改密码会同时撤销该账号现有会话。

权限由服务端策略和数据查询共同检查。管理员路由要求 ADMIN 角色，答题路由要求 TESTER 角色，问卷或题图查询还要核对账号是否获配该问卷。页面隐藏管理入口只影响界面，不能替代 API 的权限验证。来自其他站点的跨站写请求会被拒绝。

## 4. 题库导入

题库 ZIP 的根目录放一份 questions.json 或 questions.xml，图片放在 images/ 中。两种格式都提供标题，以及按作答顺序排列的图片相对路径和正确选项。完整格式与限制见[题库格式说明](question-bank.md)。

管理员上传后，后端依次执行这些检查：

1. 限制 ZIP 文件大小、文件数和解压后总大小。
2. 拒绝重复文件名、包内路径穿越及非清单或题图文件。
3. 解析 JSON 或 XML，并拒绝 XML 外部实体定义。
4. 检查题目数量、每题图片路径和 A、B、C、D 答案。
5. 检查图片真实编码、文件扩展名和图像尺寸。
6. 在临时目录写入图片，以数据库事务创建草稿问卷，提交前再将图片目录原子移动到正式位置。

如果校验或数据库提交失败，系统不保留部分问卷或临时图片。服务启动时会清理未完成的临时目录，以及数据库中没有对应问卷的残留目录。此方案适用于首版单 API 实例，服务器必须为 PostgreSQL 和题图目录配置持久存储。

## 5. 发布、分配和答题提交

导入只创建草稿问卷。管理员先指定一名或多名测试人员，再发布问卷。测试人员列表只返回分配给当前账号的已发布问卷。

答题页面根据题序每次显示一道图片题，图片由 API 检查账号分配后返回。每次选项变化都写入该用户的逐题草稿记录。选择上一题或下一题时，页面重新读取相应题号和草稿答案。

提交时，后端在数据库事务中锁定问卷记录，校验用户分配关系和问卷开放状态，再确认每道题都有答案。发现未答题会拒绝提交并返回未完成题号，不改写当前完整答卷。答题完成后，服务端更新当前 Submission 和全部 Answer，并清除该轮草稿。

用户重做时再次使用相同的当前答卷记录。直到完整提交，旧答卷和统计保持不变。提交成功后，统计查询随新答案更新。关闭问卷和提交操作也会锁定同一问卷记录，使关闭成功后不会再接受并发提交。

正确答案只用于服务端统计。题目详情接口不返回正确选项，测试人员不能访问统计 API。

## 6. 统计与 CSV 导出

每道题的答对人数和答错人数按测试人员当前完整答卷计算。没有完整提交的用户不计入。单份问卷正确率为该问卷答对次数除以该问卷总作答次数。多份问卷的总体正确率为所选问卷答对次数之和除以所选问卷总作答次数之和。因此每份问卷提交人数不同的时候，总体值仍按实际作答次数加权。尚无答卷时正确率显示为 —。

管理端先选择问卷，可以单选、多选或全选；需要查看页面结果时再提交汇总请求。服务端只允许管理员请求报表，且只处理所选 ID。

CSV 内容包含：

- 总体汇总行。
- 每份所选问卷的汇总行。
- 每题的答对次数、答错次数、总作答次数和正确率。

CSV 使用 UTF-8 BOM，方便电子表格正确识别中文。带逗号或换行的文本按 CSV 规则转义，可能被识别为电子表格公式的问卷标题会经过安全处理。单份导出会在文件名中使用清理后的问卷标题，多份导出使用统一文件名。

## 7. API 入口

| HTTP | 路径 | 用途 |
| --- | --- | --- |
| POST | /api/auth/login | 登录并创建会话 |
| GET | /api/admin/users | 管理员读取账号 |
| POST / PATCH | /api/admin/users | 创建、启用或停用测试账号 |
| POST | /api/admin/users/:id/password | 管理员重置密码并撤销旧会话 |
| POST | /api/admin/questionnaires/import | 导入题库 ZIP |
| PUT | /api/admin/questionnaires/:id/assignments | 分配问卷 |
| PUT | /api/admin/questionnaires/:id/status | 发布或关闭问卷 |
| GET | /api/admin/questionnaires/:id/statistics | 查看单份问卷的逐题人数 |
| POST | /api/admin/questionnaires/statistics/report | 取得多份问卷报表 |
| POST | /api/admin/questionnaires/statistics/export | 下载单份或多份问卷 CSV |
| GET / PUT / POST | /api/questionnaires | 获配问卷列表、题目、逐题暂存和答卷提交 |
| GET | /api/questionnaires/:id/questions/:questionId/image | 验证分配并读取题图 |

## 8. 启动、配置与验证

本地安装依赖并启动 PostgreSQL：

~~~powershell
pnpm install --frozen-lockfile
docker compose up -d --wait postgres
Copy-Item apps/api/.env.example apps/api/.env
pnpm --filter api db:deploy
pnpm --filter api db:generate
pnpm build
~~~

首次使用前创建管理员，再运行 pnpm dev。命令行输入管理员密码后会写入独立的环境变量，创建成功后清除该变量。首次正式部署没有初始管理员时，也使用同一个 pnpm --filter api admin:create 命令。

系统包含 API 单元测试、数据库 API 集成测试和 Playwright 浏览器端到端测试。浏览器测试使用独立数据库，避免清理测试数据时影响真实问卷。CSV 和汇总纯函数由独立单元测试验证。正式服务器参数、HTTPS 代理和备份恢复步骤见[部署说明](deployment.md)。
