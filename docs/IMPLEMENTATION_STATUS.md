# 工程状态与部署边界

更新：2026-12-04

## 产品界面

- 唯一界面源文件：根目录 `screenwriter-ui.html`。
- Pages 根路径只发布由该文件生成的 `dist/index.html`。
- 旧 React/Vite 产品前端和第二套显示方案不属于当前架构。
- 当前 HTML 中仍有演示 MOCK API。真实认证、会话恢复、项目与材料数据等业务接入尚未完成；页面部署成功不代表业务功能已经生产可用。

## 服务端

- Cloudflare Workers + Hono 提供业务 API。
- PostgreSQL（Neon）保存账户、项目、创作材料、剧集、场次、人物、关系、伏笔和版本数据。
- `db/schema.sql` 描述完整数据库结构；`db/migrations/` 保存增量迁移。
- Worker API 与 Pages 前端是两个独立部署单元。

## 自动化验证

- `check:worker`：Worker TypeScript 类型检查、API 回归测试、迁移语句测试。
- `check:pages`：唯一 HTML 静态构建、安全头生成与产物一致性检查。
- `npm run check`：运行两组检查。
- CI 在 main 推送和 Pull Request 时运行。

## 部署边界

### Cloudflare Pages

- 工作流：`.github/workflows/deploy-screenwriter-ui.yml`。
- 修改唯一 HTML、静态构建脚本、Pages 安全头或相关依赖后推送到 main，自动发布 Pages。
- 只部署静态页面；不部署 Worker，不执行数据库迁移。
- 每次发布后清理旧 Pages 部署，仅保留当前通过 HTTP 验收的生产部署。

### Cloudflare Worker

- 工作流：`.github/workflows/deploy-worker.yml`。
- 通过 GitHub Actions 手动触发。
- 运行 Worker 检查、数据库迁移、配置 Worker Secrets、发布 Worker，并验证线上 API 健康状态。
- 不构建或发布 Pages。

## 尚未达到生产可用的事项

1. HTML 演示 MOCK 尚未替换为真实认证与会话恢复。
2. 项目创建、读取、更新、删除尚未从唯一 HTML 界面接入真实 Worker API。
3. 创作材料、剧集、场次、人物、人物关系、伏笔和版本管理尚未在唯一 HTML 界面重新构筑。
4. 自动保存、离线草稿、并发冲突处理和多端同步尚未在新界面实现。
5. DOCX、FDX、TXT、PDF 的真实导入导出尚未在新界面实现。
6. 新界面需要重新建立桌面/移动端浏览器回归、中文输入法、长文档压力、真实数据库端到端与跨设备验收。
7. 生产安全仍需完善：邮箱验证、密码重置、可靠的分布式速率限制、HttpOnly 安全会话/令牌轮换、账户删除、审计日志、备份恢复和密钥轮换。
