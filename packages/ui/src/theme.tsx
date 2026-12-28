import { App as AntdApp, ConfigProvider, theme as antdTheme } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { useEffect, type ReactNode } from 'react'

export type DovetailTarget = 'portal' | 'ops'

export interface TargetTheme {
  colorPrimary: string
  colorPrimaryHover: string
  siderBg: string
  bodyBg: string
}

/** 双端主题：对齐旧版（portal #3a55c6 / ops #1f5fbf，深色侧栏）。 */
export const TARGET_THEMES: Record<DovetailTarget, TargetTheme> = {
  portal: { colorPrimary: '#3a55c6', colorPrimaryHover: '#263c9e', siderBg: '#111a2e', bodyBg: '#f5f6f8' },
  ops: { colorPrimary: '#1f5fbf', colorPrimaryHover: '#194c99', siderBg: '#0b1526', bodyBg: '#f5f6f8' },
}

/**
 * Dovetail 主题供给：antd ConfigProvider + App 上下文（message/modal）+ 中文文案。
 * target 决定品牌色与侧栏配色，并同步 data-dovetail-target 供业务 CSS 使用。
 */
export function DovetailProvider({ target, children }: { target: DovetailTarget; children: ReactNode }) {
  const t = TARGET_THEMES[target]
  useEffect(() => {
    document.documentElement.dataset.dovetailTarget = target
  }, [target])
  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        algorithm: antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: t.colorPrimary,
          colorLink: t.colorPrimary,
          colorInfo: t.colorPrimary,
          borderRadius: 6,
          fontSize: 14,
        },
        components: {
          Layout: { siderBg: t.siderBg, headerBg: '#ffffff', bodyBg: t.bodyBg },
          Menu: { darkItemBg: 'transparent', darkItemSelectedBg: t.colorPrimary },
        },
      }}
    >
      <AntdApp>{children}</AntdApp>
    </ConfigProvider>
  )
}
