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
import { PROVIDERS, findProvider, type ProviderSpec } from './models.ts'

/** 思考模式的显式开关；undefined 表示不发这个字段，由服务端决定 */
export type ThinkingMode = 'enabled' | 'disabled'

/** 一条路由需要的东西 */
export interface Route {
  provider: string
  label: string
  apiKey: string
  baseUrl: string
  model: string
  thinking?: ThinkingMode
}

/** 提供商名字由 models.ts 定义，这里只留别名，避免联合类型散在代码里 */
export type ProviderId = string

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
 * 这个提供商配没配 key。空字符串算没配，不去 trim —— 值里有空格是配置错误，
 * 应该让服务端 401，而不是悄悄按「没配」跳过。
 */
export function readApiKey(spec: ProviderSpec): string {
  const value = env[spec.apiKeyEnv]
  return value === undefined ? '' : value
}

export function hasProviderKey(id: string): boolean {
  const spec = findProvider(id)
  return spec !== undefined && readApiKey(spec) !== ''
}

/** 端点：变量优先，其次表里的默认值。不要求 key，随时可查。 */
export function baseUrlOf(id: string): string {
  const spec = findProvider(id)
  return spec === undefined ? '' : optional(spec.baseUrlEnv, spec.baseUrl)
}

/**
 * 思考模式：不设（或写了看不懂的值）就返回 undefined，请求里根本不发这个字段，
 * 交给服务端默认——DeepSeek 官方目前是「默认开、effort=high」。
 * 只有明确写 disabled/off/0/false 之类才关。
 */
export function thinkingOf(spec: ProviderSpec): ThinkingMode | undefined {
  const raw = env[spec.thinkingEnv]
  if (raw === undefined) return undefined
  const value = raw.trim().toLowerCase()
  if (value === '') return undefined
  if (value === 'disabled' || value === 'off' || value === 'false' || value === '0' || value === 'none') {
    return 'disabled'
  }
  if (value === 'enabled' || value === 'on' || value === 'true' || value === '1') return 'enabled'
  return undefined
}

/**
 * 启动默认用哪家：DSH_PROVIDER > 第一个配了 key 的 > 表里第一条。
 * 只决定启动值；之后 /model 可以切到任何配了 key 的提供商。
 */
export function defaultProviderId(): string {
  const declared = env.DSH_PROVIDER
  if (declared !== undefined && declared !== '' && findProvider(declared) !== undefined) return declared
  for (const spec of PROVIDERS) {
    if (readApiKey(spec) !== '') return spec.id
  }
  const first = PROVIDERS[0]
  return first === undefined ? '' : first.id
}

/**
 * 取一条路由。变量名、默认值全部来自 models.ts，这里不再认识具体厂商。
 * 缺 key 直接抛错：启动时宁可起不来，也不要拿着空 key 去请求。
 */
export function loadRoute(id: ProviderId): Route {
  const spec = findProvider(id)
  if (spec === undefined) {
    throw new Error(`不认识的提供商 ${id}（可用：${PROVIDERS.map((item) => item.id).join('、')}）`)
  }
  return {
    provider: spec.id,
    label: spec.label,
    apiKey: required(spec.apiKeyEnv),
    baseUrl: optional(spec.baseUrlEnv, spec.baseUrl),
    model: optional(spec.modelEnv, spec.defaultModel),
    thinking: thinkingOf(spec),
  }
}
