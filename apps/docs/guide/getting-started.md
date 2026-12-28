# 快速开始

## 前置条件

- Node.js >= 20，pnpm >= 12
- 一个 GitHub Personal Access Token（classic，勾选 **read:packages**），用于从 GitHub Packages 拉取 `@dovetail-dev/*` 包
- 后端 API（门户端 :8000 / 运营端 :8001），本地开发可通过 `/api` 代理访问

## 一键初始化宿主

```bash
# 门户端（租户门户）
npm create @dovetail-dev/app my-portal -- --target portal

# 运营台
npm create @dovetail-dev/app my-ops -- --target ops
```

脚手架会生成完整可运行的项目：

```
my-portal/
├── package.json        # 已带 dashboard 业务包依赖
├── vite.config.ts      # dovetailPreset + /api 代理
├── src/main.tsx        # DovetailApp 入口
├── index.html
├── tsconfig.json
├── .npmrc              # GitHub Packages registry 配置
└── README.md
```

也支持交互模式（省略参数运行即可），以及 `--port`、`--dir` 自定义。

## 配置包仓库权限

`.npmrc` 已指向 GitHub Packages，token 通过环境变量注入：

```bash
export NODE_AUTH_TOKEN=<你的 read:packages PAT>
```

或一次性写入 pnpm 配置：

```bash
pnpm config set //npm.pkg.github.com/:_authToken <你的 PAT>
```

## 安装与启动

```bash
cd my-portal
pnpm install
pnpm dev        # http://localhost:5180（ops 默认 5182）
```

## 登录体验

dev 环境默认对接本地后端代理：

- **门户端**：租户 `demo`，账号 `admin / Admin@123`
- **运营端**：账号 `ops_admin / Admin@123`

登录后即可看到由后端返回的动态菜单，概览页由 `portal-dashboard` / `ops-dashboard` 业务包渲染。

## 装一个新业务包

在宿主 `package.json` 的 `dependencies` 中声明即可，无需改任何代码：

```json
{
  "dependencies": {
    "@dovetail-dev/portal-logs": "^1.1.0"
  }
}
```

重新 `pnpm dev`，该包声明的页面会按权限码自动出现在菜单中。
