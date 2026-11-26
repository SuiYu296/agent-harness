/**
 * 配置单一入口。
 *
 * 规则：
 *   1. 只有这个文件读 process.env 和 .env，别处一律从这里取
 *   2. 缺 key 直接抛错，不用默认值兜底（兜底会把 key 写进源码）
 *   3. 真实 key 只存在 ~/.dsh/.env（600）或进程环境变量里，永不进仓库
 */
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** 一条路由需要的东西 */
export interface Route {
  apiKey: string
  baseUrl: string
  model: string
}

export type ProviderId = 'deepseek' | 'bailian' | 'seed'

const ENV_FILES = [join(homedir(), '.dsh', '.env'), join(process.cwd(), '.env')]

function parseEnvFile(file: string): Record<string, string> {
  const out: Record<string, string> = {}
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return out
  }
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (line === '' || line.startsWith('#') || !line.includes('=')) continue
    const at = line.indexOf('=')
    const key = line.slice(0, at).trim()
    const value = line.slice(at + 1).trim().replace(/^['"]|['"]$/g, '')
    if (key !== '') out[key] = value
  }
  return out
}

/**
 * 优先级：真实环境变量 > cwd/.env > ~/.dsh/.env
 * 后读的覆盖先读的，所以 .env 文件按"先远后近"的顺序合并。
 */
export const env: Record<string, string> = (() => {
  const merged: Record<string, string> = {}
  for (const file of ENV_FILES) Object.assign(merged, parseEnvFile(file))
  const fromProcess: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) fromProcess[key] = value
  }
  return { ...merged, ...fromProcess }
})()

export function required(name: string): string {
  const value = env[name]
  if (value === undefined || value === '') {
    throw new Error(
      `缺少环境变量 ${name}：写进 ~/.dsh/.env 或 export 到当前 shell（变量名单见项目根 .env.example）`,
    )
  }
  return value
}

export function optional(name: string, fallback: string): string {
  const value = env[name]
  return value === undefined || value === '' ? fallback : value
}

/**
 * 取一条路由。
 *
 * 注意 deepseek 这条的 baseUrl 由 DEEPSEEK_BASE_URL 决定，当前 shell 把它
 * 指向百炼（见 ~/.profile / ~/.bashrc），所以这条路现在实际打的是百炼端点。
 * 换成官方端点只需要 export DEEPSEEK_BASE_URL=https://api.deepseek.com/anthropic，
 * 同时把 DEEPSEEK_API_KEY 换成官方的 key —— 两者必须成对，否则 401。
 */
export function loadRoute(id: ProviderId): Route {
  switch (id) {
    case 'deepseek':
      return {
        apiKey: required('DEEPSEEK_API_KEY'),
        baseUrl: optional('DEEPSEEK_BASE_URL', 'https://api.deepseek.com/anthropic'),
        model: optional('DS_PROBE_MODEL', optional('DEEPSEEK_MODEL', 'deepseek-v4.1-flash')),
      }
    case 'bailian':
      return {
        apiKey: required('DASHSCOPE_API_KEY'),
        baseUrl: optional('DASHSCOPE_BASE_URL', 'https://dashscope.aliyuncs.com/apps/anthropic'),
        model: optional('DASHSCOPE_MODEL', 'deepseek-v4.1-flash'),
      }
    case 'seed':
      return {
        apiKey: required('ARK_API_KEY'),
        baseUrl: optional('ARK_BASE_URL', 'https://ark.cn-beijing.volces.com/api/v3'),
        model: optional('ARK_MODEL', 'doubao-seed-1-6'),
      }
  }
}
