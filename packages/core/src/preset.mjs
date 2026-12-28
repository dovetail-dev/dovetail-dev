import react from '@vitejs/plugin-react'
import { dovetailPlugin } from './vite-plugin.mjs'

/**
 * 宿主 Vite 预设：一行接入 React + 包发现。
 *
 * @param {object} options
 * @param {'portal'|'ops'} options.target 宿主端类型
 * @param {boolean} [options.compiler=false] 启用 React Compiler（需安装 babel-plugin-react-compiler）
 * @param {string[]} [options.exclude] 排除的包名
 * @param {string} [options.permissionsOutput] 权限清单输出目录
 * @param {Record<string,string>} [options.proxy] 开发代理，如 { '/api': 'http://127.0.0.1:8000' }
 */
export function dovetailPreset(options) {
  const { target, compiler = false, ...rest } = options || {}
  const reactOptions = compiler
    ? { babel: { plugins: ['babel-plugin-react-compiler'] } }
    : undefined
  return {
    plugins: [
      react(reactOptions),
      dovetailPlugin({ target, ...rest }),
    ],
  }
}
