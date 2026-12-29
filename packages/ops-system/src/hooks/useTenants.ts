import { useDovetail } from '@dovetail-dev/core'
import { useEffect, useMemo, useState } from 'react'
import { errorMessage } from '../utils/format'
import type { PageData, TenantItem } from '../types'

/** 拉取全部租户（一次取 200 条），默认选中第一个启用租户 */
export function useTenants() {
  const { api, notify } = useDovetail()
  const [tenants, setTenants] = useState<TenantItem[]>([])
  const [tenantId, setTenantId] = useState('')

  useEffect(() => {
    let alive = true
    api
      .get<PageData<TenantItem>>('api/v1/tenants', { page_no: 1, page_size: 200 })
      .then((data) => {
        if (!alive) return
        const items = data?.items ?? []
        setTenants(items)
        setTenantId((cur) => cur || items.find((item) => item.status === 'active')?.id || items[0]?.id || '')
      })
      .catch((err) => {
        if (alive) notify(errorMessage(err), 'error')
      })
    return () => {
      alive = false
    }
  }, [api, notify])

  const defaultTenantId = useMemo(
    () => tenants.find((item) => item.status === 'active')?.id ?? tenants[0]?.id ?? '',
    [tenants],
  )

  return { tenants, tenantId, setTenantId, defaultTenantId }
}
