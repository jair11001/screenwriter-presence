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

## 数据库初始化与迁移

新数据库首次初始化时执行 `db/schema.sql`。已有数据库通过迁移脚本维护：

```bash
DATABASE_URL="你的 Neon 连接字符串" npm run db:migrate
```

迁移脚本按文件名顺序读取 `db/migrations/`，使用 `schema_migrations` 记录已应用版本；重复运行会跳过已完成迁移。生产部署工作流会在部署 Worker 前自动执行迁移。迁移文件必须保持幂等，新增数据库变更必须同时提交迁移文件，不要只修改 `schema.sql`。

## 生产部署

GitHub Actions 工作流：`.github/workflows/deploy.yml`

仓库 Secrets（Settings → Secrets and variables → Actions）：

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `DATABASE_URL`
- `JWT_SECRET`

首次部署已通过 GitHub Actions 完成。此后推送到 `main` 会自动执行类型检查、构建、数据库迁移、部署 Worker API 和发布 Pages；也可在 Actions 中手动运行 Deploy production。

生产前端：<https://screenwriter-presence.pages.dev>

API 健康检查：<https://screenwriter-presence-api.shanshifilm.workers.dev/api/health>

任何密钥不得提交到仓库或发送到聊天中。

## 最高优先级 UI 约束（P0）

**`screenwriter-ui-html` 是本项目唯一的视觉与交互基准。** 它是必须继承和持续演进的既定界面，不是参考稿或重新设计的方向。

- 除 `screenwriter-ui-html` 外，另一套独立 React 产品界面必须从入口、路由、挂载点和运行时中彻底移除，不得作为备用或并行 UI 保留。
- 登录、工作台、编辑台及所有显示端口必须统一回归 `screenwriter-ui-html` 原有的页面样貌、布局、配色、组件和交互方式。
- 后续功能增强、交互优化和视觉增减，只能在这一唯一基准之上进行；禁止另起一套界面或擅自替换基准。
- 这项约束高于一般重构、技术偏好和自动化建议。只有项目所有者明确授权，才可讨论修改。
- 移除的是另一套 React 界面，而不是不加区分地删除 React 技术依赖；必须先核实 React、React DOM、Tiptap 等是否仍被编辑器或业务功能依赖，再做最小范围清理。

详细且具有强制约束力的执行规则见仓库根目录 [`AGENTS.md`](./AGENTS.md)。所有开发者、自动化工具和 AI 编码代理在进行任何前端改动前必须先阅读并遵守。

## 产品原则

- 电影、电视剧、网络剧、网络微短剧、纪录片采用各自适配的创作结构。
- 中文行业术语和本土创作流程优先，国际格式作为兼容能力。
- AI 建议必须由编剧逐条确认，不得擅自改写正文。
- 自动保存需明确区分本地保存、云端同步和冲突状态。
- 不以静态页面可访问代替功能验收。

## 当前交付状态

首轮 Cloudflare Pages 与 Workers 部署已成功，CI 检查通过。仍需完成线上注册/登录、数据库读写、账户数据隔离、剧本保存与恢复、导出排版等端到端验收。安全审计、备份恢复、限流、邮箱验证和密码重置等上线准备仍需完善。当前属于可访问的测试部署，不应视为已完成正式商用上线。
