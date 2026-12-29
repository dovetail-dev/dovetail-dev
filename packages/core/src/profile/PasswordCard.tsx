import { Form, Input } from 'antd'
import { useState } from 'react'
import { Button, Card } from '@dovetail-dev/ui'
import { useDovetail } from '../shell'
import { profileApi } from './api'
import { errorMessage, type ChangePasswordBody } from './types'

interface PasswordFormValues extends ChangePasswordBody {
  confirm_password: string
}

/** 修改密码：校验旧密码，拒绝与旧密码相同；成功后清空表单。 */
export function PasswordCard() {
  const { api, notify } = useDovetail()
  const [form] = Form.useForm<PasswordFormValues>()
  const [saving, setSaving] = useState(false)

  async function submit(values: PasswordFormValues) {
    setSaving(true)
    try {
      await profileApi.changePassword(api, {
        old_password: values.old_password,
        new_password: values.new_password,
      })
      form.resetFields()
      notify('密码已修改，请使用新密码登录', 'success')
    } catch (err) {
      notify(errorMessage(err, '修改密码失败'), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="修改密码" className="dt-profile-card">
      <p className="dt-profile-hint">密码修改后对新登录立即生效；当前已登录会话不会自动退出。</p>
      <Form form={form} layout="vertical" onFinish={submit} className="dt-profile-form">
        <Form.Item
          label="当前密码"
          name="old_password"
          rules={[{ required: true, message: '请输入当前密码' }]}
        >
          <Input.Password placeholder="请输入当前密码" autoComplete="current-password" />
        </Form.Item>
        <Form.Item
          label="新密码"
          name="new_password"
          rules={[
            { required: true, message: '请输入新密码' },
            { min: 8, message: '新密码至少 8 位' },
            { max: 128, message: '新密码最多 128 位' },
          ]}
        >
          <Input.Password placeholder="请输入新密码" autoComplete="new-password" maxLength={128} />
        </Form.Item>
        <Form.Item
          label="确认新密码"
          name="confirm_password"
          dependencies={['new_password']}
          rules={[
            { required: true, message: '请再次输入新密码' },
            ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value || getFieldValue('new_password') === value) return Promise.resolve()
                return Promise.reject(new Error('两次输入的新密码不一致'))
              },
            }),
          ]}
        >
          <Input.Password placeholder="请再次输入新密码" autoComplete="new-password" />
        </Form.Item>
        <Form.Item>
          <Button variant="primary" htmlType="submit" loading={saving}>
            修改密码
          </Button>
        </Form.Item>
      </Form>
    </Card>
  )
}
