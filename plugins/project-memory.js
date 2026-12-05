import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path"

const MEMORY_ROOT = process.env.KILO_PROJECT_MEMORY_ROOT || join(homedir(), ".config", "kilo", "project-memory")
const KILO_CONFIG_ROOT = join(homedir(), ".config", "kilo")
const MARKERS = [
  ".git",
  "pyproject.toml",
  "package.json",
  "Cargo.toml",
  "go.mod",
  "pom.xml",
  "build.gradle",
  "build.gradle.kts",
  "CMakeLists.txt",
  "composer.json",
  "Gemfile",
  "mix.exs",
  "Makefile",
]

function sh(cwd, args) {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5000,
      windowsHide: true,
    }).trim()
  } catch {
    return null
  }
}

function canonical(value) {
  let out = value
  // 路径不存在时拿不到 realpath 退回普通 resolve
  try {
    out = realpathSync.native(value)
  } catch {}
  out = resolve(out)
  if (process.platform === "win32") out = out.toLowerCase()
  return out.replace(/\\/g, "/").replace(/\/+$/, "")
}

function same(a, b) {
  return canonical(a) === canonical(b)
}

function inside(parent, child) {
  const rel = relative(canonical(parent), canonical(child))
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel))
}

function normalizeRemote(url) {
  if (!url) return null
  let out = url.trim()
  out = out.replace(/^([a-z+]+:\/\/)[^@/]+@/i, "$1")
  out = out.replace(/^([a-z+]+:\/\/)([^/]+)(.*)$/i, (_m, scheme, host, rest) => scheme.toLowerCase() + host.toLowerCase() + rest)
  out = out.replace(/^([^@]+@)([^:]+):(.+)$/, (_m, user, host, rest) => user + host.toLowerCase() + ":" + rest)
  out = out.replace(/\.git$/i, "").replace(/\/+$/, "")
  return out
}

function safeName(value) {
  return value
    .replace(/[^\p{L}\p{N}._-]+/gu, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 40) || "project"
}

function hasMarker(dir) {
  return MARKERS.some((name) => existsSync(join(dir, name)))
}

function shouldSkip(root) {
  const current = canonical(root)
  const home = canonical(homedir())
  const config = canonical(KILO_CONFIG_ROOT)
  const memory = canonical(MEMORY_ROOT)
  // 主目录 盘符根 全局配置目录和记忆目录本身都不算项目
  if (current === home) return true
  if (/^[a-z]:$/.test(current)) return true
  if (dirname(current) === current) return true
  if (current === config || current.startsWith(config + "/")) return true
  if (current === memory || current.startsWith(memory + "/")) return true
  // 工具目录 依赖目录 构建目录不算项目 避免随手打开文件就建记忆
  const blocked = [
    home + "/.vscode/extensions/",
    home + "/.vscode-insiders/extensions/",
    home + "/appdata/local/programs/",
    home + "/appdata/roaming/",
    home + "/.cache/",
    home + "/.local/",
    "/node_modules/",
    "/.venv/",
    "/venv/",
    "/dist/",
    "/build/",
    "/target/",
  ]
  const normalized = current + "/"
  if (blocked.some((part) => normalized.includes(part))) return true
  return false
}

