# 编剧在场创作平台 · 晋师在场出品

面向中国大陆影视编剧的专业剧本创作与项目管理平台。以国内项目流程、中文剧本规范和实际创作习惯为默认标准。

## 架构边界

- **唯一界面源文件：** `screenwriter-ui.html`
- **静态网站：** Cloudflare Pages，只负责发布唯一 HTML 页面及安全响应头。
- **业务 API：** Cloudflare Workers + Hono，独立部署，不承载第二套界面。生产浏览器请求统一走 Pages 同源 `/api/*` 入口，由 Pages Function 在服务端转发到 Worker，避免手机浏览器直接连接独立的 `workers.dev` 域名；本地开发仍连接本地 Wrangler Worker。
- **数据：** PostgreSQL（Neon）。
- **数据库结构：** `db/schema.sql`；增量变更由 `db/migrations/` 管理。

Pages 与 Worker 是两个独立部署单元。Pages 推送部署不会迁移数据库或发布 Worker；Worker 发布不会重新构建或发布 Pages。Pages 工作流保留部署历史与预览环境，不执行无差别删除。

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
- 发布：只构建并发布 Pages，不执行数据库迁移，不部署 Worker。部署包同时包含 `functions/api/[[path]].js` 同源 API 反向代理；发布后对生产页面域名的 `/api/health` 执行真实健康检查，确认浏览器访问账户 API 不再依赖直连 `workers.dev`。
- 生产地址：<https://screenwriter-presence.pages.dev>

### Cloudflare Worker API

- 工作流：`.github/workflows/deploy-worker.yml`
- 触发：推送修改 `worker/**`、`db/migrations/**`、`db/schema.sql`、`scripts/migrate.mjs` 或 `wrangler.worker.toml` 的主干提交时自动运行；也可在 GitHub Actions 中手动运行 **Deploy Worker API**。
- 发布：检查 Worker、执行数据库迁移、配置 Worker Secrets、部署 API 并验证健康检查。 Worker 从 Cloudflare Pages 项目实时读取已绑定的生产域名并生成精确 CORS 白名单，部署后逐一验证登录预检请求；不再只允许单一 pages.dev 域名。
- API 健康检查：<https://screenwriter-presence-api.shanshifilm.workers.dev/api/health>

GitHub Actions 需要配置以下 Secrets：

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `DATABASE_URL`
- `JWT_SECRET`
- 管理员身份由 Worker 服务端固定身份规则判定，不使用 `ADMIN_EMAILS` 环境变量。

任何密钥不得提交到仓库或发送到聊天中。

## 投稿征集公告检索与展示规则

- 投稿征集分为“重点赛事”和“本周征集”两个固定板块。
- 重点赛事长期展示具有持续行业影响力的年度赛事/扶持项目，固定展示10项：夏衍杯、全国青年剧作计划、田汉杯、北京国际电影节项目创投、上海国际电影节SIFF PROJECT、FIRST电影市场创投会、金鸡创投、海南岛国际电影节青椰计划、“新力量·剧本场”和平遥创投；每届记录保留其实际截止日期，状态按中国标准时间自动显示“正在征集”或“已截止”，不因截止而删除。
- 本周征集由 GitHub Actions 每周一北京时间 08:00 自动检索并生成静态快照：`.github/workflows/submissions-weekly.yml` 调用 `scripts/submissions-weekly.mjs`，在 GitHub Actions runner 上检索 Google News RSS、逐条核验最终官方页面与截止日期。对应数据写入 `public/data/submissions-weekly.json`，随 Pages 发布。
- 网站打开或进入投稿征集页时只读取静态周更快照，不调用搜索接口、不触发上游检索；不再展示占据版面的“最近核验 / 来源政策”长说明。
- 周更快照按六类整理：电影、电视剧、网络剧、纪录片、动画、戏剧。已过截止日期的项目自动剔除；同一赛事/计划去重，每类最多5条，不足不凑数。
- 搜索入口使用 Google News RSS；RSS 仅用于发现线索，最终页面必须经过国家级/省级官方域名白名单校验，并从公告正文提取截止日期。无法确认仍在征集期内的项目不进入本周清单。
- 不收录个人公众号、商业征稿站、培训机构或来源不明的比赛；剧本征集、项目申报、创投训练营、成片征集须明确区分，机构项目申报必须标注申报主体。
- 新增来源前必须人工核验主办单位层级和官网域名，再加入 Worker 的 `OFFICIAL_HOSTS`；不能仅凭搜索排名或转载页面认定权威性。

