import { defineConfig } from 'vitepress'

export default defineConfig({
  lang: 'zh-CN',
  title: 'Dovetail',
  description: '可插拔前端底座：主框架 + 可选业务包，按业务域增量安装',
  themeConfig: {
    siteTitle: 'Dovetail',
    nav: [
      { text: '指南', link: '/guide/introduction' },
      { text: '架构', link: '/guide/architecture' },
      { text: '包清单', link: '/guide/packages' },
      { text: '功能域文档', link: '/domains/index' },
      { text: 'GitHub', link: 'https://github.com/dovetail-dev/dovetail-dev' },
    ],
    sidebar: {
      '/guide/': [
        {
          text: '指南',
          items: [
            { text: '项目介绍', link: '/guide/introduction' },
            { text: '快速开始', link: '/guide/getting-started' },
            { text: '架构设计', link: '/guide/architecture' },
            { text: '包清单', link: '/guide/packages' },
            { text: '开发一个业务包', link: '/guide/authoring-a-package' },
            { text: '发布流程', link: '/guide/release' },
          ],
        },
      ],
      '/domains/': [
        {
          text: '功能域总览',
          items: [{ text: '四象限导航', link: '/domains/index' }],
        },
        {
          text: '门户后端',
          items: [
            { text: '门户后端总览', link: '/domains/portal/backend/index' },
            { text: '认证与会话 auth', link: '/domains/portal/backend/auth' },
            { text: '身份与权限 identity', link: '/domains/portal/backend/identity' },
            { text: '任务管理 task', link: '/domains/portal/backend/task' },
            { text: '虚拟团队 team', link: '/domains/portal/backend/team' },
            { text: '文件管理 file', link: '/domains/portal/backend/file' },
            { text: '报告生成 report', link: '/domains/portal/backend/report' },
            { text: '日志审计 log', link: '/domains/portal/backend/log' },
            { text: '套餐与目录 plan', link: '/domains/portal/backend/plan' },
            { text: 'OAuth 客户端 oauth_client', link: '/domains/portal/backend/oauth_client' },
            { text: 'SSO 授权 sso', link: '/domains/portal/backend/sso' },
            { text: '社交登录 social', link: '/domains/portal/backend/social' },
            { text: '租户初始化 internal', link: '/domains/portal/backend/internal' },
          ],
        },
        {
          text: '门户前端',
          items: [
            { text: '门户前端总览', link: '/domains/portal/frontend/index' },
            { text: '工作台概览 dashboard', link: '/domains/portal/frontend/dashboard' },
            { text: '文件管理 file', link: '/domains/portal/frontend/file' },
            { text: '日志审计 logs', link: '/domains/portal/frontend/logs' },
            { text: '任务工作台 task', link: '/domains/portal/frontend/task' },
            { text: '系统管理 system', link: '/domains/portal/frontend/system' },
          ],
        },
        {
          text: '运营后端',
          items: [
            { text: '运营后端总览', link: '/domains/ops/backend/index' },
            { text: '运营认证 auth', link: '/domains/ops/backend/auth' },
            { text: '运营用户 user', link: '/domains/ops/backend/user' },
            { text: '运营角色 role', link: '/domains/ops/backend/role' },
            { text: '运营菜单 menu', link: '/domains/ops/backend/menu' },
            { text: '租户管理 tenant', link: '/domains/ops/backend/tenant' },
            { text: '租户部门 tenant_department', link: '/domains/ops/backend/tenant_department' },
            { text: '租户岗位 tenant_position', link: '/domains/ops/backend/tenant_position' },
            { text: '租户成员 tenant_user', link: '/domains/ops/backend/tenant_user' },
            { text: '门户用户 portal_user', link: '/domains/ops/backend/portal_user' },
            { text: '套餐管理 plan', link: '/domains/ops/backend/plan' },
            { text: '功能字典 feature', link: '/domains/ops/backend/feature' },
            { text: '门户权限目录 catalog', link: '/domains/ops/backend/catalog' },
            { text: 'OAuth 客户端 oauth_client', link: '/domains/ops/backend/oauth_client' },
            { text: '日志审计 log', link: '/domains/ops/backend/log' },
          ],
        },
        {
          text: '运营前端',
          items: [
            { text: '运营前端总览', link: '/domains/ops/frontend/index' },
            { text: '运营台概览 ops-dashboard', link: '/domains/ops/frontend/dashboard' },
            { text: '日志审计 ops-logs', link: '/domains/ops/frontend/logs' },
            { text: '平台管理 ops-system', link: '/domains/ops/frontend/system' },
          ],
        },
      ],
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/dovetail-dev/dovetail-dev' }],
    search: { provider: 'local' },
  },
})
