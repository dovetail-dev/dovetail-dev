import { Button, NumberInput, SelectInput, TextInput, type Option } from '@dovetail-dev/ui'
import { useMemo } from 'react'
import type { MenuTemplateNode, PermissionOption } from '../../types'

const TYPE_OPTIONS: Option[] = [
  { label: '目录', value: 'directory' },
  { label: '页面', value: 'menu' },
  { label: '按钮', value: 'button' },
  { label: '外链', value: 'link' },
]

/** 与门户前端 resolveMenuPath 一致：相对段按父级拼接，绝对路径原样使用。 */
export function fullRoute(parentPath: string, segment?: string | null): string {
  const parent = (parentPath || '').replace(/\/+$/, '')
  const raw = (segment || '').trim()
  if (!raw) return parent
  if (raw.startsWith('/')) return raw.replace(/\/+$/, '')
  const part = raw.replace(/^\/+|\/+$/g, '')
  return parent ? `${parent}/${part}` : `/${part}`
}

/** 去掉空字符串字段，避免模板里堆一层 null/"" 干扰对账 */
export function stripEmptyTemplate(node: MenuTemplateNode): MenuTemplateNode {
  const result: MenuTemplateNode = {
    key: (node.key || '').trim(),
    name: (node.name || '').trim(),
    type: node.type,
    sort: Number(node.sort) || 0,
  }
  for (const field of ['path', 'url', 'icon', 'permission', 'parent_key'] as const) {
    const value = node[field]
    if (typeof value === 'string' && value.trim()) result[field] = value.trim()
  }
  if (node.children?.length) result.children = node.children.map(stripEmptyTemplate)
  return result
}

/** 权限点快照从默认菜单模板全树汇总（与服务端保持一致） */
export function collectPermissions(nodes: MenuTemplateNode[]): string[] {
  const result: string[] = []
  const walk = (items: MenuTemplateNode[]): void => {
    for (const node of items) {
      const code = node.permission?.trim()
      if (code && !result.includes(code)) result.push(code)
      walk(node.children || [])
    }
  }
  walk(nodes)
  return result
}

/** 校验整棵树，返回错误文案；空数组表示通过 */
export function validateMenuTemplate(nodes: MenuTemplateNode[], maxDepth = 5): string[] {
  const errors: string[] = []
  const keys = new Set<string>()
  const walk = (items: MenuTemplateNode[], level: number): void => {
    for (const node of items) {
      const label = node.name || node.key || '未命名节点'
      const key = node.key?.trim()
      if (!key) errors.push(`「${label}」缺少节点标识 key`)
      else if (keys.has(key)) errors.push(`节点标识「${key}」重复`)
      else keys.add(key)
      if (!node.name?.trim()) errors.push(`节点「${key || '?'}」缺少名称`)
      if (node.type === 'menu') {
        if (!node.path?.trim()) errors.push(`「${label}」类型为页面，必须填写路由段（相对父级）`)
        if (!node.permission?.trim()) errors.push(`「${label}」类型为页面，必须选择门户权限点`)
      }
      if (node.type === 'link' && !node.url?.trim()) {
        errors.push(`「${label}」类型为外链，必须填写 URL`)
      }
      if (node.type === 'button' && !node.permission?.trim()) {
        errors.push(`「${label}」类型为按钮，建议绑定权限点`)
      }
      if (level > maxDepth) errors.push(`「${label}」超过最大层级 ${maxDepth}`)
      walk(node.children || [], level + 1)
    }
  }
  walk(nodes, 1)
  return errors
}

function newNode(sort: number): MenuTemplateNode {
  return { key: '', name: '', type: 'menu', sort, children: [] }
}

