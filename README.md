# 个人 AGENTS.md 与 Kilo 工具链

这里放我自己的 AI 编码规则、Kilo 项目记忆插件、斜杠命令和工作流说明。仓库内容已脱敏，复制后把占位符换成自己的环境。

> 免责声明：这些是个人偏好，不保证适合所有项目。复制前先读一遍，按自己的工具链调整。

## 仓库内容

| 路径 | 用途 |
| --- | --- |
| `AGENTS.md` | 全局规则，复制到 `~/.config/kilo/AGENTS.md` |
| `plugins/project-memory.js` | 项目记忆插件 |
| `PROJECT-MEMORY.md` | 插件说明、重启和迁移注意事项 |
| `commands/` | 斜杠命令，复制到 `~/.config/kilo/command/` |
| `agents/` | 自定义代理，复制到 `~/.config/kilo/agents/` |
| `config/kilo.example.jsonc` | 配置示例，按需合并到 `~/.config/kilo/kilo.jsonc` |
| `skills/README.md` | 依赖技能清单 |
| `examples/` | 环境和技能清单模板 |

## 快速开始

1. 把 `AGENTS.md` 复制到 `~/.config/kilo/AGENTS.md`。
2. 把 `plugins/project-memory.js` 复制到 `~/.config/kilo/plugins/project-memory.js`。
3. 把 `commands/` 复制到 `~/.config/kilo/command/`。
4. 把 `agents/` 复制到 `~/.config/kilo/agents/`。
5. 参考 `config/kilo.example.jsonc` 合并到 `~/.config/kilo/kilo.jsonc`。
6. 按 `skills/README.md` 安装依赖技能。
7. 重启 Kilo 或 VS Code。
8. 运行 `kilo debug info`，确认输出里有 `project-memory.js`。如果 `kilo` 不在 PATH，用 VS Code 扩展目录里的 `bin\kilo.exe debug info`。

Windows 的 `~` 对应 `%USERPROFILE%`，Linux 和 macOS 对应 `$HOME`。

## 工作流总览

下面是修正版流程图。门禁在每次 `edit` 和 `write` 前执行，不是开发前只检查一次。

```mermaid
flowchart TD
    A["你提出需求"] --> B["主智能体接收需求"]
    B --> C{"需求类型"}
    C -->|"只读问答"| D["分析并回答"]
    D --> Z["向你汇报"]
    C -->|"模糊需求或新功能"| E["加载 brainstorming"]
    E --> F["梳理需求"]
    F --> G["与你确认方案"]
    G --> H["方案确定"]
    C -->|"明确任务"| I{"是否多步骤"}
    I -->|"是"| J["加载 writing-plans"]
    I -->|"否"| K["确认改动范围"]
    J --> L["生成实施计划"]
    K --> L
    H --> M["你确认实施方案"]
    L --> M
    M --> N["读取项目记忆 README.md 和 progress.md"]
    N --> O["登记本次任务和新文件路径 更新 progress.md"]
    O --> P{"每次 edit/write 前门禁"}
    P -->|"未通过"| Q["拒绝并提示先补记忆"]
    Q --> N
    P -->|"通过"| R["主智能体组织开发"]
    R --> S["实施开发"]
    R --> T["代码审查 用户明确要求后"]
    R --> U["问题排查 加载 systematic-debugging"]
    S --> V["报告真实 Bug"]
    T --> V
    U --> V
    V --> W{"是否存在真实问题"}
    W -->|"有"| X["修复"]
    X --> Y["针对修改范围复审"]
    Y --> W
    W -->|"无"| AA["最终验证 编译 / Lint / 测试 / CI"]
    AA --> AB{"是否全部通过"}
    AB -->|"否"| AC["定位问题修复"]
    AC --> AA
    AB -->|"是"| AD["整理交付物 清理临时文件"]
    AD --> AE["更新项目记忆"]
    AE --> AF["向你汇报"]
    AF --> AG{"你检查交付结果"}
    AG -->|"符合"| AH["任务完成"]
    AG -->|"不符合"| R
```

