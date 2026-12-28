import fs from 'node:fs'
import path from 'node:path'

const VIRTUAL_ID = 'virtual:dovetail-packages'
const RESOLVED_ID = '\0virtual:dovetail-packages'

/**
 * 发现 scope 下的候选包：
 * 1. pnpm workspace 本地包（cwd 下的 packages/*）
 * 2. node_modules/@dovetail-dev/*（发布后安装的包）
 * 仅收集 package.json 中 dovetail.package === true 的包。
 */
function discoverPackages(cwd, target) {
  const found = new Map()
  const read = (pkgFile, source) => {
    if (!fs.existsSync(pkgFile)) return
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'))
      const meta = pkg.dovetail
      if (!pkg.name || !meta?.package) return
      const targets = meta.targets || []
      if (target && targets.length && !targets.includes(target)) return
      if (!found.has(pkg.name)) {
        found.set(pkg.name, { name: pkg.name, permissions: meta.permissions || [], targets, source })
      }
    } catch { /* 忽略损坏的 package.json */ }
  }

  let dir = path.resolve(cwd)
  while (true) {
    const workspaceDir = path.join(dir, 'packages')
    if (fs.existsSync(workspaceDir)) {
      for (const entry of fs.readdirSync(workspaceDir)) {
        read(path.join(workspaceDir, entry, 'package.json'), 'workspace')
      }
      break
    }
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }

  dir = path.resolve(cwd)
  while (true) {
    const scopeDir = path.join(dir, 'node_modules', '@dovetail-dev')
    if (fs.existsSync(scopeDir)) {
      for (const entry of fs.readdirSync(scopeDir)) {
        read(path.join(scopeDir, entry, 'package.json'), 'node_modules')
      }
    }
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Dovetail 包发现插件（Vite）。
 *
 * - options.target：宿主端类型（portal | ops），用于过滤与权限清单输出；
 * - options.exclude：显式排除包名；
 * - options.permissionsOutput：权限清单输出路径，文件名自动带 target 后缀。
 */
export function dovetailPlugin(options = {}) {
  let permissions = []
  return {
    name: 'dovetail-package-discovery',
    enforce: 'pre',
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID
    },
    load(id) {
      if (id !== RESOLVED_ID) return
      const target = options.target
      const list = discoverPackages(process.cwd(), target).filter(
        (p) => !options.exclude?.includes(p.name),
      )
      permissions = [...new Set(list.flatMap((p) => p.permissions))].sort()
      const imports = list.map((p, i) => `import p${i} from '${p.name}/manifest'`).join('\n')
      return [
        imports,
        `export const packages = [${list.map((_, i) => `p${i}`).join(', ')}]`,
        `export const declaredPermissions = ${JSON.stringify(permissions)}`,
      ].join('\n')
    },
    closeBundle() {
      if (!options.permissionsOutput) return
      const target = options.target || 'app'
      const out = path.resolve(options.permissionsOutput, `dovetail-permissions-${target}.json`)
      fs.mkdirSync(path.dirname(out), { recursive: true })
      fs.writeFileSync(out, JSON.stringify(permissions, null, 2) + '\n', 'utf8')
    },
  }
}
