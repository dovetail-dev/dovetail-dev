#!/usr/bin/env node
/**
 * Dovetail 脚手架：npm create @dovetail-dev/app <name> -- --target portal|ops
 * 零依赖，Node >= 20。
 *
 * 生成的项目自带 pnpm workspace 与一个本地示例业务包（packages/<target>-demo/），
 * 业务页面直接在该本地包的 src/pages/<feature>/ 下开发，宿主 src/ 只保留启动壳。
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import path from 'node:path'
import process from 'node:process'

/** 已发布版本（GitHub Packages），升级时同步 changeset */
const VERSIONS = {
  core: '^0.1.0',
  ui: '^0.1.0',
  dashboard: {
    portal: '^0.1.0',
    ops: '^0.1.0',
  },
}

const TARGETS = {
  portal: {
    title: 'Dovetail 门户',
    devTitle: 'Dovetail Portal',
    iconColor: '2563eb',
    port: 5180,
    proxy: 'http://127.0.0.1:8000',
    dashboard: '@dovetail-dev/portal-dashboard',
    clientId: 'web',
    tenantCode: 'demo',
    demoPermission: 'demo:welcome:list',
  },
  ops: {
    title: 'Dovetail 运营台',
    devTitle: 'Dovetail Ops',
    iconColor: '7c3aed',
    port: 5182,
    proxy: 'http://127.0.0.1:8001',
    dashboard: '@dovetail-dev/ops-dashboard',
    clientId: undefined,
    tenantCode: undefined,
    demoPermission: 'ops:demo:welcome:list',
  },
}

function parseArgs(argv) {
  const args = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--target' || a === '--port' || a === '--dir') {
      args[a.slice(2)] = argv[++i]
    } else if (a === '--help' || a === '-h') {
      args.help = true
    } else if (a.startsWith('--')) {
      args[a.slice(2)] = argv[++i]
    } else {
      args._.push(a)
    }
  }
  return args
}

function usage(code = 0) {
  console.log(`Dovetail app 脚手架（生成带本地工作区包的宿主项目）

用法：
  npm create @dovetail-dev/app <name> -- --target <portal|ops> [--port <n>] [--dir <base>]
  pnpm create @dovetail-dev/app <name> --target <portal|ops>

选项：
  --target  宿主类型：portal（租户门户）或 ops（运营台）
  --port    dev server 端口（默认 portal 5180 / ops 5182）
  --dir     项目生成的基目录（默认当前目录）
`)
  process.exit(code)
}

function ask(question, fallback) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close()
      resolve(answer.trim() || fallback)
    })
  })
}

