#!/usr/bin/env node
/**
 * 一次性清理脚本：删除 org 下所有 npm 包的全部已发布版本。
 * 仅在 GitHub Actions 中以具备 packages:write 且对包有 admin 权限的 GITHUB_TOKEN 运行。
 */
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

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

const pkgJson = JSON.parse(readFileSync('package.json', 'utf8'))
console.log('Running from', pkgJson.name, 'in', process.cwd())

// 列出组织下所有 npm 包（分页）
const packages = []
for (let page = 1; ; page += 1) {
  const batch = await api(`/orgs/${org}/packages?package_type=npm&per_page=100&page=${page}`)
  packages.push(...batch)
  if (batch.length < 100) break
}
console.log(`Found ${packages.length} npm packages`)

let total = 0
for (const pkg of packages) {
  const versions = []
  for (let page = 1; ; page += 1) {
    const batch = await api(
      `/orgs/${org}/packages/npm/${encodeURIComponent(pkg.name)}/versions?per_page=100&page=${page}`,
    )
    versions.push(...batch)
    if (batch.length < 100) break
  }
  console.log(`Package ${pkg.name}: ${versions.length} version(s)`)
  for (const v of versions) {
    await api(`/orgs/${org}/packages/npm/${encodeURIComponent(pkg.name)}/versions/${v.id}`, {
      method: 'DELETE',
    })
    console.log(`  deleted ${pkg.name}@${v.name} (id=${v.id})`)
    total += 1
  }
}
console.log(`Done: deleted ${total} package version(s)`, execFileSync('date', { encoding: 'utf8' }).trim())
