import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { DovetailApp } from '@dovetail-dev/core'

// 设计系统 + 宿主壳样式（构建期可选包样式由各包自行注入）
import '@dovetail-dev/ui/tokens.css'
import '@dovetail-dev/ui/base.css'
import '@dovetail-dev/ui/components.css'
import '@dovetail-dev/core/shell.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DovetailApp
      options={{
        target: 'portal',
        title: 'Dovetail 门户',
        apiBase: '',
        clientId: 'web',
        defaultTenantCode: 'demo',
      }}
    />
  </StrictMode>,
)
