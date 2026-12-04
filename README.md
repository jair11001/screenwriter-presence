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

## 投稿征集公告检索与展示规则

- 投稿征集分为“重点赛事”和“本周征集”两个固定板块。
- 重点赛事长期展示具有持续行业影响力的年度赛事/扶持项目，包括夏衍杯、田汉杯、全国青年剧作计划、北京国际电影节项目创投等；每届记录保留其实际截止日期，状态按中国标准时间自动显示“正在征集”或“已截止”，不因截止而删除。
- 本周征集由 GitHub Actions 每周一北京时间 08:00 自动检索并生成静态快照：`.github/workflows/submissions-weekly.yml` 调用 `scripts/submissions-weekly.mjs`，在 GitHub Actions runner 上检索 Google News RSS、逐条核验最终官方页面与截止日期。对应数据写入 `public/data/submissions-weekly.json`，随 Pages 发布。
- 网站打开或进入投稿征集页时只读取静态周更快照，不调用搜索接口、不触发上游检索；不再展示占据版面的“最近核验 / 来源政策”长说明。
- 周更快照按六类整理：电影、电视剧、网络剧、纪录片、动画、戏剧。已过截止日期的项目自动剔除；同一赛事/计划去重，每类最多5条，不足不凑数。
- 搜索入口使用 Google News RSS；RSS 仅用于发现线索，最终页面必须经过国家级/省级官方域名白名单校验，并从公告正文提取截止日期。无法确认仍在征集期内的项目不进入本周清单。
- 不收录个人公众号、商业征稿站、培训机构或来源不明的比赛；剧本征集、项目申报、创投训练营、成片征集须明确区分，机构项目申报必须标注申报主体。
- 新增来源前必须人工核验主办单位层级和官网域名，再加入 Worker 的 `OFFICIAL_HOSTS`；不能仅凭搜索排名或转载页面认定权威性。

## 产品界面约束

`screenwriter-ui.html` 是唯一产品界面。不得引入第二套前端、备用工作台、隐藏路由或平行 UI。后续交互与业务能力只能在这一文件上重建，并通过真实 API 和端到端验收。
