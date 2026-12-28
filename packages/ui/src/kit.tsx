import {
  Alert as AntAlert,
  AutoComplete as AntAutoComplete,
  DatePicker,
  Input as AntInput,
  InputNumber as AntInputNumber,
  Modal as AntModal,
  Popconfirm as AntPopconfirm,
  Radio as AntRadio,
  Select as AntSelect,
  Switch as AntSwitch,
  Tooltip as AntTooltip,
  Tree as AntTree,
  TreeSelect as AntTreeSelect,
  Descriptions as AntDescriptions,
  Tag as AntTag,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import type { ReactNode } from 'react'
import { Button } from './components'
import './components.css'

function toWidth(width?: number | string): React.CSSProperties['width'] {
  return typeof width === 'number' ? `${width}px` : width
}

export interface Option {
  label: string
  value: string
  disabled?: boolean
}

/* ------------------------------ 基础输入控件 ------------------------------ */

export function TextInput({
  value,
  onChange,
  placeholder,
  width = 200,
  allowClear = true,
  onEnter,
  disabled,
  type = 'text',
  autoFocus,
}: {
  value?: string
  onChange?: (value: string) => void
  placeholder?: string
  width?: number | string
  allowClear?: boolean
  onEnter?: () => void
  disabled?: boolean
  type?: string
  autoFocus?: boolean
}) {
  return (
    <AntInput
      value={value}
      allowClear={allowClear}
      placeholder={placeholder}
      disabled={disabled}
      type={type}
      autoFocus={autoFocus}
      style={{ width: toWidth(width) }}
      onChange={(e) => onChange?.(e.target.value)}
      onPressEnter={() => onEnter?.()}
    />
  )
}

export function SelectInput({
  value,
  onChange,
  options,
  placeholder,
  width = 120,
  allowClear = true,
  mode,
  disabled,
  showSearch,
}: {
  value?: string | string[]
  onChange?: (value: string | string[]) => void
  options: Option[]
  placeholder?: string
  width?: number | string
  allowClear?: boolean
  mode?: 'multiple'
  disabled?: boolean
  showSearch?: boolean
}) {
  return (
    <AntSelect
      value={value === '' ? undefined : value}
      allowClear={allowClear}
      placeholder={placeholder}
      disabled={disabled}
      mode={mode}
      showSearch={showSearch}
      optionFilterProp="label"
      style={{ width: toWidth(width) }}
      options={options}
      onChange={(v) => onChange?.(v as string | string[])}
    />
  )
}

/** 可自由输入的下拉输入框（对齐旧版 el-select allow-create，用于权限点等可新建取值） */
export function AutoCompleteInput({
  value,
  onChange,
  options,
  placeholder,
  width = '100%',
  allowClear = true,
}: {
  value?: string
  onChange?: (value: string) => void
  options: Option[]
  placeholder?: string
  width?: number | string
  allowClear?: boolean
}) {
  return (
    <AntAutoComplete
      value={value}
      options={options.map((item) => ({ value: item.value, label: item.label }))}
      allowClear={allowClear}
      placeholder={placeholder}
      style={{ width: toWidth(width) }}
      filterOption={(input, option) =>
        String(option?.value ?? '')
          .toLowerCase()
          .includes(input.toLowerCase()) ||
        String(option?.label ?? '')
          .toLowerCase()
          .includes(input.toLowerCase())
      }
      onChange={(v) => onChange?.(v ?? '')}
    />
  )
}

export function DateRangeInput({
  value,
  onChange,
  width = 330,
}: {
  /** [start, end]，格式 YYYY-MM-DDTHH:mm:ss */
  value: [string, string] | null
  onChange: (value: [string, string] | null) => void
  width?: number | string
}) {
  const range = value ? [dayjs(value[0]), dayjs(value[1])] : null
  return (
    <DatePicker.RangePicker
      showTime
      value={range as [Dayjs, Dayjs] | null}
      placeholder={['开始时间', '结束时间']}
      style={{ width: toWidth(width) }}
      format="YYYY-MM-DD HH:mm:ss"
      onChange={(dates) => {
        if (!dates || !dates[0] || !dates[1]) {
          onChange(null)
          return
        }
        onChange([dates[0].format('YYYY-MM-DDTHH:mm:ss'), dates[1].format('YYYY-MM-DDTHH:mm:ss')])
      }}
    />
  )
}

export function NumberInput({
  value,
  onChange,
  min,
  max,
  width = 120,
  placeholder,
}: {
  value?: number
  onChange?: (value: number | null) => void
  min?: number
  max?: number
  width?: number | string
  placeholder?: string
}) {
  return (
    <AntInputNumber
      value={value}
      min={min}
      max={max}
      placeholder={placeholder}
      style={{ width: toWidth(width) }}
      onChange={(v) => onChange?.(typeof v === 'number' ? v : null)}
    />
  )
}

export function TextArea({
  value,
  onChange,
  rows = 3,
  placeholder,
  disabled,
}: {
  value?: string
  onChange?: (value: string) => void
  rows?: number
  placeholder?: string
  disabled?: boolean
}) {
  return (
    <AntInput.TextArea
      value={value}
      rows={rows}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => onChange?.(e.target.value)}
    />
  )
}