function packageName(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function render(name, target, port) {
  const t = TARGETS[target]
  const demoPkg = `${target}-demo`
  const perm = t.demoPermission

  const viteConfig = `import { defineConfig } from 'vite'
import { dovetailPreset } from '@dovetail-dev/core/preset'

export default defineConfig({
  ...dovetailPreset({
    target: '${target}',
    compiler: true,
    permissionsOutput: 'dist',
  }),
  server: {
    port: ${port},
    proxy: {
      '/api': '${t.proxy}',
    },
  },
})
`

  const mainTsx = `import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { DovetailApp } from '@dovetail-dev/core'

// 设计系统 + 宿主壳样式（构建期可选包样式由各包自行注入）
import '@dovetail-dev/ui/tokens.css'
import '@dovetail-dev/ui/base.css'
import '@dovetail-dev/ui/components.css'
import '@dovetail-dev/core/shell.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DovetailApp
      options={{
        target: '${target}',
        title: '${t.title}',
        apiBase: '',${t.clientId ? `\n        clientId: '${t.clientId}',` : ''}${t.tenantCode ? `\n        defaultTenantCode: '${t.tenantCode}',` : ''}
      }}
    />
  </StrictMode>,
)
`

  const indexHtml = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23${t.iconColor}'/%3E%3Ctext x='16' y='21' font-family='system-ui' font-size='14' font-weight='600' fill='white' text-anchor='middle'%3EDT%3C/text%3E%3C/svg%3E" />
    <title>${t.devTitle}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`

  const rootPkg = {
    name,
    private: true,
    type: 'module',
    scripts: {
      dev: 'vite',
      build: 'vite build',
      preview: 'vite preview',
      typecheck: 'tsc --noEmit && pnpm -r typecheck',
    },
    dependencies: {
      [demoPkg]: 'workspace:*',
      [t.dashboard]: VERSIONS.dashboard[target],
      react: '^19.3.1',
      'react-dom': '^19.3.1',
    },
    devDependencies: {
      '@dovetail-dev/core': VERSIONS.core,
      '@dovetail-dev/ui': VERSIONS.ui,
      '@types/react': '^19.3.4',
      '@types/react-dom': '^19.3.0',
      'babel-plugin-react-compiler': '^1.0.0',
      typescript: '^5.9.3',
      vite: '^8.4.6',
    },
  }

  const tsconfig = {
    compilerOptions: {
      target: 'ES2022',
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      module: 'ESNext',
      moduleResolution: 'bundler',
      jsx: 'react-jsx',
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      verbatimModuleSyntax: true,
      isolatedModules: true,
    },
    include: ['src'],
  }

  const demoPkgJson = {
    name: demoPkg,
    version: '0.1.0',
    private: true,
    type: 'module',
    exports: {
      '.': './src/index.ts',
      './manifest': './src/manifest.ts',
    },
    scripts: {
      typecheck: 'tsc --noEmit',
    },
    peerDependencies: {
      '@dovetail-dev/core': VERSIONS.core,
      '@dovetail-dev/ui': VERSIONS.ui,
      react: '^19.0.0',
      'react-dom': '^19.0.0',
    },
    devDependencies: {
      '@dovetail-dev/core': VERSIONS.core,
      '@dovetail-dev/ui': VERSIONS.ui,
      '@types/react': '^19.3.4',
      '@types/react-dom': '^19.3.0',
      react: '^19.3.1',
      'react-dom': '^19.3.1',
      typescript: '^5.9.3',
    },
    dovetail: {
      package: true,
      targets: [target],
      permissions: [perm],
    },
  }

  const demoTsconfig = {
    compilerOptions: {
      target: 'ES2022',
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      module: 'ESNext',
      moduleResolution: 'bundler',
      jsx: 'react-jsx',
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      verbatimModuleSyntax: true,
      isolatedModules: true,
    },
    include: ['src'],
  }

  const demoIndexTs = `export { WelcomePage } from './views'
`

  const demoViewsTsx = `import { WelcomePage } from './pages/welcome/WelcomePage'

export { WelcomePage }
`

  const demoManifestTs = `import type { DovetailPackage } from '@dovetail-dev/core'
import { WelcomePage } from './views'

/**
 * 本地示例业务包：改名或替换成自己的业务域。
 * views 的 key、permissions、package.json 的 dovetail.permissions 三处权限码必须逐字一致，
 * 并与后端菜单/权限点一致；路由 path 由后端 /api/v1/auth/menus 下发，这里不写死。
 */
export default {
  id: '${demoPkg}',
  name: '${demoPkg}',
  version: '0.1.0',
  targets: ['${target}'],
  permissions: ['${perm}'],
  views: {
    '${perm}': WelcomePage,
  },
  pages: [{ permission: '${perm}', label: '示例页面', group: '示例' }],
} satisfies DovetailPackage
`

  const welcomePageTsx = `import { useDovetail } from '@dovetail-dev/core'
import { PagePanel } from '@dovetail-dev/ui'
import './welcome.css'

/** 示例页面：证明本地工作区包已被装配，确认后替换成真实业务页面。 */
export function WelcomePage() {
  const { target, auth, pages } = useDovetail()
  const user = auth.userInfo

  return (
    <PagePanel>
      <div className="dt-${demoPkg}-welcome">
        <h2>本地工作区包已装配</h2>
        <p>
          这是 packages/${demoPkg} 里的示例页面。修改它，或在 src/pages/ 下新建功能文件夹，
          即可开始开发自己的功能；页面通过 useDovetail() 获取 api、auth 与通知能力。
        </p>
        <dl className="dt-${demoPkg}-meta">
          <div>
            <dt>宿主端</dt>
            <dd>{target}</dd>
          </div>
          <div>
            <dt>当前账号</dt>
            <dd>{user?.username || '—'}</dd>
          </div>
          <div>
            <dt>已装配页面元信息</dt>
            <dd>{pages.length} 个</dd>
          </div>
        </dl>
      </div>
    </PagePanel>
  )
}
`

  const welcomeCss = `/* 示例页样式：前缀 dt-${demoPkg}-，颜色/圆角/字体一律用 --dovetail-* token，禁止硬编码 */
.dt-${demoPkg}-welcome {
  padding: 20px 24px;
  color: var(--dovetail-text);
  background: var(--dovetail-surface);
  border: 1px solid var(--dovetail-border);
  border-radius: var(--dovetail-radius-lg);
}
.dt-${demoPkg}-welcome h2 {
  margin: 0 0 8px;
  font-size: 18px;
}
.dt-${demoPkg}-welcome p {
  margin: 0 0 16px;
  color: var(--dovetail-text-muted);
  line-height: 1.6;
}
.dt-${demoPkg}-meta {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
}
.dt-${demoPkg}-meta > div {
  padding: 12px 14px;
  background: var(--dovetail-muted);
  border-radius: var(--dovetail-radius);
}
.dt-${demoPkg}-meta dt {
  margin-bottom: 4px;
  font-size: 12px;
  color: var(--dovetail-text-muted);
}
.dt-${demoPkg}-meta dd {
  margin: 0;
  font-weight: 600;
}
`

  const readme = `# ${name}

由 \`npm create @dovetail-dev/app\` 生成的 Dovetail ${t.title}宿主项目：pnpm workspace 根 + 宿主启动壳 +
一个可直接改写的本地业务包 \`${demoPkg}\`。

## 结构

\`\`\`
${name}/
├── package.json            # 宿主 + workspace 根；dependencies 里已声明本地包 workspace:*
├── pnpm-workspace.yaml     # packages: ['packages/*']
├── vite.config.ts          # dovetailPreset + /api 代理
├── src/main.tsx            # 宿主启动壳：只放入口，不放业务页面
└── packages/
    └── ${demoPkg}/
        ├── package.json    # dovetail.package=true，声明 targets 与 permissions
        ├── tsconfig.json
        └── src/
            ├── index.ts / manifest.ts / views.tsx
            └── pages/welcome/WelcomePage.tsx   # 页面 + 私有样式
\`\`\`

业务页面写在 \`packages/<域包>/src/pages/<feature>/\` 下。宿主 \`src/\` 不参与装配——构建期只会发现
\`packages/*\` 与 \`node_modules/@dovetail-dev/*\` 中声明了 \`dovetail.package\` 的包。

## 启动

\`\`\`bash
pnpm install
pnpm dev   # http://localhost:${port}
\`\`\`

> 安装 \`@dovetail-dev/*\` 需要 GitHub Packages 权限：在 GitHub 创建带 \`read:packages\` 的
> classic PAT，运行 \`pnpm config set //npm.pkg.github.com/:_authToken <PAT>\` 写入用户级配置。
> （不要把 token 写进项目 .npmrc——pnpm 会拒绝展开项目级环境变量凭据。）

## 让示例页面出现在菜单里

示例页声明的权限码是 \`${perm}\`。宿主只负责按权限码渲染组件，菜单与权限点由后端
\`/api/v1/auth/menus\` 下发：在后端注册该权限点并新增一条菜单（如 path \`/demo/welcome\`、
permission \`${perm}\`），授权给当前角色后重新登录，侧栏就会出现「示例页面」。

## 继续开发

- **写自己的页面**：在 \`packages/${demoPkg}/src/pages/\` 下按功能点新建文件夹，同步维护
  \`views.tsx\`、\`manifest.ts\` 与 \`package.json\` 的 \`dovetail.permissions\`（权限码逐字一致，
  并与后端菜单/权限点一致）；包名、目录名都可改成自己的域。
- **新增本地域包**：在 \`packages/\` 下照抄 \`${demoPkg}\` 骨架新建目录，宿主 \`package.json\` 加
  \`"<pkg>": "workspace:*"\`，\`pnpm install\` 后自动装配。
- **安装框架自带业务包**：宿主 \`package.json\` 的 \`dependencies\` 加 \`"@dovetail-dev/portal-logs"\`
  等版本依赖即可，装即装配。
- **对外发布本地包**：删除 \`private: true\`、改成带 scope 的包名并发布，宿主依赖改为版本号。
- **网络与样式**：一律用 \`useDovetail().api\` 调接口、\`var(--dovetail-*)\` token 写样式。
`

  const files = {
    'package.json': JSON.stringify(rootPkg, null, 2) + '\n',
    'pnpm-workspace.yaml': "packages:\n  - 'packages/*'\n",
    'vite.config.ts': viteConfig,
    'index.html': indexHtml,
    'tsconfig.json': JSON.stringify(tsconfig, null, 2) + '\n',
    '.npmrc': '@dovetail-dev:registry=https://npm.pkg.github.com\n',
    'README.md': readme,
    'src/main.tsx': mainTsx,
    [`packages/${demoPkg}/package.json`]: JSON.stringify(demoPkgJson, null, 2) + '\n',
    [`packages/${demoPkg}/tsconfig.json`]: JSON.stringify(demoTsconfig, null, 2) + '\n',
    [`packages/${demoPkg}/src/index.ts`]: demoIndexTs,
    [`packages/${demoPkg}/src/views.tsx`]: demoViewsTsx,
    [`packages/${demoPkg}/src/manifest.ts`]: demoManifestTs,
    [`packages/${demoPkg}/src/pages/welcome/WelcomePage.tsx`]: welcomePageTsx,
    [`packages/${demoPkg}/src/pages/welcome/welcome.css`]: welcomeCss,
  }
  return { files, demoPkg }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) usage()

  let name = args._[0]
  let target = args.target
  let port = args.port ? Number(args.port) : undefined

  const interactive = !target && process.stdin.isTTY
  if (!target && interactive) {
    console.log('选择宿主类型：')
    console.log('  1) portal  租户门户（OAuth 登录，代理 :8000）')
    console.log('  2) ops     运营台（独立登录，代理 :8001）')
    const pick = await ask('请输入 1 或 2 [1]: ', '1')
    target = pick === '2' ? 'ops' : 'portal'
  }
  if (!target) usage(1)
  if (!(target in TARGETS)) {
    console.error(`未知 target：${target}（可选 portal | ops）`)
    process.exit(1)
  }
  if (!name && interactive) {
    name = await ask(`项目名（默认 ${target}-app）: `, `${target}-app`)
  }
  if (!name) usage(1)
  name = packageName(name)
  if (!name) {
    console.error('项目名无效')
    process.exit(1)
  }

  const baseDir = path.resolve(args.dir || '.')
  const projectDir = path.join(baseDir, name)
  if (existsSync(projectDir) && readdirSync(projectDir).length) {
    console.error(`目录已存在且非空：${projectDir}`)
    process.exit(1)
  }

  const t = TARGETS[target]
  port = Number.isFinite(port) && port > 0 ? port : t.port
  const { files, demoPkg } = render(name, target, port)

  for (const [rel, content] of Object.entries(files)) {
    const filePath = path.join(projectDir, rel)
    mkdirSync(path.dirname(filePath), { recursive: true })
    writeFileSync(filePath, content)
  }

  console.log(`\n✅ 已生成 ${target} 宿主（含本地工作区包 ${demoPkg}）：${projectDir}\n`)
  console.log('下一步：')
  console.log(`  cd ${name}`)
  console.log('  pnpm install   # 需要 GitHub Packages read:packages 权限')
  console.log('  pnpm dev       # http://localhost:' + port)
  console.log(`\n业务页面写在 packages/${demoPkg}/src/pages/<feature>/ 下，宿主 src/ 只保留启动壳。`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
