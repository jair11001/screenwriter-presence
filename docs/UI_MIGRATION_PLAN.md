# 唯一 HTML 界面迁移审计与实施顺序

更新：2026-12-04

## 决策

`screenwriter-ui.html` 是唯一正式产品界面和唯一视觉/交互基准。迁移期间不得把 React 页面作为备用入口、并行工作台或回退 UI。允许保留并复用 React/TypeScript 代码中仍有价值的领域逻辑、数据访问契约、编辑能力和导出实现，但不得继续向用户呈现第二套 React 产品界面。

本文件是实施审计，不代表迁移已经完成，也不授权改变上述 P0 决策。

## 当前仓库事实

1. Vite 当前配置使用 `src/main.tsx` 作为入口；该入口挂载 `src/App.tsx`，React 应用是现有正式构建的前端入口。
2. `screenwriter-ui.html` 是独立静态 HTML，CSS 与交互脚本内嵌。页面通过 `window.ScreenwriterAPI` 抽象数据操作，但文件底部仍有演示 MOCK。该 MOCK 使用内存用户、单个示例项目和本地文档对象，不能用于生产。
3. HTML 页面目前具备登录/注册表单、项目列表、材料目录、结构化材料编辑、剧本正文编辑、分页、场次列表、版本与导出入口；但其中部分能力仍是占位反馈或 MOCK。
4. React 应用及 Worker 已实现更完整的数据业务：账户/JWT、项目、创作材料、剧集、场次、人物、人物关系、伏笔、版本快照、自动保存、并发冲突保护、本地草稿、导入与导出、管理员功能等。
5. React 数据访问契约位于 `src/lib/api.ts`；后端路由位于 `worker/`。前端 API 使用 `VITE_API_BASE_URL` 和 Bearer JWT。现有 HTML 的 API 契约与真实 API 响应结构并不一致，不能只把 MOCK 删除或简单改成 fetch。
6. 当前 `main` 分支根目录未包含 Vite 所需的 `index.html`。因此 `scripts/update-csp-hash.mjs` 在 CI 的 prebuild 阶段读取 `index.html` 时失败；CI、Deploy production 和 Browser verification 最近一次均未通过，部署流程在应用验证阶段停止。此项是现存构建阻塞，不是本次 P0 文档提交引入的。
7. 当前部署工作流仍以 React 的 `id="root"`、React bundle 标记（例如 `auth-screen-redesign`）及 React 浏览器选择器作为生产验收标准。这些标准必须改为验证唯一 HTML 界面及其真实业务链路，不能把 React 页面重新设为目标。

## 接口迁移映射

| HTML 当前接口 | 真实数据来源 / 现状 | 必须完成的适配 |
| --- | --- | --- |
| `auth.me/login/register/logout` | Worker `/api/auth/*`；React 使用 JWT token | 持久化并发送 Bearer token；登录后恢复会话；注册/登录错误和退出状态一致 |
| `projects.list/create` | `GET/POST /api/projects` | 转换项目字段（`project_type`、`updated_at` 等）为 HTML 当前视图模型；保留项目类型与状态 |
| `docs.list/get/save` | `/api/projects/:id/materials`、`/api/materials/:id` | 将服务端材料模型映射到 HTML 模板；以 `content_json` 为结构化正文，保存时提交 `plainText` 和 `expectedUpdatedAt`；保留 409 冲突，不得静默覆盖 |
| `versions.list/create/restore` | 材料 revisions API | 按材料 ID 管理版本；恢复前创建快照并带当前更新时间校验；恢复后重新读取正文 |
| `export` | 现有导出能力分散在 React 前端；HTML MOCK 返回 `#` | 接入已验证的 DOCX/TXT/FDX/PDF 工作流；必须实际下载文件，不得只显示“导出完成”提示 |
| `assist.suggest/decide` | 当前 Worker API 未见等价的 AI 建议端点 | 不得伪造服务端成功；在有真实后端能力前明确禁用或保留为非生产能力，不得让按钮给出虚假采纳结果 |
| 剧集、场次、人物、人物关系、伏笔 | Worker 对应业务 API 与 React 业务实现 | 在保持 HTML 视觉基准的前提下，把这些能力作为原页面内的功能面板/编辑区接入；不可另建 React 页面或改变 HTML 整体视觉体系 |

