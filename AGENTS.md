# 项目最高优先级约束（P0）：唯一 HTML 界面

唯一产品界面是根目录 screenwriter-ui.html。它是唯一视觉与交互基准，也是后续重建的唯一起点。

## 不可变更的产品决策

1. 仓库不得存在第二套产品 UI。此前 React 产品前端、React 页面、组件、路由、挂载入口、专属样式与构建链已经按项目所有者命令整体删除。
2. 不迁移、不兼容、不保留旧 React 页面，不得以备用入口、隐藏路由、旧版工作台、实验页面或平行实现重新引入。
3. 所有后续产品显示与交互，只能直接在 screenwriter-ui.html 上构筑。保留其原有页面视觉、布局、配色、组件与交互连续性；新增功能也必须属于这一套界面。
4. 旧 React 代码中的业务逻辑不构成必须保留的约束。后续业务能力按新的实现重新构筑，不得以迁移旧 React 页面或组件为由恢复第二套 UI。
5. 后端 Worker、数据库 schema/migrations、部署配置与密钥不属于 React UI，不得在 UI 清理中误删或破坏。
6. 生产构建必须以 screenwriter-ui.html 为唯一源文件，并将其原样复制为 Pages 的 dist/index.html。不得引入 Vite React 入口、React root 或额外产品页面。
7. 任何人或自动化代理不得擅自重建第二套 UI。只有项目所有者明确改变该决策，才允许讨论修改。

## 验收

- src/、React 依赖、React 插件、React 页面路由和 React 专属样式不存在。
- 生产产物 dist/index.html 与 screenwriter-ui.html 字节一致。
- 根路径只提供这一套 HTML 界面。
- Worker 与数据库后端独立保留。
- 未通过构建或线上验证的事项不得声称完成。
