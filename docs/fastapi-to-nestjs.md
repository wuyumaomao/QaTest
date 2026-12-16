# 用 FastAPI 项目学习本系统

这份对照以 G:\heima\04\04\hm-insurance 为例。该项目使用 React + FastAPI；本系统使用 React + NestJS。两边都通过 HTTP API 接收请求，访问 PostgreSQL，并返回 JSON 或文件。

## 目录和术语对照

| FastAPI 项目 | 本系统 | 职责 |
| --- | --- | --- |
| app/main.py | apps/api/src/main.ts、app.module.ts | 启动 API，注册依赖与功能模块 |
| app/modules/auth/router.py | apps/api/src/auth/auth.controller.ts | 声明路由，解析请求和返回响应 |
| app/modules/auth/service.py | apps/api/src/auth/auth.service.ts | 实现登录、密码验证和账号规则 |
| app/modules/auth/schemas.py | controller 中的 Zod schema | 校验请求和定义输入字段 |
| app/modules/auth/models.py | apps/api/prisma/schema.prisma | 定义数据库模型和关系 |
| app/infra/database.py 与 AsyncSession | apps/api/src/prisma/prisma.service.ts | 提供数据库连接和查询 |
| app.include_router(...) | AppModule imports | 注册功能路由 |
| Depends(get_session) | constructor dependency injection | 向处理请求的代码提供依赖 |
| frontend/src/api.ts | apps/web/src/api.ts | 发送 API 请求并处理响应 |
| frontend/src/App.tsx | apps/web/src/App.tsx | 根据登录状态渲染页面 |

## router 对应 controller

FastAPI 的 app/modules/product/router.py 创建 APIRouter，再用 @router.get 定义接口。NestJS 的 apps/api/src/questionnaires/questionnaires.controller.ts 用 @Controller 声明路由前缀，再用 @Get、@Post 和 @Put 定义接口。

| FastAPI | NestJS |
| --- | --- |
| APIRouter(prefix="/api/v1/products") | @Controller('api/questionnaires') |
| @router.get("") | @Get() |
| @router.post("/login") | @Post('login') |
| 路由参数 product_id: int | @Param('id') id: string |
| request: ProductRequest | @Body({ schema }) body |
| response_model=ProductResponse | 返回值或显式响应对象 |

两边都由 router/controller 定义 HTTP 接口，service 负责业务规则。

## Depends 对应 constructor 注入

FastAPI 商品路由通过 Depends(get_product_service) 获取 ProductService，工厂再用 Depends(get_session) 获得本次请求的 SQLAlchemy AsyncSession。

NestJS 将依赖写在 class constructor 中：

~~~typescript
@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}
}
~~~

NestJS 从 module 的 providers 中找到 AuthService，创建它的依赖后交给 controller。PrismaModule 提供 PrismaService，service 中同样通过 constructor 获取。

可以把两种机制都理解为“框架替路由处理代码组装参数”。FastAPI 在函数参数上声明，NestJS 通常在 class constructor 中声明。

## Pydantic 对应 Zod

FastAPI 登录路由接收 LoginRequest Pydantic model。FastAPI 在调用路由前解析并校验 JSON。

本系统用 Zod schema 描述同样的登录输入：

~~~typescript
const credentialsSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(256),
});
~~~

controller 用 @Body({ schema: credentialsSchema }) 触发校验。z.infer<typeof credentialsSchema> 从 schema 推导 TypeScript 入参类型。Pydantic model 与 Zod schema 都描述字段类型和验证规则。

## SQLAlchemy 对应 Prisma

你的 app/modules/auth/models.py 用 SQLAlchemy class 定义 User 表，再由 service 使用 AsyncSession 查询。本系统在 apps/api/prisma/schema.prisma 定义 User、Questionnaire、Question、Assignment、DraftAnswer、Submission 和 Answer。Prisma 根据 schema 生成 TypeScript Client，NestJS service 调用 prisma.user.findUnique 或 prisma.question.findMany 查询 PostgreSQL。

查询用户的代码分别是：

~~~python
user = await session.scalar(select(User).where(User.username == username))
~~~

~~~typescript
const user = await prisma.user.findUnique({ where: { username } });
~~~

两边都是 ORM 将程序查询转换成 SQL。SQLAlchemy model class 可分布在业务目录，Prisma 模型集中定义在 schema.prisma。表结构变化分别由 Alembic 或 Prisma migrations 管理。

