#!/usr/bin/env python3
# 模板静态校验 只依赖标准库
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AGENTS = ROOT / "AGENTS.md"
REGISTRY = ROOT / "scripts" / "placeholders.txt"

# 章节标题 少一个都算破坏模板骨架
REQUIRED_HEADINGS = [
    "# 全局记忆",
    "# 安全与发布",
    "# 环境清单",
    "# 技能激活规则",
    "# 记忆存放约定",
    "# 代码守则",
    "# Web 页面设计规则",
]

PLACEHOLDER = re.compile(r"\{\{([^{}\n]+)\}\}")
EMOJI = re.compile("[\U0001F300-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF]")
SECRET = re.compile(r"(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16})")
FORBIDDEN = ["file:///", ".copilot/instructions"]
# 本机独有环境信息 绝对用户路径 内网地址 主机名
LOCAL_PATH = re.compile(r"[A-Za-z]:\\+Users\\+|\b192\.168\.\d{1,3}\.\d{1,3}\b|\b10\.\d{1,3}\.\d{1,3}\.\d{1,3}\b")

errors = []


def check(name, ok, detail=""):
    if ok:
        print(f"通过 {name}")
    else:
        errors.append(f"{name} {detail}".strip())
        print(f"失败 {name} {detail}".strip())


def md_files():
    files = [AGENTS, ROOT / "README.md", ROOT / "DEVELOPER.md"]
    files.extend(sorted((ROOT / "examples").glob("*.md")))
    return files


def read_registry():
    items = {}
    for line in REGISTRY.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        name, _, desc = line.partition("|")
        items[name.strip()] = desc.strip()
    return items


def check_file(path):
    if not path.exists():
        errors.append(f"缺少文件 {path.relative_to(ROOT)}")
        return ""
    raw = path.read_bytes()
    rel = path.relative_to(ROOT)
    if raw.startswith(b"\xef\xbb\xbf"):
        errors.append(f"{rel} 带 BOM")
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        errors.append(f"{rel} 不是合法 UTF-8 {exc}")
        return ""
    for lineno, line in enumerate(text.split("\n"), 1):
        where = f"{rel}:{lineno}"
        if line != line.rstrip():
            errors.append(f"{where} 行尾有空白")
        if "\t" in line:
            errors.append(f"{where} 含制表符")
        if EMOJI.search(line):
            errors.append(f"{where} 含表情符号")
        if SECRET.search(line):
            errors.append(f"{where} 疑似泄露密钥")
        for bad in FORBIDDEN:
            if bad in line:
                errors.append(f"{where} 含禁止内容 {bad}")
        hit = LOCAL_PATH.search(line)
        if hit:
            errors.append(f"{where} 含本机独有环境信息 {hit.group(0)}")
    if "\r" in text:
        errors.append(f"{rel} 使用 CRLF 换行")
    return text


def main():
    texts = {}
    for path in md_files():
        text = check_file(path)
        if text:
            texts[path] = text

    check("文件齐全", len(texts) == len(md_files()))

    agents = texts.get(AGENTS, "")
    headings = [line.strip() for line in agents.splitlines()]
    for heading in REQUIRED_HEADINGS:
        check(f"章节 {heading}", heading in headings)

    found = set(PLACEHOLDER.findall(agents))
    registry = read_registry()
    check("注册表非空", bool(registry))
    check("占位符都在注册表", not (found - set(registry)), f"未登记 {sorted(found - set(registry))}")
    check("注册表占位符都被使用", not (set(registry) - found), f"未使用 {sorted(set(registry) - found)}")

    readme = texts.get(ROOT / "README.md", "")
    missing = [name for name in registry if "{{" + name + "}}" not in readme]
    check("README 覆盖全部占位符", not missing, f"缺少 {missing}")

    if errors:
        print()
        print(f"共 {len(errors)} 处问题")
        for err in errors:
            print(f"- {err}")
        return 1
    print()
    print("全部通过")
    return 0


if __name__ == "__main__":
    sys.exit(main())