export function RadioInput({
  value,
  onChange,
  options,
}: {
  value?: string
  onChange?: (value: string) => void
  options: Option[]
}) {
  return (
    <AntRadio.Group
      value={value}
      options={options}
      optionType="default"
      onChange={(e) => onChange?.(String(e.target.value))}
    />
  )
}

export function SwitchInput({
  checked,
  onChange,
  disabled,
}: {
  checked?: boolean
  onChange?: (checked: boolean) => void
  disabled?: boolean
}) {
  return <AntSwitch checked={checked} disabled={disabled} onChange={(v) => onChange?.(v)} />
}

/* ------------------------------ 表单域 ------------------------------ */

/** 纵向表单域：标签在上、控件在下（对齐旧版 el-form label-position=top） */
export function FormField({
  label,
  required,
  hint,
  children,
}: {
  label?: ReactNode
  required?: boolean
  hint?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="dt-form-item">
      {label !== undefined && (
        <label className="dt-form-label">
          {required && <span className="dt-form-required">*</span>}
          {label}
        </label>
      )}
      <div className="dt-form-control">{children}</div>
      {hint && <div className="dt-form-hint">{hint}</div>}
    </div>
  )
}

/** 状态圆点（对齐旧版 .status-dot） */
export function StatusDot({ status }: { status: string }) {
  return <span className={`status-dot ${status === 'active' ? 'active' : 'disabled'}`} />
}

/** 只读代码块/链接块（用于邀请链接等） */
export function ReadonlyBox({
  value,
  onCopy,
  copyText = '复制',
}: {
  value: string
  onCopy?: () => void
  copyText?: string
}) {
  return (
    <div className="dt-readonly-box">
      <code>{value}</code>
      {onCopy && (
        <Button size="sm" onClick={onCopy}>
          {copyText}
        </Button>
      )}
    </div>
  )
}

/* ------------------------------ 树 / 树选择 ------------------------------ */

export interface TreeOption {
  key: string
  title: string
  children?: TreeOption[]
}

export function TreeCheck({
  treeData,
  checkedKeys,
  onChange,
  maxHeight = 260,
}: {
  treeData: TreeOption[]
  checkedKeys: string[]
  onChange: (keys: string[]) => void
  maxHeight?: number
}) {
  return (
    <div className="dt-tree-box" style={{ maxHeight }}>
      <AntTree
        checkable
        selectable={false}
        defaultExpandAll
        checkedKeys={checkedKeys}
        treeData={treeData}
        onCheck={(keys) => {
          const list = Array.isArray(keys) ? keys : keys.checked
          onChange(list.map(String))
        }}
      />
    </div>
  )
}

export interface TreeSelectOption {
  value: string
  title: string
  children?: TreeSelectOption[]
}

export function TreeSelectInput({
  value,
  onChange,
  treeData,
  placeholder,
  allowClear = true,
  disabled,
  width = '100%',
}: {
  value?: string | null
  onChange?: (value: string | null) => void
  treeData: TreeSelectOption[]
  placeholder?: string
  allowClear?: boolean
  disabled?: boolean
  width?: number | string
}) {
  return (
    <AntTreeSelect
      value={value ?? undefined}
      treeData={treeData}
      allowClear={allowClear}
      disabled={disabled}
      showSearch
      treeNodeFilterProp="title"
      treeDefaultExpandAll
      placeholder={placeholder}
      style={{ width: toWidth(width) }}
      onChange={(v) => onChange?.(v === undefined || v === null ? null : String(v))}
    />
  )
}

