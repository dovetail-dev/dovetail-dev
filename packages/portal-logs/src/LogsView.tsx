import { useTessera } from '@dovetail-dev/core'
import { DataTable, Button } from '@dovetail-dev/ui'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { PAGE_SIZE, type LogViewConfig } from './configs'
import './logs.css'

/** 通用日志分页视图：配置驱动，portal-logs 内部实现。 */
export function LogsView({ config }: { config: LogViewConfig }) {
  const { api } = useTessera()
  const [page, setPage] = useState(1)

  const query = useQuery({
    queryKey: ['portal-logs', config.id, page],
    queryFn: () => config.fetchPage(api, page, PAGE_SIZE),
    placeholderData: (prev) => prev,
  })

  const data = query.data
  const total = data?.total ?? 0
  const maxPage = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="dt-plog">
      <div className="dt-plog-head">
        <h3>{config.title}</h3>
        <span className="dt-plog-total">共 {total} 条</span>
      </div>
      <DataTable
        columns={config.columns}
        data={data?.items ?? []}
        rowKey={(r, i) => String(r.id ?? i)}
        loading={query.isLoading}
        emptyText="暂无日志记录"
      />
      <div className="dt-plog-pager">
        <Button size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
          上一页
        </Button>
        <span>第 {page} / {maxPage} 页</span>
        <Button size="sm" disabled={page >= maxPage} onClick={() => setPage((p) => Math.min(maxPage, p + 1))}>
          下一页
        </Button>
      </div>
    </div>
  )
}
