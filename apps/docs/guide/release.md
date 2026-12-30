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

1. 有待发布 changeset 时，`changeset version` 以 **version 直推 main** 的方式提交 `chore: version packages [skip ci]`（需要 `GITHUB_TOKEN`）；没有 changeset 时跳过此步，仍继续发布与创建 Release；
2. `changeset publish` 将所有 registry 上尚不存在的包版本发布到 GitHub Packages（`NODE_AUTH_TOKEN` 由内置 `GITHUB_TOKEN` 提供，仓库需配置 Packages 写权限）；
3. 为本次发布的包创建 GitHub Release：tag 与标题为 `<包名>@<版本>`（与 changesets 约定一致），正文取自该包 `CHANGELOG.md` 对应版本段落；已存在的 Release 会跳过。目标包取 HEAD 中 `package.json` 有改动的包，空 `[release]` 提交时取 `packages/*` 全部包。实现见 `.github/scripts/create-releases.mjs`，可本地用 `--dry-run` 预览。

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

## 发布前的文档检查（必做）

**发布版本（`[release]` / `workflow_dispatch`）或发布新包时，必须先检查是否需要更新或编写文档，需要则在同一发布提交中同步完成，不允许只发代码不发文档。** 逐项核对：

| 检查项                                                      | 触发条件                                  | 需要同步的内容                                                                                                               |
| ----------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `apps/docs/guide/packages.md`                               | 新增包、包职责或权限码变化                | 包清单行、权限码、说明与对应域文档链接                                                                                       |
| `apps/docs/.vitepress/config.mts`                           | 新包、新域或新文档页                      | 导航与 `/domains/` 侧边栏条目                                                                                                |
| `apps/docs/domains/<portal\|ops>/<frontend\|backend>/`      | 新业务包、新后端域、模块/接口/表/权限变化 | 按四象限模板新建或更新域文档（原理、逐模块职责、数据库表设计、接口清单、使用场景、协作、常见坑），并更新象限 `index.md` 索引 |
| `apps/docs/guide/architecture.md`、`authoring-a-package.md` | 装配机制、契约、认证策略或建包流程变化    | 对应章节与示例                                                                                                               |
| `apps/docs/guide/release.md`                                | 版本或发布流程本身变化                    | 本节与版本号规则                                                                                                             |
| 根 / 子项目 `AGENTS.md`                                     | 目录结构、端口、契约、发布约定变化        | 对应入口指引                                                                                                                 |

新包额外核对：

- `package.json` 的 `dovetail.targets` / `permissions` 与 `manifest.ts`、`views` 一致，且后端已注册相同权限码与菜单；
- 若适合暴露为 MCP 工具，按根 `AGENTS.md` 的 MCP 同步约定补齐 `task-workbench-mcp` 侧代码与 README 工具清单；
- 在对应象限新建一篇包级扫盲文档，并挂到侧栏与象限索引（可参照 `ops-dashboard`、`portal-task` 等既有文档）。

提交前验证文档站构建通过且无死链（输出目录用临时目录避免 safe-delete 冲突）：

```bash
pnpm -C apps/docs exec vitepress build --outDir ../../.tmp-vp-dist-release
```

## 已发布版本核对

Release 完成后到仓库 Actions 页确认 `Release` run 为 success，或直接查询：

```bash
npm view @dovetail-dev/core versions --registry https://npm.pkg.github.com
```