/** 功能默认菜单模板的可视化编辑器（对齐旧版 FeatureMenuEditor.vue） */
export function FeatureMenuEditor({
  nodes,
  permissions,
  onChange,
  depth = 0,
  maxDepth = 5,
  parentPath = '',
}: {
  nodes: MenuTemplateNode[]
  permissions: PermissionOption[]
  onChange: (nodes: MenuTemplateNode[]) => void
  depth?: number
  maxDepth?: number
  parentPath?: string
}) {
  const canAddChild = depth + 1 < maxDepth

  // 模板里已填但代码清单里没有的历史权限点：保留展示，保存时会被服务端拒绝
  const permissionOptions = useMemo<Option[]>(() => {
    const known = new Set(permissions.map((item) => item.code))
    const options = permissions.map((item) => ({
      label: `${item.code} · ${item.summary}`,
      value: item.code,
    }))
    const extras: string[] = []
    const walk = (items: MenuTemplateNode[]): void => {
      for (const node of items) {
        const code = node.permission?.trim()
        if (code && !known.has(code) && !extras.includes(code)) extras.push(code)
        walk(node.children || [])
      }
    }
    walk(nodes)
    for (const code of extras) {
      options.push({ label: `${code} · 代码清单中未声明，建议核对`, value: code })
    }
    return options
  }, [permissions, nodes])

  function update(index: number, next: MenuTemplateNode) {
    const copy = [...nodes]
    copy[index] = next
    onChange(copy)
  }

  function addNode() {
    onChange([...nodes, newNode(nodes.length)])
  }

  function addChild(node: MenuTemplateNode, index: number) {
    const children = [...(node.children || []), newNode(node.children?.length || 0)]
    update(index, { ...node, children })
  }

  function removeNode(index: number) {
    onChange(nodes.filter((_, i) => i !== index))
  }

  function move(index: number, step: number) {
    const target = index + step
    if (target < 0 || target >= nodes.length) return
    const copy = [...nodes]
    const [current] = copy.splice(index, 1)
    copy.splice(target, 0, current)
    onChange(copy.map((node, i) => ({ ...node, sort: i })))
  }

  return (
    <div className="dt-ops-menu-editor">
      {nodes.map((node, index) => {
        const route = fullRoute(parentPath, node.path)
        return (
          <div key={index} className="dt-ops-menu-node">
            <div className="dt-ops-node-head">
              <span className="dt-ops-node-level dt-mono">L{depth + 1}</span>
              <SelectInput
                value={node.type}
                onChange={(v) =>
                  update(index, { ...node, type: String(v ?? 'menu') as MenuTemplateNode['type'] })
                }
                options={TYPE_OPTIONS}
                width={108}
                allowClear={false}
              />
              <TextInput
                value={node.name}
                onChange={(v) => update(index, { ...node, name: v })}
                placeholder="显示名称"
                width={150}
              />
              <div className="dt-ops-key-input">
                <TextInput
                  value={node.key}
                  onChange={(v) => update(index, { ...node, key: v })}
                  placeholder="节点标识 key"
                  width="100%"
                />
              </div>
              <NumberInput
                value={node.sort ?? 0}
                onChange={(v) => update(index, { ...node, sort: v ?? 0 })}
                min={0}
                width={92}
              />
              <div className="dt-ops-node-actions">
                {canAddChild && node.type !== 'button' && (
                  <Button variant="link" size="sm" onClick={() => addChild(node, index)}>
                    加子
                  </Button>
                )}
                <Button variant="link" size="sm" disabled={index === 0} onClick={() => move(index, -1)}>
                  ↑
                </Button>
                <Button
                  variant="link"
                  size="sm"
                  disabled={index === nodes.length - 1}
                  onClick={() => move(index, 1)}
                >
                  ↓
                </Button>
                <Button variant="link" size="sm" onClick={() => removeNode(index)}>
                  删除
                </Button>
              </div>
            </div>

            <div className="dt-ops-node-fields">
              {(node.type === 'directory' || node.type === 'menu') && (
                <>
                  <label>路由段</label>
                  <TextInput
                    value={node.path ?? ''}
                    onChange={(v) => update(index, { ...node, path: v })}
                    placeholder={node.type === 'menu' ? 'user' : 'system'}
                    width="100%"
                  />
                  <label>完整路由</label>
                  <div className="dt-ops-path-preview dt-mono">{route || '—'}</div>
                  <label>图标</label>
                  <TextInput
                    value={node.icon ?? ''}
                    onChange={(v) => update(index, { ...node, icon: v })}
                    placeholder="图标名，如 Setting"
                    width="100%"
                  />
                </>
              )}
              {node.type === 'link' && (
                <>
                  <label>外链 URL</label>
                  <TextInput
                    value={node.url ?? ''}
                    onChange={(v) => update(index, { ...node, url: v })}
                    placeholder="https://example.com"
                    width="100%"
                  />
                </>
              )}
              {(node.type === 'menu' || node.type === 'button') && (
                <>
                  <label>权限点</label>
                  <SelectInput
                    value={node.permission ?? ''}
                    onChange={(v) => update(index, { ...node, permission: v ? String(v) : null })}
                    options={permissionOptions}
                    placeholder="从门户端已声明权限点中选择"
                    width="100%"
                    showSearch
                  />
                </>
              )}
              <label>挂载父级 key</label>
              <TextInput
                value={node.parent_key ?? ''}
                onChange={(v) => update(index, { ...node, parent_key: v })}
                placeholder="选填；填其他功能的目录 key 可跨功能挂载，如 system"
                width="100%"
              />
            </div>

            {node.children?.length ? (
              <div className="dt-ops-node-children">
                <FeatureMenuEditor
                  nodes={node.children}
                  permissions={permissions}
                  onChange={(children) => update(index, { ...node, children })}
                  depth={depth + 1}
                  maxDepth={maxDepth}
                  parentPath={route}
                />
              </div>
            ) : null}
          </div>
        )
      })}

      <div>
        <Button size="sm" onClick={addNode}>
          + 新增{depth ? '子' : ''}节点
        </Button>
      </div>
    </div>
  )
}

export default FeatureMenuEditor
