import { Drawer as AntDrawer } from 'antd'
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Resolver,
  type UseFormReturn,
} from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { ZodType } from 'zod'
import type { ReactNode } from 'react'
import { Button } from './components'

/** 侧滑抽屉：antd Drawer 封装。 */
export function Drawer({
  open,
  title,
  onClose,
  children,
  footer,
  width = 420,
}: {
  open: boolean
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  width?: number
}) {
  return (
    <AntDrawer open={open} title={title} onClose={onClose} footer={footer} size={width} destroyOnHidden>
      {children}
    </AntDrawer>
  )
}

export interface FormDrawerProps<T extends FieldValues> {
  open: boolean
  title: string
  schema: ZodType<T, FieldValues>
  defaultValues: DefaultValues<T>
  /** 渲染表单字段；通过 form 属性拿 register/error */
  fields: (form: UseFormReturn<T>) => ReactNode
  onSubmit: (values: T) => Promise<void> | void
  onClose: () => void
  submitText?: string
}

/** 表单抽屉：antd Drawer + react-hook-form + zod 校验的一体化容器。 */
export function FormDrawer<T extends FieldValues>({
  open,
  title,
  schema,
  defaultValues,
  fields,
  onSubmit,
  onClose,
  submitText = '保存',
}: FormDrawerProps<T>) {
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
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button
            variant="text"
            onClick={() => {
              form.reset(defaultValues)
              onClose()
            }}
          >
            取消
          </Button>
          <Button
            variant="primary"
            loading={form.formState.isSubmitting}
            onClick={() => void form.handleSubmit(handleSubmit)()}
          >
            {submitText}
          </Button>
        </div>
      }
    >
      <form onSubmit={form.handleSubmit(handleSubmit)} noValidate>
        {fields(form)}
      </form>
    </Drawer>
  )
}
