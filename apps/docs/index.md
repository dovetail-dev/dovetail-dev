---
layout: home
hero:
  name: Dovetail
  text: 可插拔前端底座
  tagline: 主框架 + 可选业务包 · 按业务域增量安装 · 门户端与运营端共用底座、各自演进
  actions:
    - theme: brand
      text: 快速开始
      link: /guide/introduction
    - theme: alt
      text: 架构设计
      link: /guide/architecture
features:
  - title: 底座 + 可选包
    details: "@dovetail-dev/core 与 @dovetail-dev/ui 是唯一底座，业务按 portal-* / ops-* 前缀分域、按业务域拆包。"
  - title: 安装即装配
    details: 构建期自动发现已安装的 @dovetail-dev/* 包，宿主无需手写注册表；权限清单按端输出，互不污染。
  - title: 双端复用底座
    details: core 内置双认证策略（门户 OAuth / 运营独立登录），业务包内不写接口地址与端判断。
---
