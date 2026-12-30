#!/usr/bin/env node
/**
 * 一次性清理脚本：按清单删除 org 下所有已发布的 npm 包版本。
 * 仅在 GitHub Actions 中以 GITHUB_TOKEN 运行（对工作流发布的包有 admin 权限）。
 */
import { readFileSync } from 'node:fs'

const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN
const org = process.env.GITHUB_ORG || 'dovetail-dev'
if (!token) throw new Error('需要 GH_TOKEN / GITHUB_TOKEN')

async function api(pathname, options = {}) {
  const res = await fetch(`https://api.github.com${pathname}`, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.headers || {}),
    },
  })
  const body = await res.text()
  let data = null
  try {
    data = body ? JSON.parse(body) : null
  } catch {
    data = body
  }
  if (!res.ok) {
    throw new Error(`${options.method || 'GET'} ${pathname} -> ${res.status} ${JSON.stringify(data)}`)
  }
  return data
}

const manifest = JSON.parse(readFileSync('.github/scripts/package-versions-to-delete.json', 'utf8'))
const entries = Object.entries(manifest)
console.log(`Loaded ${entries.length} packages, ${entries.reduce((n, [, vs]) => n + vs.length, 0)} versions`)

let deleted = 0
let failed = 0
for (const [name, versions] of entries) {
  for (const v of versions) {
    try {
      await api(`/orgs/${org}/packages/npm/${encodeURIComponent(name)}/versions/${v.id}`, {
        method: 'DELETE',
      })
      console.log(`deleted ${name}@${v.name} (id=${v.id})`)
      deleted += 1
    } catch (err) {
      console.error(`FAILED ${name}@${v.name}: ${err.message}`)
      failed += 1
    }
  }
}
console.log(`Done: deleted=${deleted}, failed=${failed}`)
if (failed > 0) process.exit(1)