function readMetaDir(id) {
  try {
    for (const entry of readdirSync(MEMORY_ROOT, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const file = join(MEMORY_ROOT, entry.name, "project.json")
      if (!existsSync(file)) continue
      try {
        const meta = JSON.parse(readFileSync(file, "utf8"))
        if (meta && meta.id === id) return join(MEMORY_ROOT, entry.name)
      } catch {}
    }
  } catch {}
  return null
}

function findDir(id) {
  try {
    for (const entry of readdirSync(MEMORY_ROOT, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name.endsWith(`-${id}`)) return join(MEMORY_ROOT, entry.name)
    }
  } catch {}
  return readMetaDir(id)
}

function readMeta(dir) {
  try {
    return JSON.parse(readFileSync(join(dir, "project.json"), "utf8"))
  } catch {
    return null
  }
}

// 已有项目优先复用：远端后加、远端改名、提交变化时都不重新换身份
// 多个目录指向同一项目时，远端匹配优先，其次首个提交，最后才是路径
function findExistingDir(root, remote, rootCommit) {
  let bestDir = null
  let bestScore = 0
  let bestTime = 0
  try {
    for (const entry of readdirSync(MEMORY_ROOT, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const dir = join(MEMORY_ROOT, entry.name)
      const meta = readMeta(dir)
      if (!meta) continue
      let score = 0
      if (remote && meta.remote && normalizeRemote(meta.remote) === normalizeRemote(remote)) score = 4
      else if (rootCommit && meta.rootCommit === rootCommit) score = 3
      else if (meta.root && canonical(meta.root) === canonical(root) && meta.remote) score = 2
      else if (meta.root && canonical(meta.root) === canonical(root)) score = 1
      const time = Date.parse(meta.updatedAt || "") || 0
      if (score > bestScore || (score === bestScore && score > 0 && time > bestTime)) {
        bestScore = score
        bestTime = time
        bestDir = dir
      }
    }
  } catch {}
  return bestScore > 0 ? bestDir : null
}

// 旧版按路径哈希建的目录 通过旧索引找回来 不批量重命名
function legacyDir(root) {
  try {
    const text = readFileSync(join(MEMORY_ROOT, "_index.md"), "utf8")
    const target = canonical(root)
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^-\s+\S+\s+(.+?)\s+->\s+(.+)$/)
      if (!match) continue
      if (canonical(match[1]) !== target) continue
      if (existsSync(match[2])) return match[2]
    }
  } catch {}
  return null
}

