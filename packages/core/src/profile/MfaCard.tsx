import { Input, Spin } from 'antd'
import { useEffect, useState } from 'react'
import { Badge, Button, Card } from '@dovetail-dev/ui'
import { useDovetail } from '../shell'
import { profileApi } from './api'
import { errorMessage, type MfaSetupOut } from './types'

/** 二次验证：TOTP 动态口令的开启（密钥确认）与关闭（口令校验）。 */
export function MfaCard() {
  const { api, notify } = useDovetail()
  const [enabled, setEnabled] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [setup, setSetup] = useState<MfaSetupOut | null>(null)
  const [code, setCode] = useState('')
  const [mode, setMode] = useState<'idle' | 'enable' | 'disable'>('idle')

  useEffect(() => {
    let alive = true
    profileApi
      .mfaStatus(api)
      .then((data) => {
        if (alive) setEnabled(data.enabled)
      })
      .catch((err) => notify(errorMessage(err, '加载二次验证状态失败'), 'error'))
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [api, notify])

  function reset() {
    setSetup(null)
    setCode('')
    setMode('idle')
  }

  async function startSetup() {
    setBusy(true)
    try {
      const data = await profileApi.mfaSetup(api)
      setSetup(data)
      setCode('')
      setMode('enable')
    } catch (err) {
      notify(errorMessage(err, '获取动态口令密钥失败'), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function submitCode() {
    if (!/^\d{6}$/.test(code)) {
      notify('请输入 6 位数字动态口令', 'warning')
      return
    }
    setBusy(true)
    try {
      const res =
        mode === 'enable' ? await profileApi.mfaEnable(api, code) : await profileApi.mfaDisable(api, code)
      setEnabled(res.enabled)
      notify(res.enabled ? '二次验证已开启' : '二次验证已关闭', 'success')
      reset()
    } catch (err) {
      notify(errorMessage(err, '动态口令校验失败'), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text)
      notify(`${label}已复制`, 'success')
    } catch {
      notify('复制失败，请手动选中复制', 'warning')
    }
  }

  return (
    <Card
      title="二次验证（MFA）"
      className="dt-profile-card"
      actions={
        mode === 'idle' && !loading ? (
          enabled ? (
            <Button variant="danger" size="sm" onClick={() => setMode('disable')}>
              关闭二次验证
            </Button>
          ) : (
            <Button variant="primary" size="sm" loading={busy} onClick={() => void startSetup()}>
              开启二次验证
            </Button>
          )
        ) : null
      }
    >
      <p className="dt-profile-hint">
        开启后，登录时除了账号密码还需输入验证器中的 6 位动态口令（TOTP，RFC 6238，每 30 秒更新）。
      </p>
      {loading ? (
        <div className="dt-profile-loading">
          <Spin />
        </div>
      ) : (
        <div className="dt-profile-mfa">
          <div className="dt-profile-row-inline">
            <span className="dt-profile-label">当前状态</span>
            <Badge type={enabled ? 'success' : 'muted'}>{enabled ? '已开启' : '未开启'}</Badge>
          </div>

          {mode === 'enable' && setup && (
            <div className="dt-profile-mfa-panel">
              <div className="dt-profile-mfa-title">1. 添加验证器密钥</div>
              <p className="dt-profile-muted">
                在身份验证器应用中手动输入以下密钥，或复制 otpauth 配置链接导入：
              </p>
              <div className="dt-profile-secret">
                <code className="dt-profile-mono">{setup.secret}</code>
                <Button size="sm" onClick={() => void copy(setup.secret, '密钥')}>
                  复制密钥
                </Button>
              </div>
              <div className="dt-profile-secret">
                <code className="dt-profile-mono dt-profile-uri">{setup.otpauth_uri}</code>
                <Button size="sm" onClick={() => void copy(setup.otpauth_uri, '配置链接')}>
                  复制链接
                </Button>
              </div>
              <div className="dt-profile-mfa-title">2. 输入动态口令确认开启</div>
              <div className="dt-profile-mfa-code">
                <Input
                  placeholder="6 位动态口令"
                  value={code}
                  maxLength={6}
                  inputMode="numeric"
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  onPressEnter={() => void submitCode()}
                />
                <Button variant="primary" loading={busy} onClick={() => void submitCode()}>
                  确认开启
                </Button>
                <Button onClick={reset}>取消</Button>
              </div>
            </div>
          )}

          {mode === 'disable' && (
            <div className="dt-profile-mfa-panel">
              <div className="dt-profile-mfa-title">关闭二次验证</div>
              <p className="dt-profile-muted">请输入验证器当前的 6 位动态口令以确认关闭。</p>
              <div className="dt-profile-mfa-code">
                <Input
                  placeholder="6 位动态口令"
                  value={code}
                  maxLength={6}
                  inputMode="numeric"
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  onPressEnter={() => void submitCode()}
                />
                <Button variant="danger" loading={busy} onClick={() => void submitCode()}>
                  确认关闭
                </Button>
                <Button onClick={reset}>取消</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
