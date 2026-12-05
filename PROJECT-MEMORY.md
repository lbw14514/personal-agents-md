# 项目记忆插件说明

这个文件是给自己看的，防止时间久了忘记。

## 是什么

全局插件 `~/.config/kilo/plugins/project-memory.js` 会给每个真实项目在 `~/.config/kilo/project-memory` 下维护一个记忆目录。

记忆目录里通常有：

- `README.md`：项目路径和约定。
- `progress.md`：当前进度、下一步、阻塞、决策、踩坑。
- `project.json`：项目身份，插件自动写。

插件不自动给所有项目建目录。只有 AI 真正要改代码时，才会强制它先创建或读取记忆，并先把本次任务和要新建的文件路径、用途写进 `progress.md`。

## 两个必须记住的点

### 1. 改完插件或提示词要重启

当前正在运行的 Kilo 或 VS Code 会话不会热加载插件。

改完 `plugins/project-memory.js`、`kilo.jsonc` 或 `AGENTS.md` 后，需要重启 Kilo 或 VS Code，之后新开的会话才会生效。

### 2. 换机器不会自动同步

配置和记忆都在本机：

- `~/.config/kilo/kilo.jsonc`
- `~/.config/kilo/AGENTS.md`
- `~/.config/kilo/plugins`
- `~/.config/kilo/project-memory`

换机器时要手动把这四项带过去，否则插件不存在，记忆目录也不会跟过去。

## 身份怎么取

已有记忆目录优先复用，不会因为后来加了 remote、改了 remote 或提交变化就换目录。

匹配顺序：

1. remote 一致
2. 首个提交一致
3. 项目根路径一致

多个目录指向同一项目时，取匹配级别最高的；同级别取 `updatedAt` 更新的。只有全新项目才按 remote、首个提交、路径重新生成身份。

## 文件放置规则

- 仓库只放项目交付物。
- 临时脚本、日志、截图、分析、计划、文档草稿、示例，一律写到记忆目录。
- 新文件进仓库前，先在 `progress.md` 写清楚相对路径和用途。
- 不要在 `src`、`tests` 等源码目录塞文档、临时文件、测试数据。
- 不要再创建 `allow.txt`，白名单已经去掉。

## 怎么确认插件生效

在终端运行：

```powershell
kilo debug info
```

如果 `kilo` 不在 PATH，用 VS Code 扩展目录里的 `bin\kilo.exe debug info`。

输出里能看到：

```text
- file:///<你的配置目录>/plugins/project-memory.js
```

还可以看当前项目的记忆目录：

```text
~/.config/kilo/project-memory/<项目名>-<身份哈希>
```

## 怎么停用

临时停用：把 `kilo.jsonc` 里的 `plugin` 数组中 `project-memory.js` 那一项删掉，然后重启。

彻底删除：删掉插件文件或整个 `plugins` 目录，再删掉 `kilo.jsonc` 里的登记。记忆目录可以保留，也可以一起删。

注意：`AGENTS.md` 里关于项目记忆的规则也要一起改，否则 AI 还会按旧规则找记忆。
