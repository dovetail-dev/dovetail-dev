import { useDovetail } from '@dovetail-dev/core'
import { AlertBox, Button, DataTable, ModalDialog, type Column } from '@dovetail-dev/ui'
import { useEffect, useRef, useState } from 'react'
import { downloadBlob } from '../../utils/download'
import { errorMessage } from '../../utils/format'
import type { BatchFailure, PortalUserBatchResult } from '../../types'

const MAX_SIZE = 2 * 1024 * 1024

function failureColumns(label: string): Array<Column<BatchFailure>> {
  return [
    { key: 'row', title: '行号', width: 80, render: (r) => r.row },
    { key: 'username', title: '登录账号', width: 160, render: (r) => r.username },
    { key: 'reason', title: label, width: 260, render: (r) => r.reason },
  ]
}

/** CSV 导入弹窗（对齐旧版 PortalUserImportDialog.vue） */
export function PortalUserImportDialog({
  open,
  onClose,
  onDone,
}: {
  open: boolean
  onClose: () => void
  onDone: () => void
}) {
  const { api, notify } = useDovetail()
  const inputRef = useRef<HTMLInputElement>(null)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<PortalUserBatchResult | null>(null)
  const [fileName, setFileName] = useState('')
  const [fileContent, setFileContent] = useState('')
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    if (!open) return
    setResult(null)
    setFileName('')
    setFileContent('')
    setDragging(false)
  }, [open])

  async function handleFile(file: File | undefined | null) {
    if (!file) return
    if (!/\.csv$/i.test(file.name)) {
      notify('仅支持 .csv 文件', 'warning')
      return
    }
    if (file.size > MAX_SIZE) {
      notify('文件不能超过 2MB', 'warning')
      return
    }
    try {
      const text = (await file.text()).replace(/^\uFEFF/, '')
      setFileContent(text)
      setFileName(file.name)
      setResult(null)
    } catch {
      notify('文件读取失败，请重试', 'error')
    }
  }

  async function submitImport() {
    if (!fileContent) {
      notify('请先选择 CSV 文件', 'warning')
      return
    }
    setSubmitting(true)
    try {
      const data = await api.post<PortalUserBatchResult>('api/v1/portal-users/import', {
        content: fileContent,
      })
      setResult(data)
      if (data.created) onDone()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSubmitting(false)
    }
  }

  async function downloadTemplate() {
    try {
      const blob = await api.getBlob('api/v1/portal-users/import-template')
      downloadBlob(blob, '门户用户导入模板.csv')
      notify('模板已开始下载', 'success')
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const footer = result ? (
    <div className="dt-modal-footer">
      <Button variant="primary" onClick={onClose}>
        完成
      </Button>
    </div>
  ) : (
    <div className="dt-modal-footer">
      <Button onClick={onClose}>取消</Button>
      <Button onClick={() => void downloadTemplate()}>下载模板</Button>
      <Button variant="primary" loading={submitting} onClick={() => void submitImport()}>
        开始导入
      </Button>
    </div>
  )

  return (
    <ModalDialog open={open} title="CSV 导入（批量创建用户）" width={760} onClose={onClose} footer={footer}>
      {!result && (
        <>
          <div className="dt-ops-gap">
            <AlertBox
              type="info"
              message="CSV 表头需包含：登录账号、初始密码、姓名；手机号、邮箱可选。单次最多 500 条。"
              description="新建用户默认不绑定租户，需在「绑定关系」中添加租户后才能登录。已存在的账号会被跳过，不会覆盖原有资料和密码。"
            />
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0]
              void handleFile(file)
              e.target.value = ''
            }}
          />
          <div
            className="dt-ops-upload"
            style={
              dragging
                ? { borderColor: 'var(--dovetail-primary)', color: 'var(--dovetail-primary)' }
                : undefined
            }
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              void handleFile(e.dataTransfer.files?.[0])
            }}
          >
            <div className="dt-ops-upload-title">
              将 CSV 文件拖到此处，或 <span className="dt-ops-ok">点击选择文件</span>
            </div>
            <div>仅支持 .csv 文件，大小不超过 2MB</div>
          </div>
          {fileName && !result && <div className="dt-ops-file-hint">已选择：{fileName}</div>}
        </>
      )}

      {result && (
        <div className="dt-ops-result">
          <AlertBox
            type={result.failed ? 'warning' : result.created ? 'success' : 'warning'}
            message={`共 ${result.total} 条：成功创建 ${result.created} 条，已存在跳过 ${result.skipped} 条，失败 ${result.failed} 条`}
            description="跳过的账号保持原样；新建账号需绑定租户后才能登录。"
          />
          {result.duplicates.length > 0 && (
            <div className="dt-ops-issue-block">
              <div className="dt-ops-issue-title">以下用户名已存在，已跳过：</div>
              <DataTable
                columns={failureColumns('说明')}
                data={result.duplicates}
                rowKey={(r) => `${r.row}-${r.username}`}
                emptyText="无"
              />
              <div className="dt-ops-hint">
                如需为已有账号开通权限，请在用户列表点击「绑定关系」添加租户。
              </div>
            </div>
          )}
          {result.failures.length > 0 && (
            <div className="dt-ops-issue-block">
              <div className="dt-ops-issue-title">以下数据未通过校验：</div>
              <DataTable
                columns={failureColumns('失败原因')}
                data={result.failures}
                rowKey={(r) => `${r.row}-${r.username}`}
                emptyText="无"
              />
            </div>
          )}
          {!result.duplicates.length && !result.failures.length && (
            <div className="dt-ops-hint dt-ops-all-done">本次导入没有跳过的账号，也没有失败的数据。</div>
          )}
        </div>
      )}
    </ModalDialog>
  )
}

export default PortalUserImportDialog
