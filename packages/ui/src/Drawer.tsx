import * as Dialog from '@radix-ui/react-dialog'
import { useForm, type DefaultValues, type FieldValues, type Resolver, type UseFormReturn } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { ZodType } from 'zod'
import type { ReactNode } from 'react'
import { Button } from './components'
import './components.css'

/** 侧滑抽屉：表单容器的无头实现（Radix Dialog 行为 + dt-drawer 样式）。 */
export function Drawer({ open, title, onClose, children, footer }: {
  open: boolean
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="dt-overlay" />
        <Dialog.Content className="dt-drawer" aria-describedby={undefined}>
          <div className="dt-drawer-header">
            <Dialog.Title className="dt-drawer-title">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="text" size="sm" aria-label="关闭">✕</Button>
            </Dialog.Close>
          </div>
          <div className="dt-drawer-body">{children}</div>
          {footer && <div className="dt-drawer-footer">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export interface FormDrawerProps<T extends FieldValues> {
  open: boolean
  title: string
  schema: ZodType<T, any, any>
  defaultValues: DefaultValues<T>
  /** 渲染表单字段；通过 form 属性拿 register/error */
  fields: (form: UseFormReturn<T>) => ReactNode
  onSubmit: (values: T) => Promise<void> | void
  onClose: () => void
  submitText?: string
}

/** 表单抽屉：Radix Drawer + react-hook-form + zod 校验的一体化容器。 */
export function FormDrawer<T extends FieldValues>({ open, title, schema, defaultValues, fields, onSubmit, onClose, submitText = '保存' }: FormDrawerProps<T>) {
  const form = useForm<T>({
    resolver: zodResolver(schema) as unknown as Resolver<T>,
    defaultValues,
    mode: 'onSubmit',
  })

  async function handleSubmit(values: T) {
    await onSubmit(values)
    form.reset(defaultValues)
    onClose()
  }

  return (
    <Drawer
      open={open}
      title={title}
      onClose={() => {
        form.reset(defaultValues)
        onClose()
      }}
      footer={(
        <>
          <Button
            variant="text"
            onClick={() => {
              form.reset(defaultValues)
              onClose()
            }}
          >
            取消
          </Button>
          <Button variant="primary" loading={form.formState.isSubmitting} onClick={() => void form.handleSubmit(handleSubmit)()}>
            {submitText}
          </Button>
        </>
      )}
    >
      <form onSubmit={form.handleSubmit(handleSubmit)} noValidate>
        {fields(form)}
      </form>
    </Drawer>
  )
}