## 登录流程的区别

FastAPI 项目 POST /api/v1/auth/login 进入 app/modules/auth/router.py，再调用 AuthService.login。Service 从 PostgreSQL 查询账号、校验 Argon2 密码并签发 JWT。AuthResponse 返回 token 和用户资料。React 的 loginUser 发送请求，auth.ts 将 token 写入 localStorage，之后受保护请求附带 Authorization: Bearer token。

本系统由 AuthController 调用 AuthService 验证账号后创建 Express Session。会话记录保存在 PostgreSQL，浏览器只收到 HttpOnly Cookie。之后同源请求由浏览器自动附带 Cookie，前端 JavaScript 不能读取其值。全局守卫再根据会话检查账号启用状态和角色。

~~~mermaid
sequenceDiagram
    participant UI as React 登录表单
    participant API as NestJS AuthController
    participant Auth as AuthService
    participant DB as Prisma 和 PostgreSQL
    participant Session as PostgreSQL 会话表
    UI->>API: POST /api/auth/login
    API->>Auth: 验证用户名和密码
    Auth->>DB: 查询账号并校验密码摘要
    DB-->>Auth: 当前账号和角色
    Auth-->>API: 账号资料
    API->>Session: 创建服务端会话
    API-->>UI: Set-Cookie 和用户资料
    UI->>API: 后续请求自动附带 Cookie
    API->>Auth: 全局守卫检查会话账号
    Auth->>DB: 查询账号状态与角色
    DB-->>API: 当前账号权限
~~~

两种机制都适合前后端分离，差别是 FastAPI 项目的 React 保存签名 JWT，而本系统的浏览器只保存服务端会话 Cookie。

## 对比一条业务接口

FastAPI 的 GET /api/v1/products/{product_id} 在 router 接收参数，调用 ProductService，再通过 AsyncSession 查询 Product 并按 ProductResponse 返回。

本系统管理员发布问卷时调用 PUT /api/admin/questionnaires/:id/status：

1. Controller 接收问卷 ID 和状态。
2. Zod 校验状态为 PUBLISHED 或 CLOSED。
3. @Can(AdministratorPolicy, 'manage') 确认当前用户是管理员。
4. QuestionnairesService 在 PostgreSQL 事务中锁定问卷、检查题目、更新状态。
5. React 刷新问卷列表并显示操作结果。

对应文件为 questionnaires.controller.ts、administrator.policy.ts 和 questionnaires.service.ts。两边都是 router/controller 管 HTTP 输入，service 管业务处理。

## 数据库事务如何对应

FastAPI 项目使用 async with session.begin() 将多次 SQL 操作放进同一事务。NestJS 项目使用 Prisma 的 $transaction 执行同一类工作。

答卷提交时，服务端锁定问卷、检查是否每题都有答案，然后更新用户当前 Submission 并写入全部 Answer。如果检查或写入失败，数据库事务回滚，旧答卷保留。这和 SQLAlchemy session.begin() 目的相同，API 写法不同。

## 两个 React 前端如何访问 API

你的 frontend/src/api.ts 使用 /api/v1 前缀；登录返回 JWT，业务请求加入 Bearer header。auth.ts 负责存取 localStorage。

本系统的 apps/web/src/api.ts 使用 /api 前缀。浏览器通过 fetch 自动附带同源 Cookie。Vite 开发代理将 /api 转发给 NestJS；生产环境由 HTTPS 反向代理做相同转发。

管理页面在 apps/web/src/Admin.tsx；答题页面在 apps/web/src/Tester.tsx；多问卷统计和 CSV 下载在 apps/web/src/StatisticsPanel.tsx。后端接口在 apps/api/src/questionnaires/questionnaires.controller.ts。

## 阅读顺序

先看 StatisticsPanel.tsx 如何发统计请求，再看 controller.ts 如何定义管理接口，然后读 QuestionnairesService.statisticsReport 的数据汇总，最后看 statistics-report.ts 如何计算正确率与生成 CSV。

还可以沿登录流程阅读 FastAPI 的 AuthModal.tsx、router.py、service.py 和本系统的 AuthController、AuthService，对照 token 或 Cookie 的使用方式。

[五张图片演示题库](../examples/five-image-demo/import.zip)。
