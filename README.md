# 编剧在场创作平台 · 晋师在场出品

面向影视编剧、导演及制片创作者的中文创作与项目管理工作台。平台围绕剧本开发、分镜头、制片执行、项目创投、资料检索、电影节展档案和个人成就记录组织工作流程。

## 产品架构

- **唯一界面文档：** `screenwriter-ui.html`；唯一权威样式表：`public/css/app.css`。模板元数据由 `shared/project-material-templates.ts` 统一维护，Worker API 返回模板名称、字段提示和渲染器标识。
- **静态站点：** Cloudflare Pages，发布唯一 HTML 页面及 `public/**` 静态资源。
- **业务 API：** Cloudflare Workers + Hono；生产浏览器统一通过 Pages 同源 `/api/*` 入口访问。
- **数据：** Neon PostgreSQL。
- **数据库结构：** `db/schema.sql`；已有数据库的增量变更由 `db/migrations/` 管理。
- **静态数据：** 节展档案、编剧资料库及投稿征集快照位于 `data/`、`public/data/`。

Pages 与 Worker 是两个独立部署单元。Pages 发布不会迁移数据库或部署 Worker；Worker 发布不会构建或发布 Pages。

## 产品专区

- **剧本创作：** 按电影、剧集、纪录片、动画、综艺、短视频、戏剧等创作类型提供对应材料、正文格式和工作流程。
- **分镜头创作：** 以镜头为单位组织画面、景别、运动、光线、声音和备注，支持调整顺序、保存及导出。
- **制片专区：** 按项目类型组织预算、开发、拍摄、后期、节展执行与交付工作表。
- **创投专区：** 按项目阶段、申报主体和材料要求组织项目申报文本。
- **投稿征集：** 展示经过来源核验的公开征集信息。
- **电影节展：** 目录与历届档案分离，详情按需加载；未公开资料不作推测。
- **成就：** 记录个人在电影、电视、文学及其他专业领域的获奖成果。

## 本地开发

安装依赖：

```bash
npm ci
```

启动 Pages 本地预览：

```bash
npm run dev
```

启动 Worker API：

```bash
npm run dev:api
```

本地 Worker 环境变量可复制 `.dev.vars.example` 为 `.dev.vars` 并填写。真实密钥不得提交到仓库。

## 检查与测试

```bash
npm run check
npm run build
```

- `check:worker`：Worker 类型检查、API 回归测试和数据库迁移语句测试。
- `check:pages`：唯一 HTML 内联脚本语法、产品源码断言、静态数据校验及 Pages 构建。
- `tests/browser-responsive.mjs`：隔离浏览器环境中的多视口交互回归。
- `tests/production-browser.mjs`：使用临时自动化身份执行生产 API 与浏览器验收；必须配置 `DATABASE_URL`，测试结束清理临时身份。

CI 通过不代表生产部署和真实业务验收完成。数据库迁移、Worker、Pages、同源 API、登录及真实业务流程必须分别验证。

## 部署边界

### Cloudflare Pages

- 工作流：`.github/workflows/deploy-screenwriter-ui.yml`
- 生产地址：<https://screenwriter-presence.pages.dev>
- 只构建和发布静态站点，不执行数据库迁移或 Worker 部署。

### Cloudflare Worker API

- 工作流：`.github/workflows/deploy-worker.yml`
- API 健康检查：<https://screenwriter-presence-api.shanshifilm.workers.dev/api/health>
- 独立执行数据库迁移、配置密钥、部署 Worker 并验证 API。

GitHub Actions 需要配置相应 Cloudflare 与数据库 Secrets。密钥不得写入仓库、前端或聊天内容。

## 数据库迁移

新数据库首次初始化执行 `db/schema.sql`。已有数据库执行增量迁移：

```bash
DATABASE_URL="你的 Neon 连接字符串" npm run db:migrate
```

新增数据库变更必须同时提交迁移文件，不得只修改 schema 快照。

## 产品与工程质量规则

以下规则是所有后续开发任务的强制验收标准，详细约束见 [AGENTS.md](AGENTS.md)。

1. 手机、平板和桌面端分别设计信息层级与交互，不以缩小桌面页面代替移动端设计。
2. 各创作类别必须拥有真实适用的独立模板；禁止复制通用模板充数。
3. 正文导入仅接受 DOCX 与 TXT；DOCX 只允许纯文字内容，含图片、嵌入对象或媒体资源时拒绝导入。
4. 解析内容按语义映射到对应字段；不能可靠识别的字段留空，不得将所有内容塞入正文。
5. 制片、创投、分镜头和成就专区必须保持多端功能一致，并按各端特点重排。
6. 保存与历史版本语义统一；保存生成历史版本，“历史版本”入口用于查看和恢复。
7. 用户数据、草稿、缓存和历史版本必须按账户隔离。
8. 不以 CSS 覆盖或重复逻辑打补丁；`public/css/app.css` 是唯一权威样式表，`shared/project-material-templates.ts` 是唯一项目材料模板元数据源，展示组件只消费渲染器标识。
9. 每次修改检查中文断行、孤行孤字、溢出、空状态、错误状态和交互可用性。
10. 使用隔离自动化身份逐项验证；清理测试数据；未完成的生产验证不得宣称完成。

## 用户协议与隐私

- 注册时必须分别勾选同意《用户服务协议》和《隐私政策》，服务端校验当前协议版本，并在账户创建的同一数据库语句中写入接受记录。
- 协议页面位于 `public/legal/terms.html` 与 `public/legal/privacy.html`；协议版本标识由 Worker 注册接口统一维护。
- 新注册账户默认3个项目；历史账户保留迁移前的个人配额，管理员仍可在既有范围内调整。
- 邀请奖励尚未启用。待邮箱验证、重复邀请防护和奖励幂等逻辑完成后，再开放邀请奖励，避免通过未验证邮箱刷取额度。

## 安全与隐私

- 生产界面不提供演示登录、模拟成功或认证绕过。
- 账户权限由 Worker 服务端校验，前端隐藏入口不是安全边界。
- 密码以服务端哈希形式保存；真实密钥通过部署环境注入。
- 用户工作区、剧本正文、制片与创投材料、成就记录均按账户隔离。
- 不得在自动化测试中使用真实用户身份或覆盖真实业务数据。

## 项目贡献与变更流程

- 先检查当前 `main`、开放 PR、数据模型、API、渲染入口和测试，再建立独立分支。
- 所有分支改动须同步最新主干、解决冲突并通过检查后再合并。
- PR 描述必须列明功能改动、数据兼容、测试结果和未完成的生产验收项。
- 不覆盖其他开放 PR，不强推覆盖有效提交，不在未验证时发布生产。
