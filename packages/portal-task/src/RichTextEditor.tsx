import { useDovetail } from '@dovetail-dev/core'
import { useEffect, useRef, type ChangeEvent, type ClipboardEvent } from 'react'
import { uploadFile } from './common'
import './task.css'

const FILE_URL_PREFIX = '/api/v1/files/'
const FILE_URL_SUFFIX = '/download'

/** 图片粘贴压缩：最长边 1280、质量 0.75；压缩后统一上传文件模块，正文只存文件引用。 */
function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('图片解析失败'))
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const scale = Math.min(1, 1280 / Math.max(img.width, img.height))
        canvas.width = Math.max(1, Math.round(img.width * scale))
        canvas.height = Math.max(1, Math.round(img.height * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('浏览器不支持画布'))
          return
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        const mime = ['image/png', 'image/gif', 'image/webp'].includes(file.type) ? file.type : 'image/jpeg'
        resolve(canvas.toDataURL(mime, 0.75))
      }
      img.src = String(reader.result ?? '')
    }
    reader.readAsDataURL(file)
  })
}

function dataUriToFile(dataUri: string, fallbackName: string): File {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(dataUri)
  if (!match) throw new Error('图片数据格式无效')
  const mime = match[1]
  const raw = atob(match[2])
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i)
  const ext = mime.split('/')[1]?.replace('jpeg', 'jpg') ?? 'png'
  const name =
    fallbackName && fallbackName !== 'image.png'
      ? fallbackName.replace(/\.[^.]+$/, '') + '.' + ext
      : `image_${Date.now()}.${ext}`
  return new File([bytes], name, { type: mime })
}

function hasMeaningfulContent(html: string): boolean {
  if (html.includes('<img')) return true
  const div = document.createElement('div')
  div.innerHTML = html
  return Boolean(div.textContent?.trim())
}

/**
 * 轻量富文本编辑器（对齐旧版 RichTextEditor 的富文本能力）：
 * 基于 contentEditable + 浏览器格式化命令，对外交付 HTML；图片粘贴自动压缩并上传文件模块。
 */
export function RichTextEditor({
  value,
  onChange,
  placeholder = '记录进展、问题或阶段汇报…（支持 Ctrl+V 粘贴图片）',
}: {
  value: string
  onChange: (html: string) => void
  placeholder?: string
}) {
  const { api, notify } = useDovetail()
  const editorRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const lastEmitted = useRef(value)

  // 外部真实变更同步到编辑器（忽略自身 emit 回环，避免光标跳动）
  useEffect(() => {
    const el = editorRef.current
    if (!el) return
    if (value === lastEmitted.current) return
    const normalized = hasMeaningfulContent(value) ? value : ''
    if (el.innerHTML !== normalized) el.innerHTML = normalized
    lastEmitted.current = value
  }, [value])

  // 首次挂载写入初始内容
  useEffect(() => {
    const el = editorRef.current
    if (!el) return
    if (hasMeaningfulContent(value)) el.innerHTML = value
    lastEmitted.current = value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const emit = () => {
    const el = editorRef.current
    if (!el) return
    const html = el.innerHTML
    const next = hasMeaningfulContent(html) ? html : ''
    lastEmitted.current = next
    onChange(next)
  }

  const exec = (command: string, arg?: string) => {
    editorRef.current?.focus()
    document.execCommand(command, false, arg)
    emit()
  }

  const heading = (tag: 'H1' | 'H2' | 'H3' | 'P') => {
    exec('formatBlock', `<${tag}>`)
  }

  const insertLink = () => {
    const url = window.prompt('请输入链接地址', 'https://')
    if (!url || !url.trim()) return
    exec('createLink', url.trim())
  }

  const insertImageFromBlob = async (file: File) => {
    try {
      const dataUri = await compressImage(file)
      const upload = dataUriToFile(dataUri, file.name || 'image.png')
      const uploaded = await uploadFile(api, upload, 'task-inline')
      const url = `${FILE_URL_PREFIX}${uploaded.id}${FILE_URL_SUFFIX}`
      exec('insertImage', url)
    } catch {
      notify('图片上传失败，请重试', 'warning')
    }
  }

  const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const item = Array.from(event.clipboardData?.items ?? []).find((it) => it.type.startsWith('image/'))
    const file = item?.getAsFile()
    if (!file) {
      window.setTimeout(() => emit(), 0)
      return
    }
    event.preventDefault()
    void insertImageFromBlob(file)
  }

  const onPickImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) void insertImageFromBlob(file)
  }

  return (
    <div className="dt-task-rte">
      <div className="dt-task-rte-toolbar">
        <button
          type="button"
          title="标题1"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => heading('H1')}
        >
          <b>标题1</b>
        </button>
        <button
          type="button"
          title="标题2"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => heading('H2')}
        >
          <b>标题2</b>
        </button>
        <button
          type="button"
          title="标题3"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => heading('H3')}
        >
          <b>标题3</b>
        </button>
        <button
          type="button"
          title="段落"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => heading('P')}
        >
          <b>段落</b>
        </button>
        <button
          type="button"
          title="加粗"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('bold')}
        >
          <b>B</b>
        </button>
        <button
          type="button"
          title="斜体"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('italic')}
        >
          <i>I</i>
        </button>
        <button
          type="button"
          title="下划线"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('underline')}
        >
          <u>U</u>
        </button>
        <button
          type="button"
          title="无序列表"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('insertUnorderedList')}
        >
          列表
        </button>
        <span className="dt-task-rte-sep" aria-hidden="true" />
        <button
          type="button"
          title="左对齐"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('justifyLeft')}
        >
          左
        </button>
        <button
          type="button"
          title="居中对齐"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('justifyCenter')}
        >
          中
        </button>
        <button
          type="button"
          title="右对齐"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('justifyRight')}
        >
          右
        </button>
        <span className="dt-task-rte-sep" aria-hidden="true" />
        <button type="button" title="插入链接" onMouseDown={(e) => e.preventDefault()} onClick={insertLink}>
          链接
        </button>
        <button
          type="button"
          title="插入图片"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => fileRef.current?.click()}
        >
          图片
        </button>
        <button
          type="button"
          title="清除格式"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            editorRef.current?.focus()
            document.execCommand('removeFormat')
            document.execCommand('formatBlock', false, '<p>')
            emit()
          }}
        >
          清除格式
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="dt-task-hidden-file"
          onChange={onPickImage}
        />
      </div>
      <div
        ref={editorRef}
        className="dt-task-rte-content"
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={emit}
        onBlur={emit}
        onPaste={onPaste}
      />
    </div>
  )
}
