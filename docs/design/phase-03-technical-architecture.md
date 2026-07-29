# Phase 03 — 技术选型与系统架构

## Context links

- [设计计划](plan.md)
- [功能设计](phase-01-functional-design.md)
- [Tauri architecture](https://v2.tauri.app/concept/architecture/)
- [Tauri capabilities](https://v2.tauri.app/security/capabilities/)
- [SQLite transactional](https://www.sqlite.org/transactional.html)
- [notify crate](https://docs.rs/notify/latest/notify/)

## Overview

- 日期：2026-07-28
- 优先级：P0
- 状态：completed
- 架构类型：local-first、单机桌面应用、声明式期望状态 + 事务式执行。

## Key Insights

- 产品需要深度访问本地目录、文件监听、Git、原子替换和系统凭据，纯 Web/PWA 不合适。
- UI 是数据密集型管理台，Web 技术开发效率高；高风险文件操作必须留在受控原生层。
- 数据库是索引而非唯一真相；真实文件 + portable lockfile 才是可恢复来源。

## Technology decision

| Layer | Choice | Why |
|---|---|---|
| Desktop shell | Tauri 2 | 系统 WebView + Rust；跨平台；Capabilities 可收窄前端权限 |
| UI | React + TypeScript | 组件化适合表格、抽屉、对话框和多状态交互 |
| Build | Vite | 快速开发/HMR，生产输出静态资产，适配 Tauri |
| UI primitives | Radix Primitives + Lucide SVG | 无样式可访问组件与一致线性图标；视觉由自有 tokens 控制 |
| Styling | CSS Modules + CSS custom properties | 精确复刻桌面密度，避免运行时 CSS 和全局类冲突 |
| Async cache | TanStack Query | 统一 Rust command 查询、失效、重试与后台刷新；UI 临时态留在组件内 |
| Native core | Rust | 路径、扫描、哈希、计划器、事务、Git 子进程和安全边界 |
| Database | SQLite + rusqlite | 单文件、零服务、事务可靠；仅由 Rust 层访问 |
| File watch | notify + debounce + reconciliation | 原生事件提速；周期全量校验弥补漏事件/网络盘限制 |
| Hash | BLAKE3 tree digest | 快速内容寻址；相对路径与原始字节共同参与 |
| Git | 系统 Git，参数数组调用 | 复用用户 SSH/credential helper；避免自己实现认证 |
| Portable state | versioned `skill-manager.lock.json` | 可 review、可导出、可由数据库重建 |
| Tests | cargo test/proptest + Vitest/RTL + Playwright | 覆盖规划器不变量、UI 状态和关键任务流 |

不选择 Electron：它在 JS/Node 团队中仍是可行备选，但本产品的核心风险集中在文件系统边界，Tauri 的 Rust 核心与 capability model 更匹配。若团队无法维护 Rust，才以 Electron 主进程 + 严格 contextBridge 作为降级 ADR。

## Architecture

```text
React UI ─ typed commands/events → Rust application services
  ├─ Discovery / Catalog / Resolver
  ├─ Planner / Executor / Sources / Watcher
  └─ authorized roots + Git cache
     SQLite index/audit + lockfile/snapshots
```

## Agent adapter contract

每个内置 Adapter 提供：`detect()`、`roots(instance)`、`resolutionModel()`、`validateSkill()`、`planDeployment()`、`diagnostics()`。

- MVP 内置 Claude-Kimi/Claude Code/Codex；fixtures 固化已验证的目录与优先级。
- 若 Agent 规则无法确定，Adapter 返回 `ambiguous`，UI 不伪造 effective 结论。
- P1 自定义 Adapter 只允许声明式路径模板、manifest 规则和部署能力；任意可执行插件另行沙箱设计。

## Data model

SQLite 表：`skills`、`revisions`、`locations`、`sources`、`agents`、`agent_roots`、`profiles`、`profile_skills`、`assignments`、`conflicts`、`operations`、`operation_steps`。

关键约束：

- `revision.tree_hash` 唯一标识内容，不把 mtime 当身份。
- `location(root_id, relative_path)` 唯一；保存 canonical path 用于越界检查。
- `operation` 保存输入快照、计划 hash、状态和 rollback snapshot。
- lockfile 只保存 source pin、Profile 期望状态和策略，不保存绝对 home 路径或秘密。

## Scan & resolve pipeline

1. Canonicalize 授权根并应用 ignore/include，拒绝不存在、循环链接和越界路径。
2. 校验 manifest、计算 tree digest；Adapter 关联 Agent/precedence，Resolver 分类 duplicate/collision/shadowed/drift/broken/invalid。
3. 单个 SQLite transaction 发布新扫描视图；完成前继续读取旧视图。

文件事件只是“需要重新扫描”的提示，不直接改 catalog。事件按根目录 300–500ms 合并，网络盘或异常 watcher 使用轮询，并定期全量 reconciliation。

## Transaction executor

```text
actual snapshot → deterministic plan → user approval → root locks
→ stage on target filesystem → validate/hash → atomic rename where possible
→ update index/audit → release locks
                     ↘ failure: compensate + preserve evidence
```

- 跨卷复制无法承诺原子性，计划中必须标记并使用 copy-verify-swap + 补偿。
- 更新遇到 managed clean 可替换；external 或 drift 默认停止，绝不自动覆盖。
- rollback snapshot 使用内容寻址，保留数量/时长可配置；清理前确认无引用。
- Planner 必须 deterministic、idempotent；相同 actual + desired 产生相同 plan hash。

## IPC & security

- 前端只调用 `scan_roots`、`preview_apply_profile` 等业务命令；不暴露通用 read/write/shell/SQL，路径在 Rust 二次校验。
- Git 参数化且限制协议/目录/输出/超时；不可信 Skill 有体积/深度/文件数限制，禁 hooks 并防 Zip Slip。
- 秘密进系统凭据库；更新包签名；SQLite 只存引用，默认不收集路径、Skill 名称或会话内容。

## Performance targets

- 10,000 个 location 冷扫描 p95 < 8s，增量变化显示 p95 < 1s（本地 SSD 基准）。
- 搜索/筛选 p95 < 100ms；列表 >200 行虚拟化；UI 主线程单任务 <50ms，扫描/哈希/Git 在 Rust worker。
- 启动先展示 SQLite 快照，后台 reconciliation，不用全量扫描阻塞首屏。

## Repository layout

```text
src/{components,features,lib/ipc}/   React UI + typed client
src-tauri/src/domain/                entities and rules
src-tauri/src/services/              discovery/catalog/resolver/planner/executor
src-tauri/src/adapters/              claude_kimi/claude_code/codex
src-tauri/migrations/ + fixtures/    schema + cross-platform cases
```

## Implementation Steps

1. M0 shell + read-only fixtures；2. M1 discovery/scan/catalog；3. M2 resolver/UI；4. M3 planner/executor/rollback；5. M4 Git/Profile/watch；6. M5 cross-platform hardening/signing。

## Todo list

- [x] 选型、边界、数据和事务模型
- [x] 安全与性能目标
- [ ] Spike：macOS/Windows symlink 权限与跨卷补偿
- [ ] Spike：Claude-Kimi/Codex 真实解析优先级
- [ ] 建立 ADR 与威胁模型后再实现写路径

## Success Criteria

- 数据库可删除重建且不丢期望状态；所有写操作可预演和审计。
- 同一计划重复执行不会新增副本；失败注入后文件与索引一致或明确 partial。
- 无通用 shell/文件系统权限暴露给 WebView；跨平台 fixtures 全通过。

## Risk Assessment

- Rust 学习成本：核心 API 小型化、fixtures/ADR 和清晰前后端边界缓解。
- watcher 不可靠：事件提示 + reconciliation，而非事件即真相。
- Git/路径差异：系统 Git、canonical path、平台 CI 与故障注入。

## Security Considerations

首个可写版本前完成 STRIDE 威胁建模；将 source trust、archive traversal、symlink escape、command injection、rollback tampering 设为发布门禁。

## Next steps

先实现只读 M1，使用真实目录验证领域模型；未通过前不开放安装/更新写入。
