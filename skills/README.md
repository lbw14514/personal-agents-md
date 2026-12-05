# 依赖技能

这些技能不随仓库分发。原因是第三方技能有各自许可证，而且体积可能很大。请按原项目许可证安装到 `~/.config/kilo/skills/<name>/SKILL.md`。

| 技能 | 用途 | 触发 |
| --- | --- | --- |
| `brainstorming` | 需求澄清 | 需求模糊、新功能、改行为 |
| `writing-plans` | 多步骤实施计划 | 多步骤任务动手前 |
| `systematic-debugging` | 根因定位 | 报错、测试失败、行为异常 |
| `test-driven-development` | TDD | 用户明确允许时 |
| `verification-before-completion` | 完成前验证 | 声称完成、修复、通过、提交前 |
| `frontend-design` | 视觉方向 | 新建或重塑 UI |
| `unslop` | 去 AI 味 | 大量 UI 修改后 |
| `webapp-testing` | 浏览器验证 | 本地网页功能、截图、日志 |
| `web-design-guidelines` | 可访问性与 UX 审查 | 审查页面 |
| `creo` | Creo 自动化 | PTC Creo 模型、参数、工程图 |
| `data-investigation` | notebook 数据分析 | `agents/data.md` 使用 |

## 说明

- `commands/` 里的命令只是加载对应技能的快捷入口，不包含技能本体。
- `agents/data.md` 需要 `data-investigation` 技能和 Jupyter 扩展。
- `frontend-design` 和 `webapp-testing` 目录里有 `LICENSE.txt`，安装或再分发时保留。
- 其他技能也请保留原作者署名和许可证。
