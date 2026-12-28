#!/usr/bin/env node
/**
 * Dovetail 脚手架：npm create @dovetail-dev/app <name> -- --target portal|ops
 * 零依赖，Node >= 20。
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import path from 'node:path'
import process from 'node:process'

/** 已发布版本（GitHub Packages），升级时同步 .changeset */
const VERSIONS = {
  core: '^0.2.2',
  ui: '^1.0.0',
  dashboard: {
    portal: '^1.0.0',
    ops: '^1.1.0',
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
  console.log(`Dovetail app 脚手架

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
  const pkg = {
    name,
    private: true,
    type: 'module',
    scripts: {
      dev: 'vite',
      build: 'vite build',
      preview: 'vite preview',
      typecheck: 'tsc --noEmit',
    },
    dependencies: {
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
  const readme = `# ${name}

由 \`npm create @dovetail-dev/app\` 生成的 Dovetail ${t.title}宿主应用。

## 启动

\`\`\`bash
pnpm install
pnpm dev   # http://localhost:${port}
\`\`\`

> 安装 \`@dovetail-dev/*\` 需要 GitHub Packages 权限：在 GitHub 创建带 \`read:packages\` 的
> classic PAT，运行 \`pnpm config set //npm.pkg.github.com/:_authToken <PAT>\` 写入用户级配置。
> （不要把 token 写进项目 .npmrc——pnpm 会拒绝展开项目级环境变量凭据。）

## 装配

装包即装配：把 \`@dovetail-dev/portal-*\` / \`@dovetail-dev/ops-*\` 业务包加进
\`dependencies\`，构建期会自动发现并按权限挂载到动态菜单，无需手写路由。
API 通过 \`/api\` 代理到 \`${t.proxy}\`。
`
  return { viteConfig, mainTsx, indexHtml, pkg: JSON.stringify(pkg, null, 2) + '\n', readme }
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
  const { viteConfig, mainTsx, indexHtml, pkg, readme } = render(name, target, port)

  mkdirSync(path.join(projectDir, 'src'), { recursive: true })
  writeFileSync(path.join(projectDir, 'package.json'), pkg)
  writeFileSync(path.join(projectDir, 'vite.config.ts'), viteConfig)
  writeFileSync(path.join(projectDir, 'src', 'main.tsx'), mainTsx)
  writeFileSync(path.join(projectDir, 'index.html'), indexHtml)
  writeFileSync(
    path.join(projectDir, 'tsconfig.json'),
    JSON.stringify(
      {
        extends: undefined,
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
      },
      null,
      2,
    ) + '\n',
  )
  writeFileSync(
    path.join(projectDir, '.npmrc'),
    // 注意：不放 authToken——pnpm 拒绝在项目级 npmrc 中展开环境变量凭据，
    // 认证统一放在用户级配置（pnpm config set 或 ~/.npmrc）
    '@dovetail-dev:registry=https://npm.pkg.github.com\n',
  )
  writeFileSync(path.join(projectDir, 'README.md'), readme)

  console.log(`\n✅ 已生成 ${target} 宿主：${projectDir}\n`)
  console.log('下一步：')
  console.log(`  cd ${name}`)
  console.log('  pnpm install   # 需要 GitHub Packages read:packages 权限')
  console.log(`  pnpm dev       # http://localhost:${port}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