## 创作类型与专属正文格式

新建项目提供14种创作类型：电影、电视剧、网络剧、网络微短剧、纪录片、短片、动画、综艺、Vlog、广告短片、话剧、戏曲剧本、音乐剧、广播剧。旧项目类型“其他视听项目”仍保留兼容读取，但不再出现在新建项目选项中。

每种类型有独立的材料清单与选题策划模板。正文编辑器按项目类型切换格式工具、输入提示和右侧单元列表：纪录片使用现场段落、采访、同期声、解说与资料提示；综艺使用环节、主持/嘉宾任务、规则、导播和包装提示；Vlog使用镜头段落、出镜、口播、字幕与剪辑提示；广告短片使用镜头、产品露出、品牌信息和声音提示；戏剧、戏曲、音乐剧和广播剧分别使用幕场、行当、唱段、舞台提示或声音段落等格式。电影/剧集仍使用标准影视文学剧本格式。

## 界面皮肤与中文排版

- 全站保留深色作为默认皮肤，另提供可随时切换的「纸本」浅色皮肤；偏好写入浏览器存储，在登录页、工作台、编辑器、分镜头、制片、创投、资料库及节展页面共用同一状态。
- 两套皮肤共用同一套 HTML、交互和数据逻辑，不创建第二套页面或备用入口。
- 中文文本采用严格断行、末行优化与标题均衡换行；响应式布局保持内容容器可收缩，减少横向溢出和孤字成行。
### Cloudflare 资源边界

- Pages 仅托管由 `screenwriter-ui.html` 与 `public/**` 构建的静态站点；使用独立的 `wrangler.toml` 指定 `dist`，避免与 Worker 的 `wrangler.toml` 混用；唯一生产发布入口为 `.github/workflows/deploy-screenwriter-ui.yml`。发布后会读取线上 HTML、节展 JSON 与资料库 JSON 做生产冒烟验证，保留部署历史和预览版本。
- Worker 由 `wrangler.worker.toml` 指向 `worker/index.ts`，独立通过 `.github/workflows/deploy-worker.yml` 发布；CI 与部署工作流使用 Node 24 兼容的 Actions，并通过 `npm ci` 锁定依赖安装；当前配置没有声明 Cloudflare D1、KV 或 R2 绑定。
- 业务数据库使用 Neon Postgres（`@neondatabase/serverless`），不是 Cloudflare D1。数据库连接串、JWT 密钥和管理员邮箱名单通过部署密钥注入，不在仓库保存明文。
- 仓库配置与 GitHub Actions 可验证部署流程，但 Cloudflare 控制台中的 DNS、账户资源清单、实际密钥值与访问策略仍需在已授权的 Cloudflare 账户连接中核对；本仓库变更不会读取或改写这些账户级设置。

## 电影节展档案

- 权威数据源：`data/film-festivals.json`；构建产物：`public/data/film-festivals-index.json` 与 `public/data/film-festivals/{id}.json`。目录索引仅保存检索所需字段，节展详情按需独立加载；正式获奖详情不随目录首屏整体下载。
- 点击节展全称后才读取对应详情文件。目录支持地区、类别和全文检索；索引包含节展名称、影片、作品、作者、导演、奖项和年份等检索词。详情页按届次分组，提供年份跳转、评审机制、官方公告/节目册来源及作品信息。同一影片同届多奖合并；未公开字段明确标注，不以推测补齐。
- 每周一北京时间09:00由 `.github/workflows/festival-archive-weekly.yml` 调用 `scripts/festival-archive-weekly.mjs` 检索官方获奖公告；只有经过来源核验的获奖信息才会进入正式档案。周更工作流提交数据更新，由唯一的 Pages 工作流负责发布。

## 管理者控制台与账号初始化

