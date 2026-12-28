import {
  Button as AntButton,
  Card as AntCard,
  Empty as AntEmpty,
  Input as AntInput,
  Pagination as AntPagination,
  Select as AntSelect,
  Spin,
  Tag,
} from 'antd'
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import './components.css'

type ButtonVariant = 'default' | 'primary' | 'danger' | 'text' | 'link'
type ButtonSize = 'md' | 'sm'

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  /** antd 扩展：按钮 type（默认 button，防表单误提交） */
  htmlType?: 'button' | 'submit' | 'reset'
  /** antd 扩展：宽度铺满 */
  block?: boolean
}

function mapVariant(v: ButtonVariant): { type: 'default' | 'primary' | 'text' | 'link'; danger?: boolean } {
  switch (v) {
    case 'primary':
      return { type: 'primary' }
    case 'danger':
      return { type: 'primary', danger: true }
    case 'text':
      return { type: 'text' }
    case 'link':
      return { type: 'link' }
    default:
      return { type: 'default' }
  }
}

export function Button({
  variant = 'default',
  size = 'md',
  loading = false,
  className,
  children,
  disabled,
  htmlType,
  block,
  ...rest
}: ButtonProps) {
  const { type, danger } = mapVariant(variant)
  return (
    <AntButton
      type={type}
      danger={danger}
      size={size === 'sm' ? 'small' : 'middle'}
      loading={loading}
      disabled={disabled || loading}
      className={className}
      htmlType={htmlType}
      block={block}
      {...(rest as object)}
    >
      {children}
    </AntButton>
  )
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
}

export function Input({ label, error, className, ...rest }: InputProps) {
  return (
    <label className="dt-field">
      {label && <span className="dt-field-label">{label}</span>}
      <AntInput
        size="middle"
        className={className}
        {...(rest as object)}
        status={error ? 'error' : undefined}
      />
      {error && <span className="dt-field-error">{error}</span>}
    </label>
  )
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value'> {
  label?: string
  options: Array<{ label: string; value: string }>
  error?: string
  value?: string
  onChange?: (e: { target: { value: string } }) => void
}

export function Select({ label, options, error, className, value, onChange, ...rest }: SelectProps) {
  return (
    <label className="dt-field">
      {label && <span className="dt-field-label">{label}</span>}
      <AntSelect
        className={className}
        style={{ width: '100%' }}
        value={value || undefined}
        options={options}
        status={error ? 'error' : undefined}
        onChange={(v) => onChange?.({ target: { value: String(v) } })}
        allowClear
        {...(rest as object)}
      />
      {error && <span className="dt-field-error">{error}</span>}
    </label>
  )
}

export function Card({
  title,
  actions,
  children,
  className,
}: {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <AntCard
      className={className}
      title={title}
      extra={actions}
      styles={{ header: title || actions ? undefined : { display: 'none' } }}
      variant="outlined"
    >
      {children}
    </AntCard>
  )
}

export type BadgeType = 'success' | 'warning' | 'danger' | 'info' | 'muted'

const BADGE_COLOR: Record<BadgeType, string> = {
  success: 'green',
  warning: 'orange',
  danger: 'red',
  info: 'blue',
  muted: 'default',
}

export function Badge({ type = 'muted', children }: { type?: BadgeType; children: ReactNode }) {
  return <Tag color={BADGE_COLOR[type]}>{children}</Tag>
}

export function Spinner() {
  return <Spin />
}

export function Empty({ text = '暂无数据' }: { text?: string }) {
  return <AntEmpty description={text} image={AntEmpty.PRESENTED_IMAGE_SIMPLE} />
}

/** 分页器：对齐旧版表格页脚（右下角、含总数）。业务包经此使用，避免直接依赖 antd。 */
export const Pagination = AntPagination
