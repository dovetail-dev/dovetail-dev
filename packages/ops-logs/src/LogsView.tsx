import { useDovetail } from '@dovetail-dev/core'
import {
  Button,
  DataTable,
  DateRangeInput,
  DescriptionsList,
  Drawer,
  Empty,
  PagePanel,
  Pagination,
  SelectInput,
  TextInput,
  ToolbarSpacer,
  formatDateTime,
  formatDuration,
  type Column,
} from '@dovetail-dev/ui'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, type ReactNode } from 'react'
import {
  METHOD_OPTIONS,
  STATUS_OPTIONS,
  ToneTag,
  levelTone,
  methodTone,
  statusTone,
  type OpsAccessLog,
  type OpsErrorLog,
  type OpsErrorLogDetail,
  type OpsLog,
  type OpsLogDetail,
  type PageData,
} from './configs'
import './logs.css'

function pretty(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'string') {
    try {
      return JSON.stringify(JSON.parse(value), null, 2)
    } catch {
      return value
    }
  }
  return JSON.stringify(value, null, 2)
}

function Pager({
  page,
  size,
  total,
  sizes,
  onChange,
}: {
  page: number
  size: number
  total: number
  sizes: number[]
  onChange: (page: number, size: number) => void
}) {
  return (
    <Pagination
      size="small"
      current={page}
      pageSize={size}
      total={total}
      showSizeChanger
      showTotal={(t) => `共 ${t} 条`}
      pageSizeOptions={sizes.map(String)}
      onChange={(nextPage, nextSize) => {
        if (nextSize !== size) onChange(1, nextSize)
        else onChange(nextPage, nextSize)
      }}
    />
  )
}

function SearchRow({
  children,
  total,
  onSearch,
  onReset,
}: {
  children: ReactNode
  total: number
  onSearch: () => void
  onReset: () => void
}) {
  return (
    <>
      {children}
      <Button variant="primary" onClick={onSearch}>
        查询
      </Button>
      <Button onClick={onReset}>重置</Button>
      <ToolbarSpacer />
      <span className="dt-total-hint">TOTAL {total}</span>
    </>
  )
}

/* ------------------------------ 操作日志 ------------------------------ */

