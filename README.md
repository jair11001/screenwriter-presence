# 编剧在场创作平台 · 晋师在场出品

面向中国大陆编剧的专业剧本创作与项目管理平台。以国内影视项目流程和中文剧本工作习惯为默认标准，同时为国际通用格式预留兼容能力。

## 当前开发基线

- React + TypeScript + Vite：应用界面
- Tiptap / ProseMirror：结构化剧本编辑器
- Cloudflare Workers + Hono：API 服务
- PostgreSQL：账户、项目、剧本和版本数据
- IndexedDB：本地草稿与离线恢复
- Cloudflare R2：后续用于附件和交付文件

## 本地启动

```bash
npm install
npm run dev
```

前端默认运行在 Vite 本地开发服务器。API 单独运行：

```bash
npm run dev:api
```

## 数据库

创建全新 PostgreSQL 数据库时，执行 `db/schema.sql`。已有数据库升级时，按编号顺序执行 `db/migrations/` 中尚未应用的迁移；本轮新增 `0002_canonical_screenplay_scenes.sql`，用于建立场次查询索引并规范已有场次排序。迁移不会删除正文或场次 ID。将数据库连接串配置为 Worker secret：

```bash
npx wrangler secret put DATABASE_URL
npx wrangler secret put JWT_SECRET
```

本地 Worker 可在 `.dev.vars` 中配置同名变量（不要提交该文件）。

## 一键持续部署（Cloudflare）

仓库已提供 `.github/workflows/deploy.yml`。首次配置完成后，推送到 `main` 会自动运行检查、部署 Worker API 并发布 Pages 前端。工作流会自动发现 Workers 子域并创建 Pages 项目，无需手工填写 API 域名。

首次部署前只需在 GitHub 仓库 Settings → Secrets and variables → Actions → Repository secrets 配置：

- `CLOUDFLARE_API_TOKEN`：Cloudflare API Token。
- `CLOUDFLARE_ACCOUNT_ID`：Cloudflare Account ID。
- `DATABASE_URL`：已执行数据库结构和迁移的 PostgreSQL 连接串。
- `JWT_SECRET`：至少 32 字节随机密钥。

Cloudflare API Token 需要目标账户范围内的 Pages: Edit、Workers Scripts: Edit、Workers Scripts: Read 权限；Workers 子域必须已启用。部署工作流将创建名为 `screenwriter-presence` 的 Pages 项目，生产地址为 `https://screenwriter-presence.pages.dev`，API Worker 名称为 `screenwriter-presence-api`。

首次部署可在 GitHub Actions → Deploy production → Run workflow 手动启动；首次成功并确认生产环境正常后，再开启 `main` 分支自动部署触发，避免在云端密钥尚未配置时产生无效部署。发布前必须通过 `npm run check`。任何密钥都不得提交到 Git 仓库。
## 产品原则

- 默认采用中文影视行业术语和国内创作流程。
- 项目类型覆盖电影、电视剧、网络剧、网络微短剧、纪录片及自定义类型。
- 从创意、梗概、人物、故事大纲、分集/分场大纲逐步进入文学剧本。
- 字数目标、结构比例和完成进度用于辅助判断，不替代编剧的艺术决策。
- 自动保存必须明确区分本地保存与云端同步状态。
- AI 建议不得未经编剧确认直接改写正文。

## 当前状态

这是第一阶段工程基线，包含可运行的工作台与结构化编辑体验、API 骨架和数据库结构。生产使用前仍需完成真实数据库配置、部署验证、完整安全审计、跨设备冲突测试及 DOCX/PDF 排版验收。请勿将尚未配置的服务视为已上线。
