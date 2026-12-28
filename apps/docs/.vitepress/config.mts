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
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/dovetail-dev/dovetail-dev' }],
    search: { provider: 'local' },
  },
})