### 原图需要修正的点

1. 门禁在每次 `edit` 或 `write` 前执行，不是开发前只检查一次。未通过会拒绝操作并回到读取记忆。
2. 新文件必须先在 `progress.md` 登记相对路径和用途，未登记的新文件会被拒绝。
3. 只读问答可以跳过记忆步骤，不会因为打开项目就强制建目录。
4. 多步骤任务才强制 `writing-plans`；单步骤任务确认改动范围即可。
5. 代码审查只有用户明确要求才开子智能体，不是默认自动审查。
6. 遇到异常先加载 `systematic-debugging`，不要直接猜修复。
7. 交付前必须编译、Lint、测试或 CI，没验证就明说没验证。
8. 交付前要整理交付物、清理临时文件、更新项目记忆、列出新增文件。
9. 贯穿规则：危险操作先问；测试默认不主动跑；UI 改动加载 `frontend-design` 和 `unslop`；网页验证用 `webapp-testing`；逆向先问再用 REA；上传和推送由用户决定。

## 项目记忆插件

### 它做什么

- 不自动给所有项目建目录。
- 只有 AI 真正要改代码时，才强制它先创建或读取项目记忆。
- 项目身份优先用 `origin` 远端，其次首个提交，最后才用路径。移动或改名项目后尽量复用同一个记忆目录。
- Agent Manager 的 worktree 会归并回主仓库，不会每个 worktree 建一个记忆。

记忆目录在 `~/.config/kilo/project-memory`，通常包含：

- `README.md`：项目路径和约定。
- `progress.md`：当前进度、下一步、阻塞、决策、踩坑。
- `project.json`：项目身份，插件自动写。

### 改代码前的门禁

`edit` 和 `write` 前检查：

- 写记忆目录：允许。
- 写其他项目的记忆目录：拒绝。
- 写项目仓库外的临时目录：允许。
- 写项目仓库内：
  - `README.md` 和 `progress.md` 必须存在。
  - 本会话必须用 `read` 工具读过这两个文件。
  - 本会话必须已经写过 `progress.md`。
  - 如果是新文件，相对路径必须已经出现在 `progress.md` 里。

缺任何一步直接报错。

### 文件放置规则

- 仓库只放项目交付物。
- 临时脚本、日志、截图、分析、计划、文档草稿、示例，一律写到记忆目录。
- 不要在 `src`、`tests` 等源码目录塞文档、临时文件、测试数据。
- 新建 `.md`、`.txt`、`.log`、`.png`、`.tmp` 等非代码文件，默认写记忆目录。
- 修改现有文件优先于新建文件。
- 不要为以后可能用到提前建文件。
- 不确定先问用户。
- 任务结束列出本次新增文件路径和用途。

### 已知限制

- 门禁只拦 `edit` 和 `write`。用 `bash` 直接写文件仍然能绕过。
- 门禁只能保证新文件先登记，不能判断内容语义。语义约束只能靠提示词。
- 非 Git 且没有标记文件的目录不会被识别为项目。
- 没有远端、也没有提交的非 Git 项目，移动后身份会变。

## 持久化与迁移

- 插件和提示词改完后必须重启 Kilo 或 VS Code，当前会话不会热加载。
- 记忆内容持久化在 `~/.config/kilo/project-memory`，重启不会丢。
- 每个会话的“已读记忆、已写进度”状态会重置，强制新会话重新读和写。
- 换机器不会自动同步，需要手动带走 `kilo.jsonc`、`AGENTS.md`、`plugins`、`project-memory`。
- 删除某个项目的记忆、停用插件的方法见 `PROJECT-MEMORY.md`。

## 技能依赖

`commands/` 和 `agents/` 依赖一些第三方技能。技能文件不随仓库分发，原因是个头大、许可证各不同。安装清单见 `skills/README.md`。

## 许可证

本仓库使用 MIT 许可证，详见 `LICENSE`。第三方技能和工具保留各自许可证与署名。
