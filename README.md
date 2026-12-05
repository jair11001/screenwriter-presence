# 编剧在场创作平台 · 晋师在场出品

面向中国大陆影视编剧的专业剧本创作与项目管理平台。以国内项目流程、中文剧本规范和实际创作习惯为默认标准。

## 架构边界

- **唯一界面源文件：** `screenwriter-ui.html`
- **静态网站：** Cloudflare Pages，只负责发布唯一 HTML 页面及安全响应头。
- **业务 API：** Cloudflare Workers + Hono，独立部署，不承载第二套界面。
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
- 发布：只构建并发布 Pages，不执行数据库迁移，不部署 Worker。
- 生产地址：<https://screenwriter-presence.pages.dev>

### Cloudflare Worker API

- 工作流：`.github/workflows/deploy-worker.yml`
- 触发：推送修改 `worker/**`、`db/migrations/**`、`db/schema.sql`、`scripts/migrate.mjs` 或 `wrangler.worker.toml` 的主干提交时自动运行；也可在 GitHub Actions 中手动运行 **Deploy Worker API**。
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

### Cloudflare 资源边界

- Pages 仅托管由 `screenwriter-ui.html` 与 `public/**` 构建的静态站点；使用独立的 `wrangler.toml` 指定 `dist`，避免与 Worker 的 `wrangler.toml` 混用；唯一生产发布入口为 `.github/workflows/deploy-screenwriter-ui.yml`。发布后会读取线上 HTML、节展 JSON 与资料库 JSON 做生产冒烟验证，保留部署历史和预览版本。
- Worker 由 `wrangler.worker.toml` 指向 `worker/index.ts`，独立通过 `.github/workflows/deploy-worker.yml` 发布；CI 与部署工作流使用 Node 24 兼容的 Actions，并通过 `npm ci` 锁定依赖安装；当前配置没有声明 Cloudflare D1、KV 或 R2 绑定。
- 业务数据库使用 Neon Postgres（`@neondatabase/serverless`），不是 Cloudflare D1。数据库连接串、JWT 密钥和管理员邮箱名单通过部署密钥注入，不在仓库保存明文。
- 仓库配置与 GitHub Actions 可验证部署流程，但 Cloudflare 控制台中的 DNS、账户资源清单、实际密钥值与访问策略仍需在已授权的 Cloudflare 账户连接中核对；本仓库变更不会读取或改写这些账户级设置。

## 电影节展档案

- 数据文件：`public/data/film-festivals.json`；目前收录56项国际主流、专项及地区重要节展/奖项，包含FIAPF 2026新认证体系中的17项A类节展。所有56项均已登记最新届次和档案状态；截至2026年12月5日，49项已录入2026届获奖档案（含待补录档案中已核验的部分结果，完整度以各条档案状态为准；官方公告为主，个别资料以行业媒体与官方届次资料交叉核验），另有2025届最新可核验档案，全库共580条影片获奖记录。覆盖戛纳、柏林、威尼斯、奥斯卡、金马、金鸡、长春、平遥、FIRST、香港国际电影节、釜山、东京、上海、圣塞巴斯蒂安、鹿特丹、安纳西、IDFA、CPH:DOX、PÖFF、SXSW等。另有5项竞赛节展的获奖名单仍待逐项核验；纽约电影节与特柳赖德为非竞赛型策展展映，不虚构竞赛奖项。数据作为仓库静态文件部署，网页打开只读取静态快照，不在访问时触发搜索；通过 Pages `_headers` 对静态数据进行缓存。历史年度档案仍需按官方原始资料逐届回填，目录数量不代表历史档案已经全部完成。
- 点击节展全称进入独立详情页。目录支持地区、类别和关键词筛选；详情页按届次分组，提供年份跳转、评审机制、奖项来源、官方公告/节目册链接及影片卡片。获奖档案统一采用年份/届次、评委会成员或评选机制、当届主题、获奖影片、奖项、制片国家、导演、编剧和剧情简介字段。同一影片同届多奖合并为一条；未公开字段明确标注，不以推测补齐。
- 每周一北京时间09:00由 `.github/workflows/festival-archive-weekly.yml` 调用 `scripts/festival-archive-weekly.mjs` 检索官方获奖公告。自动检索只将官方域名线索写入 `pendingUpdates` 待核验队列，不会把搜索摘要或不完整信息直接发布为获奖事实。 若发现新的待核验线索，周更工作流提交静态 JSON 快照；该提交由唯一的 Pages 工作流负责发布，周更任务本身不再重复部署。
- **档案覆盖说明：** 当前完成奥斯卡第98届（2026）获奖影片首批数据录入；奥斯卡1929年至2025年及其他节展的历届档案尚需逐届依据官方原始资料回填。目录数量不代表历史获奖档案已全部完成。评委和主题未公开时不推测填充。

