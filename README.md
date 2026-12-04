# 编剧在场创作平台 · 晋师在场出品

面向中国大陆影视编剧的专业剧本创作与项目管理平台。以国内项目流程、中文剧本规范和实际创作习惯为默认标准。

## 当前技术架构

- 唯一前端源文件：根目录 screenwriter-ui.html
- 静态构建：将唯一 HTML 原样发布为 Cloudflare Pages index.html
- Cloudflare Workers + Hono API
- PostgreSQL（Neon）持久化数据

旧 React 产品前端、页面组件、路由、样式、入口与专属构建链已按项目所有者命令删除。后续界面与功能从唯一 HTML 基准重新构筑，不迁移旧 React 实现。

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

新数据库首次初始化时执行 db/schema.sql。已有数据库通过迁移脚本维护：

```bash
DATABASE_URL="你的 Neon 连接字符串" npm run db:migrate
```

迁移脚本按文件名顺序读取 db/migrations/，使用 schema_migrations 记录已应用版本；重复运行会跳过已完成迁移。新增数据库变更必须同时提交迁移文件，不要只修改 schema.sql。

## 生产部署

GitHub Actions 工作流：.github/workflows/deploy.yml。当前仅允许手动触发生产部署；新 HTML 界面完成真实业务重建与验收前，不自动发布演示 MOCK 页面。

仓库 Secrets（Settings → Secrets and variables → Actions）：

- CLOUDFLARE_API_TOKEN
- CLOUDFLARE_ACCOUNT_ID
- DATABASE_URL
- JWT_SECRET

生产前端：https://screenwriter-presence.pages.dev

API 健康检查：https://screenwriter-presence-api.shanshifilm.workers.dev/api/health

任何密钥不得提交到仓库或发送到聊天中。

## 最高优先级 UI 约束（P0）

screenwriter-ui.html 是本项目唯一的视觉、交互与产品显示基准。

- 旧 React 产品 UI 及其专属代码已按所有者命令整体删除，不迁移、不兼容、不保留备用版本。
- 后续所有页面、登录、工作台、编辑台与显示端口均从唯一 HTML 基准重新构筑。
- 只能在该基准上增删视觉元素、完善交互和重建业务功能；禁止另起第二套界面。
- 详细约束见根目录 AGENTS.md。

## 当前交付状态

当前仓库处于前端清理后的重建起点。HTML 文件中的演示 MOCK 尚未替换为真实业务 API；因此不得将其视为已完成生产功能或正式上线版本。Worker 与数据库后端保留。
