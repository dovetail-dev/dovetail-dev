import { useTessera } from '@dovetail-dev/core'
import { DataTable, Pagination } from '@dovetail-dev/ui'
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

  return (
    <div className="dt-page dt-plog">
      <div className="dt-page-head">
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
      <div className="dt-page-foot">
        <Pagination
          size="small"
          current={page}
          total={total}
          pageSize={PAGE_SIZE}
          showSizeChanger={false}
          showTotal={(t) => `共 ${t} 条`}
          onChange={setPage}
        />
      </div>
    </div>
  )
}
