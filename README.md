# 编剧在场创作平台 · 晋师在场出品

面向中国大陆影视编剧的专业剧本创作与项目管理平台。以国内项目流程、中文剧本规范和实际创作习惯为默认标准。

## 架构边界

- **唯一界面源文件：** `screenwriter-ui.html`
- **静态网站：** Cloudflare Pages，只负责发布唯一 HTML 页面及安全响应头。
- **业务 API：** Cloudflare Workers + Hono，独立部署，不承载第二套界面。
- **数据：** PostgreSQL（Neon）。
- **数据库结构：** `db/schema.sql`；增量变更由 `db/migrations/` 管理。

Pages 与 Worker 是两个独立部署单元。Pages 推送部署不会迁移数据库或发布 Worker；Worker 发布不会重新构建或发布 Pages。

## 本地开发

安装依赖：

```bash
npm install
```

启动 Pages 本地预览（默认 `http://localhost:8788`）：

```bash
npm run dev
```

启动 Worker API（默认 `http://localhost:8787`）：

```bash
npm run dev:api
```

本地 Worker 环境变量可复制 `.dev.vars.example` 为 `.dev.vars` 并填写。真实密钥不得提交到仓库。

## 检查与构建

```bash
npm run check
npm run build
```

- `check:worker`：Worker 类型检查、API 回归测试和迁移语句测试。
- `check:pages`：语法检查唯一 HTML 内联脚本，确认生产界面没有演示登录绕过，构建唯一 HTML 页面，生成 Pages 安全头，并验证产物与源文件一致。
- Pages 构建只读取源文件，所有生成文件只写入 `dist/`，不会改写仓库源文件。

## 数据库迁移

新数据库首次初始化时执行 `db/schema.sql`。已有数据库通过迁移脚本维护：

```bash
DATABASE_URL="你的 Neon 连接字符串" npm run db:migrate
```

新增数据库变更必须同时提交迁移文件；不要只修改 `schema.sql`。

## 生产部署

### Cloudflare Pages

- 工作流：`.github/workflows/deploy-screenwriter-ui.yml`
- 触发：修改唯一 HTML、Pages 构建配置或安全头后推送到 `main`。
- 发布：只构建并发布 Pages，不执行数据库迁移，不部署 Worker。
- 生产地址：<https://screenwriter-presence.pages.dev>

### Cloudflare Worker API

- 工作流：`.github/workflows/deploy-worker.yml`
- 触发：在 GitHub Actions 中手动运行 **Deploy Worker API**。
- 发布：检查 Worker、执行数据库迁移、配置 Worker Secrets、部署 API 并验证健康检查。
- API 健康检查：<https://screenwriter-presence-api.shanshifilm.workers.dev/api/health>

GitHub Actions 需要配置以下 Secrets：

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `DATABASE_URL`
- `JWT_SECRET`
- `ADMIN_EMAILS`（可选）

任何密钥不得提交到仓库或发送到聊天中。

## 产品界面约束

`screenwriter-ui.html` 是唯一产品界面。不得引入第二套前端、备用工作台、隐藏路由或平行 UI。后续交互与业务能力只能在这一文件上重建，并通过真实 API 和端到端验收。
