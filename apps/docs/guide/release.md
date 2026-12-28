# 发布流程

## 版本策略

Changesets 管理：合并到 `main` 前需附 changeset（`pnpm changeset`）。**发布是显式动作**：日常 push 不会发版，只有携带 `[release]` 标记的提交或手动触发时，Release 工作流才会 bump 版本并发布到 GitHub Packages。changeset 可以持续积累，想发的时候一次发掉。

## CI（.github/workflows/ci.yml）

PR 触发：

1. `pnpm turbo run typecheck test build`（Turborepo 增量缓存）
2. **changeset 门禁**：没有 changeset 的 PR 会失败，防止漏发版本

## Release（.github/workflows/release.yml）

单人仓库模式（组织禁止 Actions 创建 PR）。**两种触发方式**：

1. 提交信息包含 `[release]`（推荐：`git commit --allow-empty -m "chore: release [release]"` 后 push）；
2. GitHub Actions 页面手动 Run workflow（`workflow_dispatch`）。

触发后同一 run 内：

1. `changeset version` 以 **version 直推 main** 的方式提交 `chore: version packages [skip ci]`（需要 `GITHUB_TOKEN`）；
2. `changeset publish` 发布变更包到 GitHub Packages（`NODE_AUTH_TOKEN` 由内置 `GITHUB_TOKEN` 提供，仓库需配置 Packages 写权限）。

版本号规则：`patch` / `minor` / `major` 由 changeset 声明决定；新包首个 changeset 会把 `0.1.0`/`1.0.0` 提到相应版本。

## GitHub Packages 安装规则

- scope 必须与 GitHub 组织同名（`@dovetail-dev`），否则无法发布到组织空间；
- **发布**：CI 用内置 `GITHUB_TOKEN`，无需额外配置；
- **安装**：私有包需要带 `read:packages` 的 PAT（见[快速开始](./getting-started)）。

## 发布一条龙（本地视角）

```bash
pnpm changeset          # 1. 声明变更（选包 + bump 类型 + 描述）
git commit && git push  # 2. 推送后 CI 校验（不发版）
# 3. 需要发布时：
git commit --allow-empty -m "chore: release [release]" && git push
git pull                # 4. 拉回自动生成的 version commit
```

## 已发布版本核对

Release 完成后到仓库 Actions 页确认 `Release` run 为 success，或直接查询：

```bash
npm view @dovetail-dev/core versions --registry https://npm.pkg.github.com
```
