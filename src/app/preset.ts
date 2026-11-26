/**
 * preset.ts —— 把「这次装配什么」从代码里挪出来，变成一份可读的数据
 *
 * 只做三件事：找文件、解析、选中一个 preset。
 * 插件名到构造函数的映射不在这里，这里不认识任何插件 —— 只认识字符串。
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { parse as parseYaml } from 'yaml'

export type PromptMode = 'full' | 'off'

export interface PresetSpec {
  readonly name: string
  readonly label: string
  /** 要 ctx.plugin() 的插件 id 列表，顺序即装配顺序 */
  readonly plugins: readonly string[]
  /** 要注册的工具 id 列表 */
  readonly tools: readonly string[]
  /** full = 追加行为提示段，off = 只用 core 自带身份段 */
  readonly prompt: PromptMode
}

export interface PresetTable {
  readonly defaultName: string
  readonly source: string
  readonly presets: readonly PresetSpec[]
}

const CANDIDATES = ['presets.yml', 'presets.yaml']
const MAX_DEPTH = 6

/** 从 cwd 向上找 presets.yml，这样在子目录里启动也能找到项目根 */
export function findPresetFile(start: string = process.cwd()): string {
  let dir = resolve(start)
  for (let depth = 0; depth < MAX_DEPTH; depth++) {
    for (const name of CANDIDATES) {
      const file = join(dir, name)
      if (existsSync(file)) return file
    }
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  throw new Error(`找不到 presets.yml：从 ${start} 向上找了 ${MAX_DEPTH} 层都没有`)
}

function stringArray(value: unknown, field: string, where: string): string[] {
  if (!Array.isArray(value)) throw new Error(`${where} 的 ${field} 必须是数组`)
  return value.map((item, index) => {
    if (typeof item !== 'string' || item.trim() === '') {
      throw new Error(`${where} 的 ${field}[${index}] 必须是非空字符串`)
    }
    return item.trim()
  })
}

export function readPresetTable(file: string = findPresetFile()): PresetTable {
  const document = parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown> | null
  if (document === null || typeof document !== 'object' || Array.isArray(document)) {
    throw new Error(`${file} 不是一个 YAML 映射`)
  }
  const raw = document.presets
  if (raw === null || raw === undefined || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${file} 缺少 presets 段`)
  }
  const names = Object.keys(raw as Record<string, unknown>)
  if (names.length === 0) throw new Error(`${file} 的 presets 是空的`)

  const presets = names.map((name): PresetSpec => {
    const entry = (raw as Record<string, unknown>)[name]
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`preset ${name} 必须是一个映射`)
    }
    const body = entry as Record<string, unknown>
    const prompt = body.prompt ?? 'full'
    if (prompt !== 'full' && prompt !== 'off') {
      throw new Error(`preset ${name} 的 prompt 只能是 full 或 off，现在是 ${String(prompt)}`)
    }
    return {
      name,
      label: typeof body.label === 'string' ? body.label : name,
      plugins: stringArray(body.plugins, 'plugins', `preset ${name}`),
      tools: stringArray(body.tools ?? [], 'tools', `preset ${name}`),
      prompt,
    }
  })

  const defaultName = typeof document.default === 'string' ? document.default : names[0]
  if (!presets.some((preset) => preset.name === defaultName)) {
    throw new Error(`default: ${defaultName} 不在 presets 里（现有：${names.join('、')}）`)
  }
  return { defaultName, source: file, presets }
}

export function pickPreset(table: PresetTable, name?: string): PresetSpec {
  const wanted = name === undefined || name === '' ? table.defaultName : name
  const found = table.presets.find((preset) => preset.name === wanted)
  if (found === undefined) {
    throw new Error(`没有名为 ${wanted} 的 preset（现有：${table.presets.map((p) => p.name).join('、')}）`)
  }
  return found
}
