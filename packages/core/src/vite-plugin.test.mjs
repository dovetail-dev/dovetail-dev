import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { dovetailPlugin } from './vite-plugin.mjs'

const RESOLVED = '\0virtual:dovetail-packages'

let tmp
const originalCwd = process.cwd()

function writePkg(dir, name, dovetail) {
  const pkgDir = path.join(tmp, dir)
  fs.mkdirSync(pkgDir, { recursive: true })
  fs.writeFileSync(path.join(pkgDir, 'package.json'), JSON.stringify({ name, dovetail }), 'utf8')
  return pkgDir
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dt-plugin-'))
  process.chdir(tmp)
})

afterEach(() => {
  process.chdir(originalCwd)
  fs.rmSync(tmp, { recursive: true, force: true })
})

function loadVirtual(target) {
  const plugin = dovetailPlugin({ target })
  const resolved = plugin.resolveId('virtual:dovetail-packages')
  expect(resolved).toBe(RESOLVED)
  return plugin.load(RESOLVED)
}

describe('dovetailPlugin', () => {
  it('按 target 装配包并输出权限清单', () => {
    writePkg('packages/portal-dashboard', '@dovetail-dev/portal-dashboard', {
      package: true,
      targets: ['portal'],
      permissions: ['dashboard:view'],
    })
    writePkg('packages/ops-tenant', '@dovetail-dev/ops-tenant', {
      package: true,
      targets: ['ops'],
      permissions: ['ops:tenant:list'],
    })

    const code = loadVirtual('portal')
    expect(code).toContain('@dovetail-dev/portal-dashboard/manifest')
    expect(code).not.toContain('@dovetail-dev/ops-tenant')
    expect(code).toContain('["dashboard:view"]')
  })

  it('node_modules 内已安装的包同样被发现', () => {
    writePkg('node_modules/@dovetail-dev/portal-users', '@dovetail-dev/portal-users', {
      package: true,
      targets: ['portal'],
      permissions: ['system:user:list'],
    })
    const code = loadVirtual('portal')
    expect(code).toContain('@dovetail-dev/portal-users/manifest')
  })

  it('closeBundle 输出带 target 后缀的权限清单', () => {
    writePkg('packages/ops-rbac', '@dovetail-dev/ops-rbac', {
      package: true,
      targets: ['ops'],
      permissions: ['ops:role:list', 'ops:menu:list'],
    })
    const plugin = dovetailPlugin({ target: 'ops', permissionsOutput: tmp })
    plugin.load(RESOLVED)
    plugin.closeBundle()
    const file = path.join(tmp, 'dovetail-permissions-ops.json')
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual(['ops:menu:list', 'ops:role:list'])
  })

  it('exclude 过滤包名', () => {
    writePkg('packages/portal-dashboard', '@dovetail-dev/portal-dashboard', {
      package: true,
      targets: ['portal'],
      permissions: ['dashboard:view'],
    })
    const plugin = dovetailPlugin({ target: 'portal', exclude: ['@dovetail-dev/portal-dashboard'] })
    const code = plugin.load(RESOLVED)
    expect(code).not.toContain('portal-dashboard')
  })
})
