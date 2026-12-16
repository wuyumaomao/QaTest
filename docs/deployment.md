# 服务器部署

在同一台 Linux 服务器上运行 PostgreSQL 和 NestJS。HTTPS 反向代理负责提供 React 静态文件，并把 /api/ 请求转给同机 NestJS。给 PostgreSQL 数据目录和题图目录配置各自的持久卷。题图目录由 API 进程访问，站点的静态文件根目录指向 React 构建产物。

1. 安装 Node.js 24、pnpm 12 和 PostgreSQL 17，为应用创建数据库与账号。
2. 在 apps/api/.env 设置 DATABASE_URL、NODE_ENV=production、PUBLIC_ORIGIN、SESSION_SECRET、API_HOST=127.0.0.1、PORT=3001 和 QUESTION_IMAGE_DIR。PUBLIC_ORIGIN 使用实际 HTTPS 域名，末尾省略斜杠。SESSION_SECRET 使用随机生成的至少 32 字符密钥。QUESTION_IMAGE_DIR 使用 API 用户可读写的持久卷绝对路径。
3. 在代码目录执行 pnpm install --frozen-lockfile、pnpm --filter api db:deploy、pnpm --filter api db:generate 和 pnpm build。
4. 首次部署执行 pnpm --filter api admin:create，并传入 QUESTIONIA_ADMIN_USERNAME 和 QUESTIONIA_ADMIN_PASSWORD 环境变量。可使用服务的安全环境配置传递密码，创建成功后移除密码变量。
5. 用服务管理器运行 pnpm --filter api start:prod。在代理上配置 TLS 和下面的路由，将 /srv/questionia/apps/web/dist 换成实际构建目录。

~~~nginx
root /srv/questionia/apps/web/dist;
client_max_body_size 33m;
location / {
    try_files $uri $uri/ /index.html;
}
location /api/ {
    proxy_pass http://127.0.0.1:3001;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
~~~

每台服务器运行一个连接该题图卷的 API 进程。部署后以管理员和测试账号分别登录，核对域名、题图片段和完整答卷流程。

## 备份与恢复

暂停 API 服务以获得同一个恢复点。用 pg_dump --format=custom 导出应用数据库，同时备份整个 QUESTION_IMAGE_DIR 与服务环境配置，并记录软件版本。恢复时把数据库导入空库，将题图还原到对应目录，恢复权限与环境变量，执行 pnpm --filter api db:deploy 后启动 API。上线前用备份在独立环境核对已发布问卷的题图和统计结果。
