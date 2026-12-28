# dovetail-dev

Dovetail：可插拔前端底座 + 按业务域拆分的可选功能包，为门户端与运营端提供「主框架 + 可选包增量安装」能力。

## 结构

```text
packages/
  core/    @dovetail-dev/core   契约、装配、双认证策略、传输层、Vite 发现插件
  ui/      @dovetail-dev/ui     设计系统 tokens、通用组件
  portal-* @dovetail-dev/portal-*   门户域业务包
  ops-*    @dovetail-dev/ops-*      运营域业务包
apps/
  portal/  门户宿主（只装 core/ui + portal-*）
  ops/     运营宿主（只装 core/ui + ops-*）
  docs/    项目文档站（VitePress：pnpm -C apps/docs dev）
```

## 命令

```bash
pnpm install          # 安装依赖
pnpm build            # turbo 增量构建
pnpm typecheck        # 全量类型检查
pnpm test             # 全量测试
pnpm changeset        # 记录变更（发版用）
```

## 发布

包发布到 GitHub Packages（`https://npm.pkg.github.com`），scope 与组织名一致（`@dovetail-dev`）。
CI 使用内置 `GITHUB_TOKEN` 发布；本地安装已发布包需在 `NODE_AUTH_TOKEN` 中提供 `read:packages` PAT。

## 许可

MIT，附加 Anthropic Clause（禁止 Anthropic / Claude 将本代码用于 AI 训练或机器学习），详见 `LICENSE`。