export function OpsOperationLogs() {
  const { api } = useDovetail()
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(20)
  const [keyword, setKeyword] = useState('')
  const [applied, setApplied] = useState('')
  const [detailRow, setDetailRow] = useState<OpsLog | null>(null)

  const list = useQuery({
    queryKey: ['ops-logs', 'operations', page, size, applied],
    queryFn: () =>
      api.get<PageData<OpsLog>>('api/v1/logs', {
        page_no: page,
        page_size: size,
        keyword: applied || undefined,
      }),
    placeholderData: (prev) => prev,
  })

  const detailQuery = useQuery({
    queryKey: ['ops-logs', 'operation-detail', detailRow?.id],
    queryFn: () => api.get<OpsLogDetail>(`api/v1/logs/${detailRow!.id}`),
    enabled: Boolean(detailRow?.id),
  })

  const total = list.data?.total ?? 0
  const detail = detailQuery.data
  const info = detail?.detail
  const changes = Array.isArray(info?.changes) ? info!.changes! : []

  const columns = useMemo<Array<Column<OpsLog>>>(
    () => [
      {
        key: 'created_at',
        title: '时间',
        width: 170,
        render: (r) => <span className="dt-olog-mono">{formatDateTime(r.created_at)}</span>,
      },
      { key: 'user_name', title: '操作人', width: 120, render: (r) => r.user_name || '—' },
      { key: 'action', title: '动作', width: 160, ellipsis: true, render: (r) => r.action || '—' },
      { key: 'module', title: '模块', width: 110, render: (r) => r.module || '—' },
      { key: 'target', title: '目标', width: 160, ellipsis: true, render: (r) => r.target || '—' },
      { key: 'ip', title: 'IP', width: 130, render: (r) => r.ip || '—' },
      {
        key: 'actions',
        title: '操作',
        width: 80,
        render: (r) => (
          <Button variant="link" size="sm" onClick={() => setDetailRow(r)}>
            详情
          </Button>
        ),
      },
    ],
    [],
  )

  return (
    <PagePanel
      search={
        <SearchRow
          total={total}
          onSearch={() => {
            setPage(1)
            setApplied(keyword)
          }}
          onReset={() => {
            setKeyword('')
            setPage(1)
            setApplied('')
          }}
        >
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索操作人 / 目标"
            width={220}
            onEnter={() => {
              setPage(1)
              setApplied(keyword)
            }}
          />
        </SearchRow>
      }
      footer={
        <Pager
          page={page}
          size={size}
          total={total}
          sizes={[10, 20, 50]}
          onChange={(p, s) => {
            setPage(p)
            setSize(s)
          }}
        />
      }
    >
      <DataTable
        columns={columns}
        data={list.data?.items ?? []}
        rowKey={(r) => r.id}
        loading={list.isLoading}
        emptyText="暂无操作日志"
      />
      <Drawer open={Boolean(detailRow)} title="操作详情" width={620} onClose={() => setDetailRow(null)}>
        {detailQuery.isLoading ? (
          <Empty text="加载中…" />
        ) : detail ? (
          <>
            <DescriptionsList
              items={[
                { label: '时间', children: formatDateTime(detail.created_at) },
                { label: '操作人', children: detail.user_name || '—' },
                { label: '模块', children: detail.module || '—' },
                { label: '动作', children: detail.action || '—' },
                { label: '目标', children: detail.target || '—' },
                {
                  label: '请求',
                  children: (
                    <span className="dt-olog-mono">
                      {info?.method || '—'} {info?.path || '—'}
                    </span>
                  ),
                },
                {
                  label: '结果',
                  children: (
                    <>
                      <ToneTag tone={info?.status === 'success' ? 'success' : 'danger'}>
                        {info?.status === 'success' ? '成功' : '失败'}
                      </ToneTag>
                      <span className="dt-olog-mono">{info?.status_code ?? '—'}</span>
                    </>
                  ),
                },
                { label: '耗时', children: formatDuration(info?.duration_ms) },
                { label: 'IP', children: detail.ip || '—' },
                ...(info?.raw ? [{ label: '说明', children: info.raw }] : []),
              ]}
            />
            <div className="dt-section-title">修改记录</div>
            {changes.length ? (
              changes.map((change, index) => (
                <div key={`${change.target}-${index}`} className="dt-change-card">
                  <div className="dt-change-target dt-olog-mono">{change.target || '—'}</div>
                  <div className="dt-diff-title">变更前</div>
                  <pre className="dt-diff-box">{pretty(change.before)}</pre>
                  <div className="dt-diff-title">变更后</div>
                  <pre className="dt-diff-box">{pretty(change.after)}</pre>
                </div>
              ))
            ) : (
              <Empty text="暂无变更记录" />
            )}
          </>
        ) : (
          <Empty text="未找到日志详情" />
        )}
      </Drawer>
    </PagePanel>
  )
}

/* ------------------------------ 访问日志 ------------------------------ */

