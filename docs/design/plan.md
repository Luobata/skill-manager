# SkillMesh 设计计划

## Overview

- 日期：2026-07-28
- 优先级：P0
- 状态：设计完成，桌面端控制面开发中
- 目标：定义一个多 Agent、多目录、local-first 的 Skill 管理桌面应用，并提供可运行原型。

## Context links

- [功能设计](phase-01-functional-design.md)
- [原型设计](phase-02-prototype-design.md)
- [技术架构](phase-03-technical-architecture.md)
- [Claude-Kimi 页面任务书](claude-kimi-page-brief.md)
- [Claude-Kimi 评审摘要](claude-kimi-review.md)
- [交互原型](../../prototype/index.html)
- [设计系统](../../design-system/skill-manager/MASTER.md)

## Phases

| 阶段 | 交付物 | 状态 |
|---|---|---|
| 01 产品与领域 | 用户、范围、模型、流程、验收标准 | completed |
| 02 页面与交互 | IA、关键页面、状态、tokens、可运行原型 | completed |
| 03 技术架构 | 技术选型、模块、数据、事务、安全、路线图 | completed |
| 04 工程实现 | Tauri 工程、真实扫描、SQLite、监听与 Git 只读预检 | in progress |

## Guiding decisions

1. 逻辑 Skill 与物理目录副本分离，不能用一个 path 代表 Skill。
2. Agent 解析优先级由适配器描述；未知时明确显示“无法判定”。
3. 扫描是读操作；安装、更新、迁移都必须先预演再执行。
4. SQLite 保存可重建索引，lockfile 保存可移植的期望状态。
5. MVP 不执行 Skill 内容，也不读取用户会话正文。

## Success criteria

- 用户能在 3 分钟内完成首次扫描并理解重复/冲突。
- 任一写操作都能展示目标路径、变更文件和回滚点。
- 同一 Skill 在多目录、多 Agent 中的实际生效版本可解释。
- 原型在 1440px 完整展示，在 1024px 无关键功能丢失。

## Risks

- 各 Agent 目录规范与优先级并不统一。
- 软链接、网络盘和文件监听在各平台表现不同。
- Git 来源可能包含未信任内容或本地修改。

## Next steps

继续实现 Profile 期望状态、变更预演和可回滚写入事务；在此之前保持 Skill 文件完全只读。
