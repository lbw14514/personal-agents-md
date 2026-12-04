# 第二部分 开发者

本文件说明仓库结构 以及维护这份模板时必须遵守的约定

## 目录结构

| 路径 | 作用 |
| --- | --- |
| `AGENTS.md` | 模板本体 使用者直接复制这个文件 |
| `README.md` | 面向使用者的说明与占位符表 |
| `DEVELOPER.md` | 本文件 |
| `examples/environment.example.md` | 环境清单脚手架 |
| `examples/skills.example.md` | 技能激活规则脚手架 |
| `scripts/check.py` | 模板静态校验 只依赖 Python 标准库 |
| `scripts/placeholders.txt` | 占位符注册表 校验脚本的唯一数据源 |
| `.github/workflows/ci.yml` | 每次 push 与 PR 跑校验 |

## 修改模板的规矩

- 章节标题是 CI 校验锚点 不要删除或改名
- 新增占位符必须同时改三处 `AGENTS.md` `scripts/placeholders.txt` `README.md` 占位符表 漏一处 CI 直接红
- 不写死个人路径 账号 邮箱 密钥 令牌 校验脚本会拦
- 不上传本机独有环境 绝对路径 用户名 主机名 内网地址 一律占位符化
- 中文写作 不加表情 非必需标点省略
- 示例文件只放结构 不放真实数据
- 规则宁缺毋滥 能一句话说清就别写一段

## 本地校验

```bash
python scripts/check.py
```

校验项 编码 BOM 换行 行尾空白 制表符 表情符 敏感信息 章节标题 占位符注册表与 README 一致性

## CI

`.github/workflows/ci.yml` 在 push 和 pull request 时执行同一份校验 不绿不许合

## 提交

一个提交一个主题 中文说明 不混入无关改动

## 许可证

MIT 见 `LICENSE`
