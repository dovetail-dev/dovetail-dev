import { Table, type TableProps } from 'antd'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, Empty } from '@dovetail-dev/ui'
import { formatDateTime } from '@dovetail-dev/ui'
import { useDovetail } from '../shell'
import { profileApi } from './api'
import { errorMessage, type SessionOut } from './types'

const STATUS_LABEL: Record<SessionOut['status'], string> = {
  active: '在线',
  revoked: '已踢出',
  expired: '已过期',
}

const STATUS_TYPE: Record<SessionOut['status'], 'success' | 'danger' | 'muted'> = {
  active: 'success',
  revoked: 'danger',
  expired: 'muted',
}

/** 已登录客户端：查看本账号的所有会话，并可踢出指定客户端或其他全部客户端。 */
export function SessionsCard() {
  const { api, notify, confirm } = useDovetail()
  const [sessions, setSessions] = useState<SessionOut[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setSessions(await profileApi.listSessions(api))
    } catch (err) {
      notify(errorMessage(err, '加载已登录客户端失败'), 'error')
    } finally {
      setLoading(false)
    }
  }, [api, notify])

  useEffect(() => {
    void load()
  }, [load])

  const otherActive = useMemo(
    () => sessions.filter((s) => s.status === 'active' && !s.is_current),
    [sessions],
  )

  async function revoke(row: SessionOut) {
    const ok = await confirm({
      title: '踢出客户端',
      message: `确定踢出客户端「${row.client_id}」吗？该会话将立即失效，需要重新登录。`,
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      const res = await profileApi.revokeSession(api, row.jti)
      notify(res.revoked ? '已踢出该客户端' : '该会话已失效', 'success')
      await load()
    } catch (err) {
      notify(errorMessage(err, '踢出客户端失败'), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function revokeOthers() {
    const ok = await confirm({
      title: '踢出其他所有客户端',
      message: `将立即结束其余 ${otherActive.length} 个登录会话，当前会话保持在线。确定继续吗？`,
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      const res = await profileApi.revokeOtherSessions(api)
      notify(`已踢出 ${res.revoked} 个客户端`, 'success')
      await load()
    } catch (err) {
      notify(errorMessage(err, '踢出其他客户端失败'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const columns: TableProps<SessionOut>['columns'] = [
    {
      title: '客户端',
      dataIndex: 'client_id',
      key: 'client_id',
      render: (value: string, row) => (
        <div className="dt-profile-stack">
          <div className="dt-profile-row-inline">
            <span className="dt-profile-mono">{value}</span>
            {row.is_current && <Badge type="info">当前会话</Badge>}
          </div>
          <span className="dt-profile-muted" title={row.user_agent || ''}>
            {(row.user_agent || '未知设备').slice(0, 52)}
            {(row.user_agent || '').length > 52 ? '…' : ''}
          </span>
        </div>
      ),
    },
    {
      title: 'IP 地址',
      dataIndex: 'ip',
      key: 'ip',
      width: 140,
      render: (value: string | null) => <span className="dt-profile-mono">{value || '—'}</span>,
    },
    {
      title: '登录时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 170,
      render: (value: string) => <span className="dt-profile-mono">{formatDateTime(value)}</span>,
    },
    {
      title: '最近活跃',
      dataIndex: 'last_used_at',
      key: 'last_used_at',
      width: 170,
      render: (value: string) => <span className="dt-profile-mono">{formatDateTime(value)}</span>,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 96,
      render: (value: SessionOut['status']) => (
        <Badge type={STATUS_TYPE[value] || 'muted'}>{STATUS_LABEL[value] || value}</Badge>
      ),
    },
    {
      title: '操作',
      key: 'action',
      width: 90,
      render: (_, row) =>
        row.status === 'active' && !row.is_current ? (
          <Button variant="link" size="sm" disabled={busy} onClick={() => void revoke(row)}>
            踢出
          </Button>
        ) : (
          <span className="dt-profile-muted">—</span>
        ),
    },
  ]

  return (
    <Card
      title="已登录客户端"
      className="dt-profile-card dt-profile-card-wide"
      actions={
        <div className="dt-profile-actions">
          <Button size="sm" loading={loading} onClick={() => void load()}>
            刷新
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={otherActive.length === 0 || busy}
            onClick={() => void revokeOthers()}
          >
            踢出其他所有客户端
          </Button>
        </div>
      }
    >
      <p className="dt-profile-hint">
        同一账号可在多个客户端登录；发现异常会话时可单独踢出或一键结束其他所有会话。当前会话请通过「退出登录」结束。
      </p>
      {loading && sessions.length === 0 ? (
        <Empty text="加载中…" />
      ) : (
        <Table<SessionOut>
          rowKey="jti"
          size="small"
          columns={columns}
          dataSource={sessions}
          pagination={false}
          locale={{ emptyText: '暂无登录会话' }}
        />
      )}
    </Card>
  )
}
