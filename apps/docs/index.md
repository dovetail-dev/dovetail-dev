---
layout: home
hero:
  name: Dovetail
  text: 可插拔前端底座
  tagline: 主框架 + 可选业务包 · 按业务域增量安装 · 门户端与运营端共用底座、各自演进
  actions:
    - theme: brand
      text: 快速开始
      link: /guide/getting-started
    - theme: alt
      text: 架构设计
      link: /guide/architecture
features:
  - title: 一键初始化
    details: "npm create @dovetail-dev/app <name> -- --target portal|ops 生成开箱即用的宿主项目，内置认证、动态菜单与构建期装配。"
  - title: 安装即装配
    details: 构建期自动发现已安装的 @dovetail-dev/* 包，宿主无需手写路由与注册表；权限清单按端输出，互不污染。
  - title: 底座 + 可选包
    details: "@dovetail-dev/core 与 @dovetail-dev/ui 是唯一共用底座，业务按 portal-* / ops-* 前缀分端、按业务域拆包，两端互不依赖。"
  - title: 双认证策略
    details: core 内置门户 OAuth password grant 与运营端独立登录两套策略，业务包不写接口地址、不感知端差异。
---
