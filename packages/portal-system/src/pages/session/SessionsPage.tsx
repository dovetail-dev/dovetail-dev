import { useDovetail } from '@dovetail-dev/core'
import {
  Button,
  DataTable,
  PagePanel,
  SelectInput,
  TagBox,
  TextInput,
  ToolbarSpacer,
  formatDateTime,
  type Column,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useState } from 'react'
import { Pager } from '../../components/Pager'
import { TotalHint } from '../../components/TotalHint'
import { errorMessage } from '../../utils/format'
import type { AdminSessionItem, PageData, RevokeSessionsResult } from '../../types'

const STATUS_OPTIONS = [
  { label: '在线', value: 'active' },
  { label: '已过期', value: 'expired' },
  { label: '已退出', value: 'revoked' },
]

/** 管理员会话管理：查看本租户用户会话，按会话/批量/按用户强制退出。 */
export function SessionsPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canRevoke = auth.hasPermission('system:session:revoke')

  const [rows, setRows] = useState<AdminSessionItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState('')
  const [applied, setApplied] = useState({ keyword: '', status: '', page: 1, size: 20 })
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [tick, setTick] = useState(0)

  const reload = useCallback(() => setTick((t) => t + 1), [])
  const clearSelection = useCallback(() => setSelectedKeys([]), [])

  useEffect(() => {
    setLoading(true)
    api
      .get<PageData<AdminSessionItem>>('api/v1/sessions', {
        keyword: applied.keyword || undefined,
        status: applied.status || undefined,
        page_no: applied.page,
        page_size: applied.size,
      })
      .then((data) => {
        setRows(data.items || [])
        setTotal(data.total || 0)
      })
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, applied, tick, notify])

  function search() {
    clearSelection()
    setApplied((prev) => ({ ...prev, keyword: keyword.trim(), status, page: 1 }))
  }

  function reset() {
    setKeyword('')
    setStatus('')
    clearSelection()
    setApplied((prev) => ({ ...prev, keyword: '', status: '', page: 1 }))
  }

  function notifyResult(data: RevokeSessionsResult) {
    const skipped = data.skipped ? `，跳过 ${data.skipped} 个（当前会话）` : ''
    notify(`已强制退出 ${data.revoked} 个会话${skipped}`, 'success')
  }

  async function revokeOne(row: AdminSessionItem) {
    const ok = await confirm({
      title: '强制退出确认',
      message: `确认强制退出「${row.real_name || row.username}」在 ${row.client_id} 的会话？该客户端需重新登录。`,
      danger: true,
    })
    if (!ok) return
    try {
      const res = await api.post<RevokeSessionsResult>('api/v1/sessions/revoke', { jti: row.jti })
      notifyResult(res)
      clearSelection()
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function revokeSelected() {
    if (!selectedKeys.length) return
    const ok = await confirm({
      title: '批量强制退出确认',
      message: `确认强制退出已选的 ${selectedKeys.length} 个会话？当前登录会话会自动跳过。`,
      danger: true,
    })
    if (!ok) return
    try {
      const res = await api.post<RevokeSessionsResult>('api/v1/sessions/batch-revoke', {
        jtis: selectedKeys,
      })
      notifyResult(res)
      clearSelection()
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function revokeUser(row: AdminSessionItem) {
    const ok = await confirm({
      title: '下线用户确认',
      message: `确认强制退出「${row.real_name || row.username}」在本租户的全部在线会话？`,
      danger: true,
    })
    if (!ok) return
    try {
      const res = await api.post<RevokeSessionsResult>('api/v1/sessions/revoke-user', {
        user_id: row.user_id,
      })
      notifyResult(res)
      clearSelection()
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const columns: Array<Column<AdminSessionItem>> = [
    {
      key: 'user',
      title: '用户',
      width: 140,
      render: (r) => (
        <div className="dt-sys-session-user">
          <span>{r.real_name || r.username || '—'}</span>
          <span className="dt-sys-muted dt-mono">{r.username || r.user_id}</span>
        </div>
      ),
    },
    {
      key: 'client_id',
      title: '客户端',
      width: 120,
      ellipsis: true,
      render: (r) => <span className="dt-mono">{r.client_id}</span>,
    },
    {
      key: 'ip',
      title: 'IP 地址',
      width: 110,
      render: (r) => <span className="dt-mono dt-sys-muted">{r.ip || '—'}</span>,
    },
    {
      key: 'user_agent',
      title: '设备 / UA',
      width: 160,
      ellipsis: true,
      render: (r) => (
        <span className="dt-sys-session-ua" title={r.user_agent || ''}>
          {r.user_agent || '—'}
        </span>
      ),
    },
    {
      key: 'created_at',
      title: '登录 / 最近活跃',
      width: 165,
      render: (r) => (
        <div className="dt-sys-session-time">
          <span className="dt-mono dt-sys-muted">{formatDateTime(r.created_at)}</span>
          <span className="dt-mono dt-sys-muted">活跃 {formatDateTime(r.last_used_at)}</span>
        </div>
      ),
    },
    {
      key: 'expires_at',
      title: '过期时间',
      width: 150,
      render: (r) => <span className="dt-mono dt-sys-muted">{formatDateTime(r.expires_at)}</span>,
    },
    {
      key: 'status',
      title: '状态',
      width: 75,
      render: (r) =>
        r.status === 'active' ? (
          <TagBox color="green">在线</TagBox>
        ) : r.status === 'expired' ? (
          <TagBox color="gray">已过期</TagBox>
        ) : (
          <TagBox color="red">已退出</TagBox>
        ),
    },
    ...(canRevoke
      ? [
          {
            key: 'actions',
            title: '操作',
            width: 150,
            render: (r: AdminSessionItem) => (
              <>
                {r.status === 'active' && (
                  <Button variant="link" size="sm" onClick={() => void revokeOne(r)}>
                    强制退出
                  </Button>
                )}
                <Button variant="link" size="sm" onClick={() => void revokeUser(r)}>
                  下线该用户
                </Button>
              </>
            ),
          },
        ]
      : []),
  ]

  return (
    <PagePanel
      search={
        <>
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索用户名 / 姓名 / 客户端 / IP"
            width={280}
          />
          <SelectInput
            value={status}
            onChange={(v) => setStatus(String(v ?? ''))}
            placeholder="会话状态"
            width={130}
            options={STATUS_OPTIONS}
          />
          <Button variant="primary" onClick={search}>
            查询
          </Button>
          <Button onClick={reset}>重置</Button>
          <ToolbarSpacer />
          <TotalHint total={total} selected={selectedKeys.length} />
        </>
      }
      toolbar={
        <>
          {canRevoke && (
            <Button variant="danger" disabled={!selectedKeys.length} onClick={() => void revokeSelected()}>
              强制退出所选{selectedKeys.length ? ` · 已选 ${selectedKeys.length}` : ''}
            </Button>
          )}
          <Button loading={loading} onClick={reload}>
            刷新
          </Button>
        </>
      }
      footer={
        <Pager
          page={applied.page}
          size={applied.size}
          total={total}
          sizes={[10, 20, 50]}
          onChange={(p, s) => {
            clearSelection()
            setApplied((prev) => ({ ...prev, page: p, size: s }))
          }}
        />
      }
    >
      <DataTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.jti}
        loading={loading}
        selectedKeys={canRevoke ? selectedKeys : undefined}
        onSelectedKeysChange={canRevoke ? setSelectedKeys : undefined}
        emptyText="暂无会话记录"
      />
    </PagePanel>
  )
}
