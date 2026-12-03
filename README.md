# 编剧在场创作平台 · 晋师在场出品

面向中国大陆影视编剧的专业剧本创作与项目管理平台。以国内项目流程、中文剧本规范和实际创作习惯为默认标准。

## 技术架构

- React + TypeScript + Vite
- Tiptap / ProseMirror 结构化剧本编辑器
- Cloudflare Pages 前端
- Cloudflare Workers + Hono API
- PostgreSQL（Neon）持久化数据
- IndexedDB 本地草稿与离线恢复

## 本地开发

```bash
npm install
npm run dev
```

本地 API：

```bash
npm run dev:api
```

## 数据库初始化

新数据库执行 `db/schema.sql`，已有数据库按顺序执行 `db/migrations/` 中尚未应用的迁移。不要重复执行非幂等迁移。当前至少需要包含核心 schema 和 `0002_canonical_screenplay_scenes.sql`。

## 生产部署

GitHub Actions 工作流：`.github/workflows/deploy.yml`

仓库 Secrets（Settings → Secrets and variables → Actions）：

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `DATABASE_URL`
- `JWT_SECRET`

首次部署已通过 GitHub Actions 完成。此后推送到 `main` 会自动执行类型检查、构建、部署 Worker API 和发布 Pages；也可在 Actions 中手动运行 Deploy production。

生产前端：<https://screenwriter-presence.pages.dev>

API 健康检查：<https://screenwriter-presence-api.shanshifilm.workers.dev/api/health>

任何密钥不得提交到仓库或发送到聊天中。

## 产品原则

- 电影、电视剧、网络剧、网络微短剧、纪录片采用各自适配的创作结构。
- 中文行业术语和本土创作流程优先，国际格式作为兼容能力。
- AI 建议必须由编剧逐条确认，不得擅自改写正文。
- 自动保存需明确区分本地保存、云端同步和冲突状态。
- 不以静态页面可访问代替功能验收。

## 当前交付状态

首轮 Cloudflare Pages 与 Workers 部署已成功，CI 检查通过。仍需完成线上注册/登录、数据库读写、账户数据隔离、剧本保存与恢复、导出排版等端到端验收。安全审计、备份恢复、限流、邮箱验证和密码重置等上线准备仍需完善。当前属于可访问的测试部署，不应视为已完成正式商用上线。
