# 项目工程约束

## 唯一产品界面

- 根目录 `screenwriter-ui.html` 是唯一产品界面和唯一前端源文件。
- 不得新增第二套 UI、备用工作台、隐藏路由或平行前端。
- 所有界面功能直接在唯一 HTML 上实现；不恢复 React/Vite 应用。

## 部署边界

- Cloudflare Pages 只负责静态 HTML 发布。
- Cloudflare Worker 只负责业务 API。
- Pages 工作流不得迁移数据库或部署 Worker。
- Worker 工作流不得构建或发布 Pages。
- 数据库 schema 与迁移是 Worker 业务数据层的一部分，不得在界面清理时删除。

## 构建约束

- Pages 构建只读取 `screenwriter-ui.html` 和 `public/` 中的静态配置。
- 构建生成的文件只能写入 `dist/`，不得改写源文件。
- `dist/index.html` 必须与 `screenwriter-ui.html` 完全一致。
- CSP 哈希在构建时生成到 `dist/_headers`，源 `public/_headers` 只保留策略模板。
- 不允许用追加覆盖的方式修复架构问题；应修改唯一权威源。

## 验收

- `npm run check` 必须通过。
- Pages 与 Worker 的部署、验证相互独立。
- 未完成真实线上验证的功能不得声明完成。