// project.json 只记录项目身份 不写记忆内容
function writeMeta(dir, project) {
  try {
    writeFileSync(
      join(dir, "project.json"),
      JSON.stringify(
        {
          id: project.id,
          name: project.name,
          root: project.root,
          remote: project.remote,
          rootCommit: project.rootCommit,
          updatedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
      "utf8",
    )
  } catch {}
}

function resolveProject(directory) {
  const cwd = directory ? resolve(directory) : null
  if (!cwd) return null

  let root = null
  const common = sh(cwd, ["rev-parse", "--path-format=absolute", "--git-common-dir"])
  if (common && basename(common) === ".git") {
    root = dirname(common)
  }
  if (!root) {
    const top = sh(cwd, ["rev-parse", "--show-toplevel"])
    if (top) root = top
  }
  if (!root) {
    if (hasMarker(cwd)) root = cwd
    else return null
  }
  if (shouldSkip(root)) return null

  let remote = sh(root, ["config", "--get", "remote.origin.url"])
  if (!remote) {
    const names = (sh(root, ["remote"]) || "").split(/\r?\n/).filter(Boolean)
    if (names.length) remote = sh(root, ["config", "--get", `remote.${names[0]}.url`])
  }
  const rootCommit =
    ((sh(root, ["rev-list", "--max-parents=0", "HEAD"]) || "").split(/\r?\n/).filter(Boolean).sort()[0]) || null

  // 已有目录优先复用，避免远端后加或改名导致同一项目换身份
  const existingDir = findExistingDir(root, remote, rootCommit)
  if (existingDir) {
    const meta = readMeta(existingDir) || {}
    const id = meta.id || createHash("sha1")
      .update(`path:${canonical(root)}`)
      .digest("hex")
      .slice(0, 8)
    const name = safeName(basename(root))
    const project = { root, id, name, dir: existingDir, remote, rootCommit }
    writeMeta(existingDir, project)
    return project
  }

  // 新项目才按远端、首个提交、路径的顺序生成身份
  const source = remote
    ? `remote:${normalizeRemote(remote)}`
    : rootCommit
      ? `commit:${rootCommit}`
      : `path:${canonical(root)}`
  const id = createHash("sha1").update(source).digest("hex").slice(0, 8)
  const name = safeName(basename(root))

  let dir = findDir(id) || legacyDir(root)
  if (!dir) dir = join(MEMORY_ROOT, `${name}-${id}`)

  const project = { root, id, name, dir, remote, rootCommit }
  if (existsSync(dir)) writeMeta(dir, project)
  return project
}

const states = new Map()

function stateFor(sessionID) {
  const key = sessionID || "default"
  if (!states.has(key)) states.set(key, { readme: false, progressRead: false, wroteProgress: false })
  return states.get(key)
}

const server = async ({ directory, worktree }) => {
  const project = resolveProject(directory || worktree)
  if (!project) return {}

  const readme = join(project.dir, "README.md")
  const progress = join(project.dir, "progress.md")
  const base = directory || worktree || project.root

  const fileOf = (args) => {
    if (!args) return null
    const value = args.filePath || args.path
    if (typeof value !== "string" || !value) return null
    return isAbsolute(value) ? value : resolve(base, value)
  }

  return {
    "experimental.chat.system.transform": async (_input, output) => {
      if (!output || !Array.isArray(output.system)) return
      const initialized = existsSync(readme) && existsSync(progress)
      const current = stateFor(_input && _input.sessionID)
      const lines = [
        "## 项目记忆 强制规则",
        "",
        `项目根：${project.root}`,
        `记忆目录：${project.dir}`,
        `状态：${initialized ? "已初始化" : "未初始化"}；本会话已读记忆：${current.readme && current.progressRead ? "是" : "否"}；已写进度：${current.wroteProgress ? "是" : "否"}`,
        "",
        "### 必须步骤",
        initialized
          ? `1. 先用 read 工具读取 ${readme} 和 ${progress}。`
          : `1. 先创建 ${readme} 和 ${progress}，写入项目路径和当前任务，再用 read 工具读取这两个文件。`,
        `2. 把本次任务和要新建的文件路径、用途写进 ${progress}。`,
        "3. 完成以上步骤后，才能修改项目代码。",
        "",
        "### 文件放置规则",
        "仓库只放项目交付物。",
        "临时脚本、日志、截图、分析、计划、文档草稿、示例，一律写到记忆目录。",
        "新建文件前，先在 progress.md 写清楚相对路径和用途；没登记的新文件会被拒绝。",
        "不要在 src、tests 等源码目录塞文档、临时文件、测试数据，除非任务明确要求。",
        "新建 .md、.txt、.log、.png、.tmp 等非代码文件，默认写记忆目录，除非任务明确要求放仓库。",
        "修改现有文件优先于新建文件；不要为以后可能用到提前建文件；不确定先问用户。",
        "任务结束时，列出本次新增文件的路径和用途，让用户核对。",
        "",
        "### 进展记录",
        "每阶段把进展、决策、踩坑写回 progress.md。",
        "用 read 工具读记忆，不要用 cat。",
        "只读查看或回答问题可以跳过；改项目代码前必须完成上面的记忆步骤。",
      ]
      const block = lines.join("\n")
      if (!output.system.some((item) => String(item).includes(project.dir))) output.system.push(block)
    },

    "tool.execute.before": async (input, output) => {
      if (input.tool !== "edit" && input.tool !== "write") return
      const abs = fileOf(output && output.args)
      if (!abs) return
      if (inside(project.dir, abs)) return
      // 记忆根目录下只允许写本项目目录 防止 AI 另建一份
      if (inside(MEMORY_ROOT, abs)) {
        throw new Error(`只能写本项目记忆目录：${project.dir}。`)
      }
      if (!inside(project.root, abs)) return

      const state = stateFor(input.sessionID)
      if (!existsSync(readme) || !existsSync(progress)) {
        throw new Error(`项目记忆未初始化。先创建 ${readme} 和 ${progress}，写入项目路径和当前任务，再改代码。`)
      }
      if (!state.readme || !state.progressRead) {
        throw new Error(`先 read ${readme} 和 ${progress}，再改代码。`)
      }
      if (!state.wroteProgress) {
        throw new Error(`先把本次任务写进 ${progress}，再改代码。`)
      }

      if (!existsSync(abs)) {
        const rel = relative(project.root, abs).replace(/\\/g, "/")
        const declared = readFileSync(progress, "utf8").replace(/\\/g, "/").toLowerCase()
        if (!declared.includes(rel.toLowerCase())) {
          throw new Error(`新文件没在 progress.md 登记。先在 ${progress} 写清楚 ${rel} 的用途，再创建。`)
        }
      }
    },

    "tool.execute.after": async (input) => {
      const abs = fileOf(input.args)
      if (!abs || !inside(project.dir, abs)) return
      const state = stateFor(input.sessionID)
      if (input.tool === "read") {
        if (same(abs, readme)) state.readme = true
        if (same(abs, progress)) state.progressRead = true
      }
      if (input.tool === "write" || input.tool === "edit") {
        if (same(abs, progress)) state.wroteProgress = true
        if (existsSync(project.dir)) writeMeta(project.dir, project)
      }
    },

    event: async ({ event }) => {
      if (!event || event.type !== "session.deleted") return
      const id = event.properties && (event.properties.sessionID || (event.properties.info && event.properties.info.id))
      if (id) states.delete(id)
    },
  }
}

export default { id: "project-memory", server }