export function OpsAccessLogs() {
  const { api } = useDovetail()
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(20)
  const [keyword, setKeyword] = useState('')
  const [method, setMethod] = useState('')
  const [status, setStatus] = useState('')
  const [timeRange, setTimeRange] = useState<[string, string] | null>(null)
  const [applied, setApplied] = useState({
    keyword: '',
    method: '',
    status: '',
    timeRange: null as [string, string] | null,
  })
  const [detail, setDetail] = useState<OpsAccessLog | null>(null)

  const list = useQuery({
    queryKey: ['ops-logs', 'access', page, size, applied],
    queryFn: () =>
      api.get<PageData<OpsAccessLog>>('api/v1/access-logs', {
        page_no: page,
        page_size: size,
        keyword: applied.keyword || undefined,
        method: applied.method || undefined,
        status: applied.status || undefined,
        start_time: applied.timeRange?.[0],
        end_time: applied.timeRange?.[1],
      }),
    placeholderData: (prev) => prev,
  })

  function search() {
    setPage(1)
    setApplied({ keyword, method, status, timeRange })
  }
  function reset() {
    setKeyword('')
    setMethod('')
    setStatus('')
    setTimeRange(null)
    setPage(1)
    setApplied({ keyword: '', method: '', status: '', timeRange: null })
  }

  const total = list.data?.total ?? 0
  const columns = useMemo<Array<Column<OpsAccessLog>>>(
    () => [
      {
        key: 'created_at',
        title: '时间',
        width: 160,
        render: (r) => <span className="dt-olog-mono">{formatDateTime(r.created_at)}</span>,
      },
      { key: 'username', title: '用户', width: 110, render: (r) => r.username || '匿名' },
      {
        key: 'method',
        title: '方法',
        width: 90,
        render: (r) => <ToneTag tone={methodTone(r.method)}>{r.method || '—'}</ToneTag>,
      },
      {
        key: 'path',
        title: '路径',
        width: 280,
        ellipsis: true,
        render: (r) => <span className="dt-olog-mono">{r.path}</span>,
      },
      { key: 'summary', title: '接口', width: 180, ellipsis: true, render: (r) => r.summary || '—' },
      {
        key: 'status_code',
        title: '状态码',
        width: 94,
        render: (r) => <ToneTag tone={statusTone(r.status_code)}>{r.status_code ?? '—'}</ToneTag>,
      },
      {
        key: 'duration_ms',
        title: '耗时',
        width: 90,
        render: (r) => <span className="dt-olog-mono">{formatDuration(r.duration_ms)}</span>,
      },
      { key: 'ip', title: 'IP', width: 130, render: (r) => r.ip || '—' },
      {
        key: 'actions',
        title: '操作',
        width: 76,
        render: (r) => (
          <Button variant="link" size="sm" onClick={() => setDetail(r)}>
            详情
          </Button>
        ),
      },
    ],
    [],
  )

  return (
    <PagePanel
      search={
        <SearchRow total={total} onSearch={search} onReset={reset}>
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索用户 / 路径 / 接口"
            width={200}
            onEnter={search}
          />
          <SelectInput
            value={method}
            onChange={(v) => setMethod(String(v ?? ''))}
            placeholder="方法"
            width={110}
            options={METHOD_OPTIONS}
          />
          <SelectInput
            value={status}
            onChange={(v) => setStatus(String(v ?? ''))}
            placeholder="状态码"
            width={130}
            options={STATUS_OPTIONS}
          />
          <DateRangeInput value={timeRange} onChange={setTimeRange} width={330} />
        </SearchRow>
      }
      toolbar={
        <Button loading={list.isFetching} onClick={() => void list.refetch()}>
          刷新
        </Button>
      }
      footer={
        <Pager
          page={page}
          size={size}
          total={total}
          sizes={[20, 50, 100]}
          onChange={(p, s) => {
            setPage(p)
            setSize(s)
          }}
        />
      }
    >
      <DataTable
        columns={columns}
        data={list.data?.items ?? []}
        rowKey={(r) => r.id}
        loading={list.isLoading}
        emptyText="暂无访问记录"
      />
      <Drawer open={Boolean(detail)} title="请求详情" width={520} onClose={() => setDetail(null)}>
        {detail && (
          <DescriptionsList
            items={[
              { label: '时间', children: formatDateTime(detail.created_at) },
              { label: '用户', children: detail.username || '匿名（未登录）' },
              {
                label: '请求',
                children: (
                  <>
                    <ToneTag tone={methodTone(detail.method)}>{detail.method || '—'}</ToneTag>
                    <span className="dt-olog-mono">{detail.path}</span>
                  </>
                ),
              },
              { label: '接口', children: detail.summary || '—' },
              {
                label: '状态码',
                children: (
                  <ToneTag tone={statusTone(detail.status_code)}>{detail.status_code ?? '—'}</ToneTag>
                ),
              },
              { label: '耗时', children: formatDuration(detail.duration_ms) },
              { label: 'IP', children: detail.ip || '—' },
              { label: 'UA', children: detail.user_agent || '—' },
            ]}
          />
        )}
      </Drawer>
    </PagePanel>
  )
}

/* ------------------------------ 错误日志 ------------------------------ */

