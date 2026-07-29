# Phase 02 — 原型与交互设计

## Context links

- [设计计划](plan.md)
- [功能设计](phase-01-functional-design.md)
- [可运行原型](../../prototype/index.html)
- [页面任务书](claude-kimi-page-brief.md)

## Overview

- 日期：2026-07-28
- 优先级：P0
- 状态：completed
- 目标视口：1440×960；最低完整桌面宽度 1024px。

## Key Insights

- 参考图采用 macOS 原生工具范式：固定侧栏、单层页面标题、分段控件、带工具栏的数据表。
- 优点是低学习成本和高信息密度；不足是 Agent/目录只显示计数，用户无法解释真实生效链。
- 本设计保留浅色原生感，把“目录 → Skill → Agent”画成路径轨道，成为产品识别特征。

## Reference image breakdown

- 约 20% 冷灰侧栏 + 80% 白色工作区；标题与三个主操作同排，只有 Import 使用系统蓝。
- 内容为 1px 边框、12–14px 圆角，依次是视图、搜索工具栏、表头和高行距列表。
- 字体接近 SF Pro；正文 14–16px、标题约 32px；状态用线性图标+文案，层级依靠背景与边线。

## Requirements

- 主任务一屏完成：定位 Skill、理解状态、查看生效链、发起动作。
- 主要控件可用 Tab/Enter/Space；Cmd/Ctrl+K 打开命令面板，Esc 逐层关闭。
- 异步动作提供 pending、success、partial、failed，不允许静默完成。
- 危险动作显示影响对象和可回滚性；状态同时使用图标、文案和颜色。

## Page map

`Skills → Inspector/Diff`；`Sources → Import/Detail`；`Agents → Detail/Diagnostics`；`Directories → Root/Scan`；`Profiles → Editor/Apply preview`；`Activity → Operation/Rollback`；`Settings → Security/Git/Watch/Backup`。

## Skills page specification

### Shell

- Sidebar：248px；品牌区 72px；Quick open 44px；导航行 40px；底部显示本地 Agent 健康。
- Header：最小 76px；左侧标题+上下文摘要，右侧 Import / Scan local / Refresh。
- Content：24px 外边距；单一 12px 圆角 surface，避免卡片套卡片。

### Surface layers

1. View bar（52px）：Skill list / By directory / By Agent；右侧显示扫描时间。
2. Status tabs（44px）：Healthy、Updates、Conflicts、Disabled，数字作为辅助。
3. Toolbar（56px）：搜索、筛选、检查更新；选择后替换成批量操作条。
4. Table header（40px）：Skill、Source、Route、Status、Action。
5. Row（76–88px）：名称/描述、来源/ref、路径轨道、明确状态、更多操作。

### Path rail — signature component

- 左节点代表物理目录数量，中段显示 canonical revision，右节点为 Agent 头像栈。
- 实线表示已解析且健康；琥珀虚线表示优先级冲突；灰色断线表示未监控/断链。
- 悬停显示完整路径和解析原因；点击打开 Inspector 的 Locations 标签。
- 不把多目录挤成标签海洋，默认只展示摘要“2 roots → 3 agents”。

### Inspector

- 宽 380px；≥1200px 推挤主内容，较窄时覆盖并加遮罩。
- Header：Skill、信任/状态、关闭；Tabs：Overview、Locations、Agents。
- Overview：effective revision、source、更新时间、描述和主要动作。
- Locations：按优先级排列路径，注明 managed/external/link、drift 与写权限。
- Agents：逐实例说明 effective / shadowed / ambiguous，并提供修复入口。

## Key interactions

- 搜索过滤名称/描述/标签/路径；Status 与 Filters 可叠加并显示可删除 chips，分组视图保留条件。
- Scan：确认根 → 进度 → 新增/变化/错误摘要；Import：来源 → 预检 → 目标/策略 → 计划 → 结果。
- Conflict：证据对比 → resolution scope → effective result → 应用。
- 批量栏只展示所有选中项共同支持的动作，不可用项说明原因。

## States

- First run/No results：解释只读扫描并提供扫描、添加目录、清除条件，不显示空白表。
- Loading/Partial：保留表头与 skeleton；按钮防重复；不可读根单列，健康结果仍可用。
- Offline/Destructive：显示缓存 revision 与检查时间；移除前说明受影响 Agent 和回滚点。

## Design tokens

| Token | Value | Usage |
|---|---|---|
| `bg-app` | `#F5F6F8` | 窗口背景 |
| `bg-surface` | `#FFFFFF` | 主 surface / modal |
| `text-strong` | `#171A1F` | 标题、核心值 |
| `text-muted` | `#64707D` | 元信息 |
| `border` | `#DDE1E6` | 结构边界 |
| `accent` | `#087EF5` | 唯一主操作、焦点 |
| `success/warn/danger` | `#16845B/#A86608/#C83C3C` | 状态，必须配文案/图标 |
| Font | `SF Pro` → `IBM Plex Sans` → system | 原生、紧凑 |
| Spacing | 4px 基准；8/12/16/24/32 | 密集工具布局 |
| Radius | 6 / 9 / 12 / 16px | 控件 / surface / modal |
| Motion | 150–220ms, ease-out | drawer、tabs、toast |

## Other page structures

- Agents/Directories：实例健康、根目录、解析模型与诊断；目录栈展示优先级、用途、Skill 数、监控和权限。
- Profiles/Sources：Agent/Roots/Skills 声明式编辑与 Apply preview；来源详情含 ref、信任、fetch log 和 pin commit。
- Activity/Settings：Operation 时间线、steps/snapshot/rollback；安全、Git、监控、备份独立分区。

## Responsive & accessibility

- 1200–1439px：隐藏描述第二行，Inspector 改 overlay。
- 1024–1199px：侧栏 216px，Source 合并到 Skill 次行，Route 保留。
- <1024px：视为辅助窗口；侧栏可折叠，表格转卡片，主操作收进 overflow。
- 点击目标最低 40px，关键动作 44px；焦点环 2px + 2px offset。
- 对比度目标 WCAG 2.2 AA；支持 200% 放大、reduced motion 和高对比模式。

## Architecture

原型为零依赖 HTML/CSS/JS：HTML 负责语义结构，CSS tokens 复用视觉规则，JS 仅模拟导航、筛选、分组、抽屉、对话框和异步反馈。

## Related code files

`prototype/index.html`、`prototype/styles.css`、`prototype/app.js`、`design-system/skill-manager/MASTER.md`。

## Implementation Steps

1. 搭建 shell、表格和 tokens；2. 实现路径轨道与详情；3. 补齐页面；4. 加交互和状态；5. 视觉/键盘复核。

## Todo list

- [x] 参考图拆解与核心页面
- [x] 交互、异常态、响应式与无障碍
- [x] 可运行原型
- [ ] 真实用户任务走查与设计迭代

## Success Criteria

原型可完成导航、筛选、打开详情、导入、扫描和批量选择；用户能在 5 秒内指出 Skill 的目录数、Agent 数与冲突状态。

## Risk Assessment

- 信息过密：以渐进式 Inspector 和列折叠缓解。
- 路径轨道新颖但可能不直观：首用 tooltip 与显式摘要并存。
- macOS 风格跨平台失真：保留产品 tokens，不复制平台专属控件行为。

## Security Considerations

路径展示默认缩写 home；截图/导出时可开启隐私模式。原型数据均为静态示例，不读取本机文件。

## Next steps

邀请目标用户完成“找出冲突并让 Claude-Kimi 使用指定版本”的任务测试。