## 管理者控制台与账号初始化

管理者入口固定显示在桌面端工作台侧栏，手机和平板窄屏仍隐藏。所有登录账户都能看到入口状态；已授权管理员进入控制台，未授权账户点击后会看到权限开通说明。Worker 端点独立校验 JWT 对应账户的 admin 角色，前端入口显示不构成权限边界。

首次配置管理员：
1. 使用准备作为管理员的邮箱，在网站注册一个普通账户，密码由账户持有人自行设定，服务端以 PBKDF2 哈希保存。
2. 在 GitHub 仓库 Settings → Secrets and variables → Actions → Secrets 中设置或更新 `ADMIN_EMAILS`，值为管理员邮箱（多个邮箱用英文逗号分隔）。
3. 通过 Deploy Worker API 工作流重新部署 Worker。已存在的同邮箱账户下次登录时会被提升为管理员；新注册的匹配邮箱会直接获得管理员角色。
4. 不要把管理员密码写入仓库、前端或 GitHub Actions 配置；管理员使用注册时设定的密码登录。

容量换算：
- 在 GitHub Actions → Variables 中设置 `ADMIN_STORAGE_LIMIT_BYTES`，填写为数据库分配给本平台的容量预算（字节）。例如 1 GiB = 1073741824。
- 控制台通过 PostgreSQL `pg_database_size` 读取实际数据库占用，再以配置上限减去占用量，按每个汉字预留24字节（计入正文与结构化内容、最多两份历史版本及数据库开销）估算剩余字数和三万字剧本数量。该值是保守估算，不是写入容量保证。
- 如果未配置该变量，控制台只显示真实已用空间，不会猜测数据库服务商的套餐上限。字数换算为估算值，不是精确的可写字数保证。
- 每个项目最多保留2份历史版本；创建新版本或恢复历史版本后，服务端自动清理该项目较早的版本。每个账户最多创建6个项目。在线人数按最近5分钟的登录心跳统计，同一账户多标签页按1人计算。

## 编剧资料库

- 数据文件：`public/data/screenwriting-library.json`。
- 页面按政策备案、剧作著作、编剧人物分区，使用分类标签与当前分类检索；政策条目展开后呈现摘要、要点和原始文件链接，书目与人物分别采用阅读卡片和创作年表结构。
- 收录10本重要剧作/编剧著作，分别解释核心概念、创作方法、适用场景与阅读边界。
- 收录40位代表性编剧，分为中国与华语、亚洲（不含中国）、美国、欧洲四组，每组10位；每位包含人物介绍、创作方法、代表作品与代表性创作年表。
- 增加10份官方政策与办事文件索引，覆盖剧本备案、影片审查、公映许可证（龙标）、2025年电子政务平台申报手册、“十四五”中国电影发展规划、国家“十五五”规划纲要、文化产业“十五五”规划及2026年电影工作部署。国家电影局专门的《中国电影发展“十五五”规划》若正式发布，再以官方原文更新，不以综合文化规划代替。
- 人物年表用于入门索引，不宣称覆盖全部作品；正式引用时应核对影片片尾字幕、出版资料、原始访谈或权威机构档案。

## 产品界面约束

`screenwriter-ui.html` 是唯一产品界面。不得引入第二套前端、备用工作台、隐藏路由或平行 UI。后续交互与业务能力只能在这一文件上重建，并通过真实 API 和端到端验收。