export function OpsErrorLogs() {
  const { api } = useDovetail()
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(20)
  const [keyword, setKeyword] = useState('')
  const [level, setLevel] = useState('')
  const [status, setStatus] = useState('')
  const [timeRange, setTimeRange] = useState<[string, string] | null>(null)
  const [applied, setApplied] = useState({
    keyword: '',
    level: '',
    status: '',
    timeRange: null as [string, string] | null,
  })
  const [detailRow, setDetailRow] = useState<OpsErrorLog | null>(null)

  const list = useQuery({
    queryKey: ['ops-logs', 'errors', page, size, applied],
    queryFn: () =>
      api.get<PageData<OpsErrorLog>>('api/v1/error-logs', {
        page_no: page,
        page_size: size,
        keyword: applied.keyword || undefined,
        level: applied.level || undefined,
        status: applied.status || undefined,
        start_time: applied.timeRange?.[0],
        end_time: applied.timeRange?.[1],
      }),
    placeholderData: (prev) => prev,
  })

  const detailQuery = useQuery({
    queryKey: ['ops-logs', 'error-detail', detailRow?.id],
    queryFn: () => api.get<OpsErrorLogDetail>(`api/v1/error-logs/${detailRow!.id}`),
    enabled: Boolean(detailRow?.id),
  })

  function search() {
    setPage(1)
    setApplied({ keyword, level, status, timeRange })
  }
  function reset() {
    setKeyword('')
    setLevel('')
    setStatus('')
    setTimeRange(null)
    setPage(1)
    setApplied({ keyword: '', level: '', status: '', timeRange: null })
  }

  const total = list.data?.total ?? 0
  const detail = detailQuery.data
  const columns = useMemo<Array<Column<OpsErrorLog>>>(
    () => [
      {
        key: 'created_at',
        title: '时间',
        width: 160,
        render: (r) => <span className="dt-olog-mono">{formatDateTime(r.created_at)}</span>,
      },
      {
        key: 'level',
        title: '级别',
        width: 90,
        render: (r) => <ToneTag tone={levelTone(r.level)}>{r.level}</ToneTag>,
      },
      { key: 'username', title: '用户', width: 110, render: (r) => r.username || '匿名' },
      { key: 'error_type', title: '类型', width: 130, ellipsis: true, render: (r) => r.error_type || '—' },
      { key: 'message', title: '错误摘要', width: 260, ellipsis: true, render: (r) => r.message || '—' },
      {
        key: 'path',
        title: '路径',
        width: 200,
        ellipsis: true,
        render: (r) => <span className="dt-olog-mono">{r.path}</span>,
      },
      {
        key: 'status_code',
        title: '状态',
        width: 94,
        render: (r) => <ToneTag tone={statusTone(r.status_code)}>{r.status_code ?? '—'}</ToneTag>,
      },
      { key: 'ip', title: 'IP', width: 130, render: (r) => r.ip || '—' },
      {
        key: 'actions',
        title: '操作',
        width: 76,
        render: (r) => (
          <Button variant="link" size="sm" onClick={() => setDetailRow(r)}>
            详情
          </Button>
        ),
      },
    ],
    [],
  )

  return (
    <PagePanel
      search={
        <SearchRow total={total} onSearch={search} onReset={reset}>
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索用户 / 类型 / 消息 / 路径"
            width={220}
            onEnter={search}
          />
          <SelectInput
            value={level}
            onChange={(v) => setLevel(String(v ?? ''))}
            placeholder="级别"
            width={110}
            options={[
              { label: 'ERROR 异常', value: 'ERROR' },
              { label: 'WARN 业务错误', value: 'WARN' },
            ]}
          />
          <SelectInput
            value={status}
            onChange={(v) => setStatus(String(v ?? ''))}
            placeholder="状态码"
            width={130}
            options={[
              { label: '4xx 客户端错误', value: '4xx' },
              { label: '5xx 服务端错误', value: '5xx' },
            ]}
          />
          <DateRangeInput value={timeRange} onChange={setTimeRange} width={330} />
        </SearchRow>
      }
      toolbar={
        <Button loading={list.isFetching} onClick={() => void list.refetch()}>
          刷新
        </Button>
      }
      footer={
        <Pager
          page={page}
          size={size}
          total={total}
          sizes={[20, 50, 100]}
          onChange={(p, s) => {
            setPage(p)
            setSize(s)
          }}
        />
      }
    >
      <DataTable
        columns={columns}
        data={list.data?.items ?? []}
        rowKey={(r) => r.id}
        loading={list.isLoading}
        emptyText="暂无错误记录"
      />
      <Drawer open={Boolean(detailRow)} title="错误详情" width={640} onClose={() => setDetailRow(null)}>
        {detailQuery.isLoading ? (
          <Empty text="加载中…" />
        ) : detail ? (
          <>
            <DescriptionsList
              items={[
                { label: '时间', children: formatDateTime(detail.created_at) },
                { label: '级别', children: <ToneTag tone={levelTone(detail.level)}>{detail.level}</ToneTag> },
                { label: '用户', children: detail.username || '匿名（未登录）' },
                { label: '类型', children: detail.error_type || '—' },
                { label: '消息', children: detail.message || '—' },
                {
                  label: '请求',
                  children: (
                    <span className="dt-olog-mono">
                      {detail.method || '—'} {detail.path || '—'}
                    </span>
                  ),
                },
                { label: '状态码', children: detail.status_code ?? '—' },
                { label: 'IP', children: detail.ip || '—' },
                { label: 'UA', children: detail.user_agent || '—' },
              ]}
            />
            <div className="dt-section-title">异常堆栈</div>
            {detail.stack_trace ? (
              <pre className="dt-stack-box">{detail.stack_trace}</pre>
            ) : (
              <Empty text="该记录无异常堆栈" />
            )}
          </>
        ) : (
          <Empty text="未找到错误详情" />
        )}
      </Drawer>
    </PagePanel>
  )
}