/* ------------------------------ 弹窗 / 提示 ------------------------------ */

export function ModalDialog({
  open,
  title,
  onClose,
  onOk,
  okText = '保存',
  cancelText = '取消',
  loading = false,
  width = 520,
  children,
  footer,
}: {
  open: boolean
  title: ReactNode
  onClose: () => void
  onOk?: () => void
  okText?: string
  cancelText?: string
  loading?: boolean
  width?: number
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <AntModal
      open={open}
      title={title}
      width={width}
      onCancel={onClose}
      destroyOnHidden
      footer={
        footer === undefined ? (
          <div className="dt-modal-footer">
            <Button onClick={onClose}>{cancelText}</Button>
            {onOk && (
              <Button variant="primary" loading={loading} onClick={onOk}>
                {okText}
              </Button>
            )}
          </div>
        ) : (
          footer
        )
      }
    >
      {children}
    </AntModal>
  )
}

export function PopconfirmBox({
  title,
  onConfirm,
  children,
  okText = '确定',
  cancelText = '取消',
}: {
  title: string
  onConfirm: () => void
  children: ReactNode
  okText?: string
  cancelText?: string
}) {
  return (
    <AntPopconfirm title={title} onConfirm={onConfirm} okText={okText} cancelText={cancelText}>
      <span>{children}</span>
    </AntPopconfirm>
  )
}

export function AlertBox({
  type = 'info',
  message,
  description,
  showIcon = true,
}: {
  type?: 'info' | 'success' | 'warning' | 'error'
  message?: ReactNode
  description?: ReactNode
  showIcon?: boolean
}) {
  return (
    <AntAlert
      className="dt-alert"
      type={type}
      message={message}
      description={description}
      showIcon={showIcon}
      closable={false}
    />
  )
}

/* ------------------------------ 描述列表 / 标签 ------------------------------ */

export interface DescriptionItem {
  label: ReactNode
  children: ReactNode
}

export function DescriptionsList({ items, column = 1 }: { items: DescriptionItem[]; column?: number }) {
  return (
    <AntDescriptions
      column={column}
      size="small"
      bordered
      items={items.map((item, index) => ({
        key: String(index),
        label: item.label,
        children: item.children,
      }))}
    />
  )
}

export function TagBox({ color, children }: { color?: string; children: ReactNode }) {
  return (
    <AntTag color={color} style={{ marginInlineEnd: 4 }}>
      {children}
    </AntTag>
  )
}

export function TooltipBox({ title, children }: { title: string; children: ReactNode }) {
  return <AntTooltip title={title}>{children}</AntTooltip>
}

/* ------------------------------ 页面面板 ------------------------------ */

/**
 * 一屏式页面面板（对齐旧版 PagePanel / TreeTableLayout）：
 * 可选左侧栏（树）+ 搜索区 + 工具栏 + 主体（flex 撑满）+ 页脚。
 */
export function PagePanel({
  aside,
  asideWidth = 220,
  search,
  toolbar,
  footer,
  children,
  padded = true,
}: {
  aside?: ReactNode
  asideWidth?: number | string
  search?: ReactNode
  toolbar?: ReactNode
  footer?: ReactNode
  children: ReactNode
  padded?: boolean
}) {
  return (
    <section className="dt-panel">
      {aside && (
        <aside className="dt-panel-aside" style={{ width: toWidth(asideWidth) }}>
          {aside}
        </aside>
      )}
      <div className={`dt-panel-main${padded ? '' : ' no-padding'}`}>
        {(search || toolbar) && (
          <div className="dt-panel-toolbar">
            {search && <div className="dt-panel-row">{search}</div>}
            {toolbar && <div className="dt-panel-row">{toolbar}</div>}
          </div>
        )}
        <div className="dt-panel-body">{children}</div>
        {footer && <div className="dt-panel-footer">{footer}</div>}
      </div>
    </section>
  )
}

/** 行内占位：把搜索区右侧内容推到最右 */
export function ToolbarSpacer() {
  return <div className="dt-toolbar-spacer" />
}

export { dayjs }
