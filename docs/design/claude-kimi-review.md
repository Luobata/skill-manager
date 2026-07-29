# Claude-Kimi 页面设计评审摘要

## Overview

- 执行入口：本机 `claude-kimi` alias
- 日期：2026-07-28
- 输入：[页面任务书](claude-kimi-page-brief.md) + 用户参考图
- 用途：作为页面设计 Agent，提供独立的截图拆解、IA、页面规格与改进建议。

## 关键结论

Claude-Kimi 判断参考图的优点是 macOS 工具范式清晰：浅色侧栏、白色工作区、单一蓝色主操作、分段控件、hairline 边界和双行列表。核心不足是 Usage 只有计数，无法回答“Skill 住在哪里、哪个 revision 生效、被谁消费”。

它提出的签名组件是 **Location Rail**：

```text
[目录] ── [revision] ── [Agent 头像组]
```

版本分叉使用琥珀虚线，并为冲突行增加 3px 斜纹脊柱；该方案不只依赖颜色表达状态。

## 已采纳

1. Location Rail 固定为“目录 → revision → Agent”，并用于 Skills 行与详情位置列表。
2. 视图（列表/目录/Agent）与状态（全部/更新/冲突/停用）拆成两层控件。
3. 选中行后以批量工具栏替换搜索工具栏，避免布局跳动。
4. 冲突、漂移、更新、停用使用图标 + 文案 + 颜色；冲突额外使用条纹。
5. Sources 展示 owner/repo + ref/revision，不再只显示裸 hash。
6. Directories、Activity 成为一等页面；Conversations 不进入 MVP。
7. Inspector 保留列表上下文，并按 Overview / Locations / Agents 渐进披露。

## 调整后采纳

- Claude-Kimi 建议 Inspector 440px；原型使用 380px，以保留 1440px 下的表格可读宽度，打开后隐藏 Source 列。
- 它建议侧栏在 1024px 直接收成 64px；原型在 1024px 保留 216px，到 900px 再收成 72px，降低导航标签突然消失的成本。
- 它建议行高 64px；原型使用 82px，因为中英文描述、来源和路径轨道需要两行信息。
- 它提出最小点击区 40px；关键动作按 42–44px，实现密度与可用性的平衡。

## 未采纳

- 示例中的 182 Skills、5/6 Agents 等数字仅用于规格演示；原型统一为 8/3/4 的可核对样例数据。
- “Conversations” 与执行 Agent 会话超出 Skill 资产管理边界。
- 首版不实现任意第三方 Adapter 执行代码，也不自动合并本地修改。

## 对原型的实际影响

- `prototype/app.js` 的每行路径现在包含 6 位 revision 节点。
- `prototype/styles.css` 为冲突行加入斜纹脊柱和虚线路径。
- Skills 工具栏、状态层、批量态、详情标签与多页面结构均按评审结果整理。
- 设计系统明确拒绝自动生成的暗色玻璃态，改为参考图证据支持的浅色原生工具语言。
