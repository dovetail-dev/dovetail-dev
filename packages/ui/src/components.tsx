import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import './components.css'

type ButtonVariant = 'default' | 'primary' | 'danger' | 'text'
type ButtonSize = 'md' | 'sm'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  default: '',
  primary: 'dt-btn-primary',
  danger: 'dt-btn-danger',
  text: 'dt-btn-text',
}

export function Button({ variant = 'default', size = 'md', loading = false, className, children, disabled, ...rest }: ButtonProps) {
  const cls = ['dt-btn', VARIANT_CLASS[variant], size === 'sm' ? 'dt-btn-sm' : '', className || '']
    .filter(Boolean)
    .join(' ')
  return (
    <button type="button" className={cls} disabled={disabled || loading} {...rest}>
      {loading && <span className="dt-spinner" aria-hidden />}
      {children}
    </button>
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
      <input className={`dt-input ${className || ''}`} {...rest} />
      {error && <span className="dt-field-error">{error}</span>}
    </label>
  )
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  options: Array<{ label: string; value: string }>
  error?: string
}

export function Select({ label, options, error, className, ...rest }: SelectProps) {
  return (
    <label className="dt-field">
      {label && <span className="dt-field-label">{label}</span>}
      <select className={`dt-select ${className || ''}`} {...rest}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {error && <span className="dt-field-error">{error}</span>}
    </label>
  )
}

export function Card({ title, actions, children, className }: {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`dt-card ${className || ''}`}>
      {(title || actions) && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {title && <h3 className="dt-card-title">{title}</h3>}
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

export type BadgeType = 'success' | 'warning' | 'danger' | 'info' | 'muted'

export function Badge({ type = 'muted', children }: { type?: BadgeType; children: ReactNode }) {
  return <span className={`dt-badge dt-badge-${type}`}>{children}</span>
}

export function Spinner() {
  return <span className="dt-spinner" role="status" aria-label="加载中" />
}

export function Empty({ text = '暂无数据' }: { text?: string }) {
  return <div className="dt-empty">{text}</div>
}
