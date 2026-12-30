#!/usr/bin/env node
/**
 * 发布后为本次发布的包创建 GitHub Release：
 * - 目标包来源：最近一次提交（HEAD）中 packages/<name>/package.json 有改动的包；若无（如空 [release] 提交），则取 packages/* 下全部包；
 * - tag / release 标题：`<包名>@<版本>`（与 changesets 约定一致）；
 * - release 正文：该包 CHANGELOG.md 中对应版本的段落；
 * - 已存在的同名 release 会跳过，可重复执行。
 *
 * 环境变量：GH_TOKEN 或 GITHUB_TOKEN、GITHUB_REPOSITORY（owner/repo）。
 * 本地演练：node .github/scripts/create-releases.mjs --dry-run
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'

const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN
const repo = process.env.GITHUB_REPOSITORY
const dryRun = process.argv.includes('--dry-run')

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

function targetPackageDirs() {
  const out = git(['diff', '--name-only', 'HEAD~1', 'HEAD', '--', 'packages'])
  const dirs = new Set()
  for (const file of out.split(/\r?\n/)) {
    const m = /^packages\/([^/]+)\/package\.json$/.exec(file.trim())
    if (m) dirs.add(m[1])
  }
  if (dirs.size > 0) return [...dirs].sort()
  // 空 [release] 提交或无版本提交改动时，为所有已声明版本的包创建 Release（脚本自身会跳过已存在的）
  return readdirSync('packages')
    .filter((d) => existsSync(`packages/${d}/package.json`))
    .sort()
}

function changelogSection(changelog, version) {
  const lines = changelog.split(/\r?\n/)
  const start = lines.findIndex((line) => line.trim() === `## ${version}`)
  if (start === -1) return null
  let end = lines.length
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s/.test(lines[i])) {
      end = i
      break
    }
  }
  return lines.slice(start, end).join('\n').trim()
}

async function api(pathname, options = {}) {
  const res = await fetch(`https://api.github.com${pathname}`, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  })
  if (res.status === 404) return { status: 404, data: null }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    throw new Error(`${options.method || 'GET'} ${pathname} -> ${res.status} ${JSON.stringify(data)}`)
  }
  return { status: res.status, data }
}

async function main() {
  if (!dryRun && (!token || !repo)) {
    throw new Error('需要 GH_TOKEN（或 GITHUB_TOKEN）与 GITHUB_REPOSITORY 才能创建 Release')
  }

  const commit = git(['rev-parse', 'HEAD'])
  const dirs = targetPackageDirs()
  if (dirs.length === 0) {
    console.log('No packages found, skip creating GitHub Releases')
    return
  }

  let created = 0
  let skipped = 0
  for (const dir of dirs) {
    const pkgDir = `packages/${dir}`
    const pkgPath = `${pkgDir}/package.json`
    if (!existsSync(pkgPath)) continue
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
    const version = pkg.version
    const tag = `${pkg.name}@${version}`

    const changelogPath = `${pkgDir}/CHANGELOG.md`
    if (!existsSync(changelogPath)) {
      console.warn(`Skip ${tag}: missing ${changelogPath}`)
      skipped += 1
      continue
    }
    const section = changelogSection(readFileSync(changelogPath, 'utf8'), version)
    if (!section) {
      console.warn(`Skip ${tag}: version ${version} not found in ${changelogPath}`)
      skipped += 1
      continue
    }

    if (dryRun) {
      console.log(`[dry-run] would create release ${tag} at ${commit.slice(0, 7)}`)
      console.log(section.split('\n').slice(0, 6).join('\n'))
      console.log('---')
      continue
    }

    const existing = await api(`/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`)
    if (existing.status === 200) {
      console.log(`Release ${tag} already exists, skip`)
      skipped += 1
      continue
    }

    const payload = {
      tag_name: tag,
      target_commitish: commit,
      name: tag,
      body: section,
      draft: false,
      prerelease: false,
    }
    const { data } = await api(`/repos/${repo}/releases`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    console.log(`Created release ${tag}: ${data.html_url}`)
    created += 1
  }

  console.log(`Done: created=${created}, skipped=${skipped}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
