# 门户前端功能包总览

门户宿主 `apps/portal` 运行在 `:5180`，`/api` 代理到 `portal-api`（`:8000`）。宿主本身只声明依赖与启动 `DovetailApp`，所有业务页面由 `packages/portal-*` 业务包提供，按后端下发的菜单权限码自动装配。

## 包清单与职责

| 包                               | 权限码                                                                                              | 业务域           | 主要页面                                                                                       |
| -------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------- |
| `@dovetail-dev/portal-dashboard` | `dashboard:view`                                                                                    | 工作台概览       | 概览统计                                                                                       |
| `@dovetail-dev/portal-task`      | `task:dashboard:view`、`task:list:view`、`notification:view`、`report:view`、`report-template:view` | 任务、通知、报告 | 任务仪表盘、任务列表与详情、消息中心、报告生成、报告模板                                       |
| `@dovetail-dev/portal-file`      | `file:list:view`、`file:config:view`                                                                | 文件管理         | 文件列表、存储配置                                                                             |
| `@dovetail-dev/portal-logs`      | `system:operation:list`、`system:access:list`、`system:error:list`                                  | 日志审计         | 操作日志、访问日志、错误日志                                                                   |
| `@dovetail-dev/portal-system`    | 用户/角色/菜单/部门/岗位/团队/会话/模型配置/套餐/OAuth/社交等                                       | 租户设置         | 用户、角色、菜单、部门、岗位、团队、会话管理、模型配置、我的套餐、OAuth 应用管理、社交登录配置 |

## 所有业务包共同遵守的约定

1. **manifest 是装配入口**：`package.json` 声明 `"dovetail": { "package": true, "targets": ["portal"], "permissions": [...] }` 并导出 `"./manifest": "./src/manifest.ts"`；manifest 用 `satisfies DovetailPackage`，`views` 的 key 是后端权限码，不写死路由 path。
2. **只依赖 core/ui**：业务包之间零依赖，公共能力通过 `useDovetail()` 获取（`api`、`auth`、`notify`、`confirm`、`config`、`pages`）。
3. **网络统一走 `useDovetail().api`**：内置 token 注入、401 single-flight 刷新重放、`{code,message,data}` 信封解包；数据获取用 TanStack Query，表单用 react-hook-form + zod。
4. **视觉值一律用 `var(--dovetail-*)`**：token 定义在 `packages/ui/src/tokens.css`，样式文件用 `dt-<pkg>-` 前缀或 CSS Modules，禁止硬编码颜色/字体/圆角/间距。
5. **认证策略收口在 core**：门户走 OAuth password grant（`/oauth/token`、`/oauth/userinfo`），支持租户选项与切换；业务包不写认证地址。

## 页面怎么被渲染

```text
登录 → /oauth/token 拿到 access/refresh
     → /oauth/userinfo + /auth/menus 拿到用户与菜单树
     → flattenMenus 生成动态路由
     → 菜单 permission 匹配已装配包的 views[permission]
     → 命中则渲染组件；无对应包显示「页面未安装」；无权限显示 403
```

构建期插件扫描 `packages/*` 与 `node_modules/@dovetail-dev/*`，输出 `dist/dovetail-permissions-portal.json` 供权限审计。

## 个人中心（core 静态路由）

右上角头像下拉「个人中心」进入 `/profile`，由 `@dovetail-dev/core` 的 `src/profile/` 实现，**不挂菜单权限**，任何登录用户均可自助维护：

| 分区            | 能力                                               | 后端接口                                                                                                                       |
| --------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 基本资料        | 姓名/手机/邮箱（全局身份）与账号概览               | `GET/PUT /auth/profile`、`GET /auth/me`                                                                                        |
| 修改密码        | 校验旧密码、禁止新旧同密码                         | `POST /auth/change-password`                                                                                                   |
| 已登录客户端    | 会话列表、踢出指定客户端、踢出其他所有客户端       | `GET /auth/sessions`、`POST /auth/sessions/revoke`、`revoke-others`                                                            |
| 二次验证（MFA） | TOTP 密钥生成、口令确认开启/关闭                   | `GET /auth/mfa`、`POST /auth/mfa/setup                                                                                         | enable | disable` |
| 三方绑定        | 已绑定账号、解绑、按租户启用平台发起绑定           | `GET /social/accounts`、`DELETE /social/accounts/{provider}`、`GET /social/providers`、`GET /social/bind/{provider}/authorize` |
| 已授权应用      | OAuth 记住授权列表、移除记忆、取消授权（吊销令牌） | `GET /oauth-grants`、`DELETE /oauth-grants/{id}`、`POST /oauth-grants/{id}/revoke`                                             |

三方授权回跳公开页 `/social/callback?code=&state=`（兼容钉钉 `authCode`）先抹掉 URL 中的授权码再调用 `POST /social/exchange`：绑定态回 `/profile`，登录态存令牌后加载用户与菜单进入工作台；绑定态失败不清空已有令牌。

## 域文档索引

- [工作台概览 dashboard](/domains/portal/frontend/dashboard)
- [任务工作台 task](/domains/portal/frontend/task)
- [文件管理 file](/domains/portal/frontend/file)
- [日志审计 logs](/domains/portal/frontend/logs)
- [系统管理 system](/domains/portal/frontend/system)