管理者控制台仅对唯一授权管理员在桌面端显示；普通账户、手机和平板均不显示入口。Worker 每次请求仍独立验证 JWT、账户角色及固定管理员身份，前端隐藏不是安全边界。

首次配置管理员：
1. 使用准备作为管理员的邮箱，在网站注册一个普通账户，密码由账户持有人自行设定，服务端以 PBKDF2 哈希保存。
2. 管理员身份由 Worker 内的固定服务端身份规则判定，不通过前端参数或 `ADMIN_EMAILS` 列表授予。
3. 使用该身份注册的账户通过真实登录后获得管理员权限；普通账户无法通过修改浏览器页面或请求参数提升权限。
4. 管理员密码由账户持有人自行设置，服务端以 PBKDF2 哈希保存；不要把密码写入仓库、前端或 GitHub Actions 配置。

容量换算：
- 在 GitHub Actions → Variables 中设置 `ADMIN_STORAGE_LIMIT_BYTES`，填写为数据库分配给本平台的容量预算（字节）。例如 1 GiB = 1073741824。
- 如需限制平台可注册账户总数，可在 GitHub Actions → Variables 中设置 `ADMIN_USER_LIMIT`（正整数）；Worker 部署会自动传入该变量，管理者控制台据此显示注册人数使用进度与剩余名额。未设置时明确显示“未配置人数上限”，不会虚构余量。
- 控制台通过 PostgreSQL `pg_database_size` 读取实际数据库占用，再以配置上限减去占用量，按每个汉字预留24字节（计入正文与结构化内容、最多两份历史版本及数据库开销）估算剩余字数和三万字剧本数量。该值是保守估算，不是写入容量保证。
- 如果未配置该变量，控制台只显示真实已用空间，不会猜测数据库服务商的套餐上限。字数换算为估算值，不是精确的可写字数保证。
- 每个账户最多同时拥有6个项目；达到上限后必须先删除已有项目，才能新建项目。删除项目需经过两次确认，服务端执行数据库永久删除，并通过外键级联清除该项目的材料、剧本、分集、人物、分镜头、结构数据及历史版本，同时清理当前浏览器保存的该项目草稿。每个项目独立保留最新2份历史版本，按项目整体计数而非按材料分别计数；因此一个账户有6个项目时，最多可同时保留12份历史版本。每次新增或恢复版本后，只清理当前项目中超出两份的旧版本，不影响其他项目；每份保留版本自创建之日起最多30天，到期后列表、详情和恢复接口均不可访问。Worker 每日定时任务同时清理超期记录并复核每个项目的两份上限。账号采用单会话登录：任一设备/浏览器成功登录后，账号此前在PC、手机、平板或其他浏览器中的登录令牌立即失效；同一账号同一时刻只能有一个有效登录会话。在线人数按最近5分钟的登录心跳统计，同一账户多标签页按1人计算。

## 编剧资料库

- 数据文件：`public/data/screenwriting-library.json`。
- 页面按政策备案、剧作著作、编剧人物分区，使用分类标签与当前分类检索；政策条目展开后呈现摘要、要点和原始文件链接，书目与人物分别采用阅读卡片和创作年表结构。
- 收录30本重要剧作/编剧著作（中国10本、世界20本），逐本说明核心概念、创作方法、适用场景、阅读边界与来源。
- 收录40位代表性编剧，分为中国与华语、亚洲（不含中国）、美国、欧洲四组，每组10位；每位包含人物介绍、创作方法、代表作品与代表性创作年表。
- 增加10份官方政策与办事文件索引，覆盖剧本备案、影片审查、公映许可证（龙标）、2025年电子政务平台申报手册、“十四五”中国电影发展规划、国家“十五五”规划纲要、文化产业“十五五”规划及2026年电影工作部署。国家电影局专门的《中国电影发展“十五五”规划》若正式发布，再以官方原文更新，不以综合文化规划代替。
- 人物年表用于入门索引，不宣称覆盖全部作品；正式引用时应核对影片片尾字幕、出版资料、原始访谈或权威机构档案。

## 产品界面约束

`screenwriter-ui.html` 是唯一产品界面。不得引入第二套前端、备用工作台、隐藏路由或平行 UI。后续交互与业务能力只能在这一文件上重建，并通过真实 API 和端到端验收。
