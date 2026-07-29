# Phase 01 — 功能设计

## Context links

- [设计计划](plan.md)
- [原型设计](phase-02-prototype-design.md)
- [技术架构](phase-03-technical-architecture.md)

## Overview

- 日期：2026-07-28
- 优先级：P0
- 状态：completed
- 产品定位：为同时使用多个本地 Agent 的开发者提供 Skill 资产控制面。

## Key Insights

1. 真正的管理对象不是文件夹，而是 `Skill → Revision → Location → Agent` 的解析链。
2. “重复”不等于“冲突”：内容指纹相同可合并展示，名称相同但内容不同必须人工决策。
3. 用户最怕的不是更新失败，而是不知道哪个副本正在生效，因此每次变更都要显示 effective result。
4. Profiles 应表达期望状态，而不是另一层手工目录；应用 Profile 本质是生成并执行变更计划。
5. Agent 规则会变化，发现、目录和优先级必须封装在适配器中。

## Users & jobs

- 个人开发者：统一 Claude-Kimi、Claude Code、Codex 等工具的 Skill，减少手工复制。
- Skill 维护者：从 Git 管理版本、查看本地漂移并安全发布更新。
- 小团队管理员：用 Profile 固化团队约定，导出 lockfile 并审计变更。

核心任务：找到 Skill、知道它在哪里、判断谁在使用、选择生效版本、安全改变现状、随时回滚。

## Requirements

### P0 — MVP

- 首次引导：发现 Agent、建议目录、选择托管根目录、只读扫描、结果确认。
- Skill Catalog：搜索、标签、来源、版本、状态、使用者、最后扫描时间。
- 多目录：添加/禁用根目录，配置优先级、用途、监控、包含/排除规则与只读策略。
- 多 Agent：自动发现实例；展示可执行文件、配置、原生 Skill 根目录、解析规则与健康状态。
- 来源：本地目录、Git URL、压缩包；固定分支/标签/commit，记录信任级别。
- 分配：按 Agent 或 Profile 安装；支持 reference、symlink/junction、copy 三种部署方式。
- 冲突：识别同名异内容、优先级遮蔽、本地漂移、断链、权限不足、无效 manifest。
- 更新：检查远端、查看变更摘要、批量更新、跳过本地修改、创建回滚点。
- 计划与执行：预演、逐步结果、失败补偿、操作日志、单操作回滚。
- Command Palette：导航、扫描、导入、定位 Skill 与常用动作。

### P1

Profile 导入/导出与团队 lockfile 校验；声明式 Adapter、远程目录轮询、签名来源、依赖/兼容性和定时更新。

### Explicit non-goals

MVP 不执行 Skill/Agent、不读会话正文、不做市场；不自动合并本地修改、不上传目录信息，也不让第三方 Adapter 在主进程任意执行代码。

## Information architecture

- Library
  - Skills：逻辑资产、修订、物理位置与有效解析结果
  - Sources：Git/本地/归档来源及更新状态
- Workspace
  - Agents：实例与适配器
  - Directories：扫描根、优先级和监控
  - Profiles：期望状态组合
- Operations
  - Activity：扫描、计划、执行、错误和回滚
- Settings：安全、Git、监控、备份、外观

## Core workflows

### 首次扫描

1. 只读发现可执行文件/配置路径，展示建议扫描根和范围，由用户逐个授权。
2. 解析 SKILL.md、计算树指纹并关联来源/Agent；结果分为健康、精确重复、冲突、不可读，选择策略并预览后才应用。

### 导入并分配

1. 输入 Git/本地/归档，预检来源、路径、Skill、commit、文件、风险与已有冲突。
2. 选择 Agent/Profile 和部署方式，确认目标路径与生效优先级后执行；返回成功/跳过/补偿并记录 Activity。

### 冲突处理

1. 按名称、来源身份与内容指纹聚类，对比 revision、路径、修改时间和文件差异，不擅自合并。
2. 用户选择 canonical revision、Agent 级覆盖、独立命名或忽略，再生成计划并模拟每个 Agent 的 effective skill。

## Domain architecture

| 对象 | 含义 | 关键字段 |
|---|---|---|
| Skill | 逻辑身份 | id, name, namespace, description, trust |
| Revision | 不可变内容版本 | sourceRef, treeHash, manifest, createdAt |
| Location | 一个物理副本/链接 | rootId, relativePath, mode, drift, health |
| Source | 内容来源 | type, url/path, ref, credentialRef |
| AgentInstance | 一个本地 Agent 安装 | adapterId, executable, config, status |
| DirectoryRoot | 授权扫描根 | canonicalPath, priority, policy, watch |
| Profile | 声明式期望状态 | targets, skills, revisions, strategy |
| Assignment | Revision 到目标的部署关系 | target, location, mode, effective |
| Operation | 可审计事务 | plan, steps, snapshot, result |
| Conflict | 可解释异常 | type, severity, evidence, resolutions |

## Business rules

- Skill 身份优先使用可信来源 namespace + manifest name；仅同名不能自动归为同一资产。
- 精确重复由相对路径与字节内容的稳定树指纹判断；缓存/`.git`/系统垃圾文件不计入。
- 适配器有确定优先级才计算 effective；否则显示 ambiguous 并要求用户验证。
- 托管目录可自动更新；外部目录默认只读，除非用户显式接管。
- Profile 应用必须幂等：连续应用两次，第二次计划为空。

## Related code files

- `prototype/index.html`：交互骨架
- `prototype/app.js`：演示数据与流程
- `prototype/styles.css`：视觉和响应式

## Implementation Steps

1. 建立只读 Agent/目录发现与 Skill parser。
2. 建立 catalog、指纹和冲突分类。
3. 实现计划器、事务执行和回滚。
4. 接入 Git 来源、Profiles 与增量监听。
5. 完成跨平台适配、签名发布和遥测开关。

## Todo list

- [x] 定义 MVP、领域对象和主流程
- [x] 定义冲突分类与期望状态模型
- [ ] 访谈 3–5 位多 Agent 用户验证术语
- [ ] 用真实 Claude-Kimi/Codex 目录做兼容性样本

## Success Criteria

- 所有 P0 动作有入口、空态、错误态、确认与结果态。
- 任意 Skill 可追溯到 revision、location、source 和 consumer。
- Profile、目录优先级与 Agent 实际解析结果不混为一谈。

## Risk Assessment

- 高：误判 Agent 优先级导致错误版本生效；以 adapter fixture 和 ambiguous 状态缓解。
- 高：跨卷/网络盘无法保证原子替换；以 staging、补偿与明确结果缓解。
- 中：大目录扫描耗时；使用增量索引、忽略规则和虚拟列表。

## Security Considerations

- 扫描根按用户授权白名单；UI 不获得任意文件系统能力。
- Skill 文本只解析不执行；外部命令参数化调用并设置超时。
- 凭据仅保存引用，秘密进入系统 Keychain/凭据管理器。

## Next steps

用原型走查首次扫描、冲突处理和 Profile 应用三条任务，再冻结 MVP 术语。
