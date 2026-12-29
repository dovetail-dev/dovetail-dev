import { Form, Input, Spin } from 'antd'
import { useEffect, useState } from 'react'
import { Button, Card } from '@dovetail-dev/ui'
import { useDovetail } from '../shell'
import { profileApi } from './api'
import { errorMessage, type ProfileOut, type ProfileUpdateBody } from './types'

interface ProfileSummary {
  role_names?: string[]
  dept_name?: string
  position_name?: string
  data_scope?: string
}

/** 基本资料：修改全局账号资料，租户成员关系不受影响。 */
export function ProfileBasicsCard() {
  const { api, notify } = useDovetail()
  const [form] = Form.useForm<ProfileUpdateBody>()
  const [profile, setProfile] = useState<ProfileOut | null>(null)
  const [summary, setSummary] = useState<ProfileSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let alive = true
    Promise.all([profileApi.get(api), api.get<ProfileSummary>('api/v1/auth/me').catch(() => null)])
      .then(([data, me]) => {
        if (!alive) return
        setProfile(data)
        setSummary(me)
      })
      .catch((err) => notify(errorMessage(err, '加载个人资料失败'), 'error'))
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [api, notify])

  // Form 挂载后再回填，避免未连接表单实例时调用 setFieldsValue 产生 React 警告
  useEffect(() => {
    if (loading || !profile) return
    form.setFieldsValue({
      real_name: profile.real_name,
      phone: profile.phone || '',
      email: profile.email || '',
    })
  }, [loading, profile, form])

  async function submit(values: ProfileUpdateBody) {
    setSaving(true)
    try {
      const updated = await profileApi.update(api, {
        real_name: values.real_name.trim(),
        phone: values.phone?.trim() || null,
        email: values.email?.trim() || null,
      })
      setProfile(updated)
      form.setFieldsValue({
        real_name: updated.real_name,
        phone: updated.phone || '',
        email: updated.email || '',
      })
      notify('资料已保存', 'success')
    } catch (err) {
      notify(errorMessage(err, '保存资料失败'), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="基本资料" className="dt-profile-card">
      <p className="dt-profile-hint">
        账号为全局身份，修改资料在所有租户中同步生效；姓名、手机与邮箱由本人维护。
      </p>
      {loading ? (
        <div className="dt-profile-loading">
          <Spin />
        </div>
      ) : (
        <Form form={form} layout="vertical" onFinish={submit} className="dt-profile-form">
          <div className="dt-profile-readonly">
            <span className="dt-profile-label">登录账号</span>
            <span className="dt-profile-mono">{profile?.username || '—'}</span>
          </div>
          <div className="dt-profile-summary">
            <div>
              <span className="dt-profile-label">角色</span>
              <span>{summary?.role_names?.join(' / ') || '—'}</span>
            </div>
            <div>
              <span className="dt-profile-label">部门 / 岗位</span>
              <span>{[summary?.dept_name, summary?.position_name].filter(Boolean).join(' / ') || '—'}</span>
            </div>
            <div>
              <span className="dt-profile-label">数据范围</span>
              <span>{summary?.data_scope || '—'}</span>
            </div>
          </div>
          <Form.Item
            label="姓名"
            name="real_name"
            rules={[
              { required: true, message: '请输入姓名' },
              { whitespace: true, message: '请输入姓名' },
            ]}
          >
            <Input placeholder="请输入真实姓名" maxLength={100} />
          </Form.Item>
          <Form.Item label="手机号" name="phone">
            <Input placeholder="请输入手机号" maxLength={20} />
          </Form.Item>
          <Form.Item label="邮箱" name="email" rules={[{ type: 'email', message: '邮箱格式不正确' }]}>
            <Input placeholder="请输入邮箱" maxLength={128} />
          </Form.Item>
          <Form.Item>
            <Button variant="primary" htmlType="submit" loading={saving}>
              保存资料
            </Button>
          </Form.Item>
        </Form>
      )}
    </Card>
  )
}
