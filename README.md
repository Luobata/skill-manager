# SkillMesh

SkillMesh 是一个面向本地 AI Agent 的多目录 Skill 管理器。它把“逻辑 Skill、物理位置、内容 revision、使用它的 Agent”拆成可追踪对象，用于发现、去重、分配、更新、冲突处理和回滚。

当前仓库包含可运行的 macOS 桌面应用与早期高保真交互原型。桌面端已经具备 M2 控制面：真实目录扫描、SQLite Catalog、目录监听、Git Source 只读预检和持久化活动记录，同时仍不修改任何 Skill 文件。

## 运行 macOS App

环境要求：macOS 12+、Node.js 22.12+、pnpm 10+、Xcode Command Line Tools。仓库通过 `rust-toolchain.toml` 自动使用项目锁定的 Rust 工具链。

```bash
pnpm install
pnpm tauri dev
```

只运行浏览器预览：

```bash
pnpm dev
```

浏览器预览会展示明确标识的示例数据；Tauri App 才会调用 Rust 命令读取本机目录。

## 当前实现（M2 控制面）

- 自动发现 Codex、Claude Code、Claude-Kimi、OpenCode、Cursor、Gemini CLI 适配器及其默认根目录
- 支持通过 macOS 原生目录选择器添加额外 Skill 根目录
- Rust 端只读递归扫描 `SKILL.md`，解析 name、description、tags
- 对完整 Skill 目录生成 BLAKE3 内容指纹，将多个物理位置归并为逻辑 Skill
- 识别同名异内容 revision 冲突、只读位置与无法读取的路径
- Skills 支持搜索、状态筛选、按目录/按 Agent 分组和 Location Rail 检查器
- Agents 展示入口、默认根目录、Skill 映射和诊断结果
- Directories 明确控制下一次扫描的授权边界
- SQLite Catalog 持久化扫描快照、目录授权、来源和审计事件；启动时先展示缓存再 reconciliation
- 自定义目录和勾选状态可恢复，并以 450 ms 防抖监听变化后触发只读重扫
- Sources 可登记受限的 HTTPS / SSH Git URL，通过系统 `git ls-remote` 将 branch/tag/ref 解析为 commit
- Activity 展示最近的扫描、Source 保存和 Source 检查记录
- 浏览器示例数据回退、加载/错误/空状态、快捷打开与键盘操作

当前版本不包含 Git clone/checkout、文件写入或 Profile 应用。后续写入能力必须经过 `Preview → Apply → Verify → Rollback`。

## 安全边界

- WebView 没有通用文件系统权限；目录、数据库、监听和 Git 检查均收口到有类型的 Rust IPC 命令
- 拒绝扫描文件系统根目录和用户 HOME 本身
- 单次最多 16 个根目录；每个根目录限制深度和遍历条目数
- 单文件与单 Skill 哈希输入有体积上限
- 扫描忽略 `.git`、`node_modules`、`target`、`dist` 等构建目录
- Git Source 拒绝内嵌凭据、`file` / `ext` transport 和本地路径，禁用交互提示并设置 15 秒超时
- Catalog 使用 SQLite WAL；每次扫描在单个事务中替换规范化视图和缓存快照

## 验证与打包

```bash
pnpm build
pnpm test:rust
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
pnpm tauri build --bundles app
```

本地调试 `.app` 可使用：

```bash
pnpm tauri build --debug --bundles app --no-sign
```

## 查看早期原型

直接打开 `prototype/index.html`，或启动本地静态服务：

```bash
python3 -m http.server 4173 -d prototype
```

然后访问 `http://127.0.0.1:4173`。

原型覆盖：

- Skills 搜索、状态筛选、按目录/Agent 分组、批量选择
- Skill 详情抽屉与多目录“路径轨道”
- 导入、扫描、检查更新和命令面板
- Agents、Directories、Profiles、Sources、Activity、Settings 页面
- 1024px 退化布局、键盘焦点、reduced-motion 与状态反馈

## 设计文档

- [设计总览](docs/design/plan.md)
- [功能设计](docs/design/phase-01-functional-design.md)
- [原型与交互设计](docs/design/phase-02-prototype-design.md)
- [技术选型与系统架构](docs/design/phase-03-technical-architecture.md)
- [Claude-Kimi 页面任务书](docs/design/claude-kimi-page-brief.md)
- [Claude-Kimi 页面评审摘要](docs/design/claude-kimi-review.md)
- [设计系统](design-system/skill-manager/MASTER.md)

## 当前结论

- 产品形态：首发为原生打包的 macOS `.app` / `.dmg`，内核保留跨平台能力
- 推荐栈：Tauri 2 + React + TypeScript + Vite + Rust + SQLite
- MVP 原则：扫描默认只读；任何写入先生成计划；写入可审计、可回滚
- 核心差异：不是简单复制 Skill，而是解释每个 Agent 最终会解析到哪个版本