## 实施阶段与阻断门槛

### 阶段 0：恢复可验证的构建基线

- 处理根目录缺失的 `index.html`，但该入口必须直接服务唯一 HTML 界面，不能恢复 React 产品 UI。
- 重写 `scripts/update-csp-hash.mjs` 与 `scripts/assert-build.mjs` 的假设：验证唯一 HTML 入口、必要脚本和安全头；不再寻找 React root、React bundle 或 React 页面标记。
- 更新 CI 与部署工作流中的 React 专属验收条件。
- 本阶段通过前，不允许触发生产部署。

### 阶段 1：将 HTML 的 API 边界替换为真实适配器

- 保留 `screenwriter-ui.html` 原有 DOM、CSS、布局、配色、组件和交互方式。
- 将 MOCK 移入仅供测试使用的 fixture，生产环境不得静默回退 MOCK。
- 通过同源 `/api` 或已配置的 Worker API 地址调用真实服务；复用现有 JWT 约定。
- 完成登录、会话恢复、退出、项目列表和项目创建端到端验证。
- 材料保存使用服务端版本字段和乐观并发校验；409 必须显示冲突并阻止覆盖。

### 阶段 2：补齐 HTML 页面中的真实创作业务

- 对材料目录做动态映射，保留电影、电视剧、网络剧、网络微短剧、纪录片各自的模板和字段。
- 将现有剧集、场次、人物档案/关系、伏笔等业务能力接入 HTML 已有工作台/编辑台视觉语言。
- 迁移本地草稿、自动保存、离线/同步状态和冲突处理。
- 对旧材料正文与场次权威数据源提供预览、确认、幂等导入和核对；迁移完成前不得删除或覆盖旧正文。
- 对版本恢复、DOCX/FDX/TXT/PDF 导入导出进行真实文件与数据库验收。

### 阶段 3：切换唯一入口并移除第二套 UI

- Vite/Pages 生产入口只构建并发布 `screenwriter-ui.html` 的唯一界面。
- 移除 React 应用入口、React 专属页面组件、第二套路由/挂载点和仅服务于第二套界面的 CSS。
- 逐项检查 React、React DOM、Tiptap 等依赖是否还被保留的编辑能力或领域代码使用；只移除已确认不再需要的依赖，不以“删除 React UI”为由破坏编辑器。
- 仓库中不得留下能被用户访问的第二套 React 产品入口。

### 阶段 4：发布验收

必须全部通过后才能宣布完成：

- CI、Worker 类型检查、领域测试、数据库迁移测试和构建检查通过。
- 桌面与移动端浏览器均从唯一 HTML 入口加载；无 React UI 标记、无第二入口。
- 真实注册/登录/会话恢复/退出成功。
- 真实项目创建、读取、切换成功。
- 材料编辑、自动保存、刷新恢复、并发冲突保护成功。
- 剧集/场次、人物、关系、伏笔、版本恢复成功。
- DOCX/FDX/TXT/PDF 导入导出通过实际文件校验。
- 生产 Pages 与 Worker 健康检查成功；线上浏览器回归成功。

## 当前状态

- P0 唯一界面规则：已写入根目录 `AGENTS.md` 与 `README.md`。
- 本次迁移审计：已完成上述代码入口、HTML MOCK、API 契约、构建脚本和部署验收条件核对。
- 真实 API 适配：未完成。
- 唯一 HTML 入口切换：未完成。
- React 第二套 UI 物理移除：未完成。
- 生产发布与线上验收：未完成。

不得把规则固化、代码提交、构建通过、生产部署和线上验收混为一谈。
