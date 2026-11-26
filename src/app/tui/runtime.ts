/**
 * runtime.ts —— 把 core 的六个服务、adapter、工具装配成一个能对话的 agent
 *
 * 这一层不碰终端：来了就发、好了就回、不安就撤。
 * 打印、颜色、键盘都归 index.ts 管。
 */
import { randomBytes, randomUUID } from 'node:crypto'
import { appendFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { SessionProjectionRegistry } from '../../session/session-projection/index.ts'
import { SystemPrompt } from '../../core/system-prompt/index.ts'
import ToolRegistry from '../../core/tools/index.ts'
import type { ToolDefinition } from '../../core/tools/contracts.ts'
import { LlmRuntime } from '../../core/llm/index.ts'
import type { StreamChunk } from '../../core/llm/types.ts'
import { createUserMessage } from '../../core/llm/message.ts'
import { SessionStore } from '../../core/session/index.ts'
import type { SessionId } from '../../core/session/types.ts'
import { AgentRegistry } from '../../core/agent/index.ts'
import type { Agent } from '../../core/agent/index.ts'
import { installModelSelection } from '../../core/agent/model-selection.ts'
import { AgentLoop } from '../../core/agent-loop/index.ts'
import { brandString } from '../../util/brand/index.ts'
import { NativeToolExecutor } from '../../plugins/executor/index.ts'
import { DeepSeekAdapter } from '../../plugins/providers/deepseek/index.ts'
import { createWebSearchTool, hasWebSearchKey } from '../../plugins/web-search/index.ts'
import { createWebFetchTool } from '../../plugins/web-fetch/index.ts'
import { loadRoute } from '../config.ts'
import { findPresetFile, pickPreset, readPresetTable } from '../preset.ts'
import { installBehaviorPrompt } from './prompt.ts'

const BOOT_DELAY_MS = 400
const MAX_TOKENS = 4096

/**
 * preset 里写的插件名 → 真正的插件类。presets.yml 只认识字符串，
 * 这张表是唯一把字符串变成构造函数的地方。
 */
const PLUGIN_MODULES: Record<string, { plugin: unknown; config?: unknown }> = {
  'session-projections': { plugin: SessionProjectionRegistry },
  'system-prompt': { plugin: SystemPrompt },
  'tool-registry': { plugin: ToolRegistry },
  'llm-runtime': { plugin: LlmRuntime },
  'session-store': { plugin: SessionStore },
  agents: { plugin: AgentRegistry },
  'agent-loop': { plugin: AgentLoop, config: { agents: [] } },
}

/** 同理：preset 里的工具名 → 构造函数。加工具只加一行。 */
const TOOL_FACTORIES: Record<string, () => ToolDefinition> = {
  get_time: () => GET_TIME_TOOL,
  'web-search': () => createWebSearchTool(),
  'web-fetch': () => createWebFetchTool(),
}

/**
 * 已经 registerAdapter 过的名字。切模型只能在这个集合里跳——
 * core 不校验 provider 是否存在，找不到 adapter 要到下一次请求才报错。
 */
const REGISTERED_PROVIDERS: readonly string[] = ['deepseek']

export interface RuntimeHooks {
  /** 模型正文，逐字流式吐出 */
  onText(text: string): void
  /** 思考过程，一般打到 stderr */
  onReasoning?(text: string): void
  /** 状态提示：工具调用、错误 */
  onNotice(line: string): void
  onUsage?(usage: { input: number; output: number }): void
}

export interface TurnReport {
  ms: number
  chars: number
  calls: number
  aborted: boolean
  usage: { input: number; output: number }
}

/** 切换结果：成功带前后模型名，失败带人话原因 */
export type ModelSwitchResult =
  | { ok: true; from: string; to: string }
  | { ok: false; reason: string }

export interface Runtime {
  readonly agent: Agent
  readonly sessionId: string
  readonly tracePath: string
  readonly model: string
  readonly provider: string
  readonly baseUrl: string
  readonly hasSearch: boolean
  /** preset 里声明了 web-search（用于区分「没配 key」和「本来就没要」） */
  readonly declaresSearch: boolean
  /** 这次启动用的是哪个 preset，以及它声明了什么 */
  readonly preset: string
  readonly presetLabel: string
  readonly pluginIds: readonly string[]
  readonly toolIds: readonly string[]
  readonly presetSource: string
  readonly registeredProviders: readonly string[]
  readonly busy: boolean
  send(text: string): Promise<TurnReport>
  /** 换下一轮用的模型；provider 省略就留在当前这家 */
  selectModel(model: string, provider?: string): ModelSwitchResult
  cancel(): void
  dispose(): Promise<void>
}

const GET_TIME_TOOL: ToolDefinition = {
  name: 'get_time',
  description: '返回当前的日期与时间（ISO 8601 字符串）',
  parameters: { type: 'object', properties: {}, additionalProperties: false },
  output: {
    schema: {
      type: 'object',
      properties: { iso: { type: 'string' } },
      required: ['iso'],
      additionalProperties: false,
    },
    render: (_args: unknown, value: unknown) => [
      { type: 'text', text: `当前时间是 ${String((value as { iso?: string }).iso ?? '')}` },
    ],
  },
  async execute() {
    return { iso: new Date().toISOString() }
  },
}

export interface RuntimeOptions {
  /** 指定用哪个 preset；不传就读 DSH_PRESET，再不行用 presets.yml 里的 default */
  preset?: string
  /** 指定 preset 文件；默认从 cwd 向上找 presets.yml */
  presetFile?: string
}

export async function createRuntime(hooks: RuntimeHooks, options: RuntimeOptions = {}): Promise<Runtime> {
  const route = loadRoute('deepseek')

  // ① 读配置：装配清单来自文件，不来自代码
  const presetFile = options.presetFile ?? findPresetFile()
  const table = readPresetTable(presetFile)
  const preset = pickPreset(table, options.preset ?? process.env.DSH_PRESET)

  // ② 先校验再动手：名字写错就在建 Context 之前报，不要装到一半
  for (const id of preset.plugins) {
    if (!(id in PLUGIN_MODULES)) {
      throw new Error(`presets.yml 里的插件 ${id} 不认识（可用：${Object.keys(PLUGIN_MODULES).join('、')}）`)
    }
  }
  for (const id of preset.tools) {
    if (!(id in TOOL_FACTORIES)) {
      throw new Error(`presets.yml 里的工具 ${id} 不认识（可用：${Object.keys(TOOL_FACTORIES).join('、')}）`)
    }
  }

  // ③ 按顺序装插件
  const ctx = new Context()
  const plug = ctx.plugin.bind(ctx) as unknown as (plugin: unknown, config?: unknown) => unknown
  for (const id of preset.plugins) {
    const module = PLUGIN_MODULES[id]
    if (module.config === undefined) plug(module.plugin)
    else plug(module.plugin, module.config)
  }
  await new Promise((resolve) => setTimeout(resolve, BOOT_DELAY_MS))

  const tools = ctx.get('tools')
  if (tools === undefined) throw new Error('ctx.tools 缺失')
  tools.setExecutor(new NativeToolExecutor(ctx))

  // ④ 按清单注册工具；搜索没 key 就跳过，模型连这个工具都看不到
  const hasSearchKey = hasWebSearchKey()
  const toolIds: string[] = []
  for (const id of preset.tools) {
    if (id === 'web-search' && !hasSearchKey) continue
    tools.register(TOOL_FACTORIES[id]())
    toolIds.push(id)
  }
  const hasSearch = toolIds.includes('web-search')

  const llm = ctx.get('llm')
  if (llm === undefined) throw new Error('ctx.llm 缺失')
  llm.registerAdapter(
    ['deepseek'],
    new DeepSeekAdapter({ baseUrl: route.baseUrl, apiKey: route.apiKey, maxTokens: MAX_TOKENS }),
  )

  if (preset.prompt === 'full') installBehaviorPrompt(ctx)

  const agents = ctx.get('agents')
  if (agents === undefined) throw new Error('ctx.agents 缺失')
  const sessionId = brandString<SessionId>(`session-${randomUUID()}`)
  const handle = await agents.create({
    sessionId,
    meta: { cwd: process.cwd() },
    agentOptions: { provider: 'deepseek', model: route.model },
    setup: (agentCtx) => {
      installModelSelection(agentCtx)
    },
  })

  let busy = false
  let chars = 0
  let calls = 0
  let aborted = false
  let usageIn = 0
  let usageOut = 0

  // 会话日志落盘，路径形如 ~/.dsh/sessions/<16hex>/<sessionId>/session.jsonl
  const traceDir = join(homedir(), '.dsh', 'sessions', randomBytes(8).toString('hex'), String(sessionId))
  const tracePath = join(traceDir, 'session.jsonl')
  let flushedSeq = 0

  const flushTrace = (): void => {
    const total = handle.agent.session.seq
    if (total <= flushedSeq) return
    const lines: string[] = []
    for (let seq = flushedSeq; seq < total; seq++) {
      const event = handle.agent.session.eventAt(seq as never)
      if (event === undefined) continue
      let line: string
      try {
        line = JSON.stringify(event)
      } catch {
        line = JSON.stringify({ seq, type: String(event.type), note: 'unserializable' })
      }
      lines.push(line)
    }
    flushedSeq = total
    if (lines.length === 0) return
    try {
      mkdirSync(traceDir, { recursive: true })
      appendFileSync(tracePath, `${lines.join('\n')}\n`, 'utf8')
    } catch {
      // 落盘失败不影响对话
    }
  }

  ctx.on('agent/error', ({ agent, error }) => {
    if (agent !== handle.agent) return
    hooks.onNotice(`模型报错：${(error as Error)?.message ?? String(error)}`)
  })

  ctx.on('agent/assistant-stream', ({ agent, frame }) => {
    if (agent !== handle.agent || frame.type !== 'chunk') return
    const chunk: StreamChunk = frame.chunk
    if (chunk.type === 'text-delta') {
      chars += chunk.text.length
      hooks.onText(chunk.text)
    } else if (chunk.type === 'reasoning-delta') {
      hooks.onReasoning?.(chunk.text)
    } else if (chunk.type === 'block-end' && chunk.block.type === 'tool-call') {
      calls += 1
      // 这一行交给 TUI 的 tracer 渲染：调用先占位，等 tool/result 回来才补得上耗时
    } else if (chunk.type === 'usage') {
      usageIn += chunk.usage.inputTokens
      usageOut += chunk.usage.outputTokens
      hooks.onUsage?.({ input: usageIn, output: usageOut })
    }
  })

  return {
    agent: handle.agent,
    sessionId: String(sessionId),
    tracePath,
    // 读 agent 的实时选择：会话里记录过就听记录的，否则回落启动时的路由
    get model() {
      return handle.agent.model.current()?.model ?? route.model
    },
    get provider() {
      return handle.agent.model.current()?.provider ?? 'deepseek'
    },
    baseUrl: route.baseUrl,
    hasSearch,
    declaresSearch: preset.tools.includes('web-search'),
    preset: preset.name,
    presetLabel: preset.label,
    pluginIds: preset.plugins,
    toolIds,
    presetSource: table.source,
    registeredProviders: REGISTERED_PROVIDERS,
    get busy() {
      return busy
    },

    selectModel(next: string, provider?: string): ModelSwitchResult {
      const model = next.trim()
      if (model === '') return { ok: false, reason: '模型名不能为空' }
      if (busy) return { ok: false, reason: '正在生成，等这一轮结束再切' }

      const current = handle.agent.model.current()
      const target = provider ?? current?.provider ?? 'deepseek'
      if (!REGISTERED_PROVIDERS.includes(target)) {
        return {
          ok: false,
          reason: `没有名为 ${target} 的 adapter（已注册：${REGISTERED_PROVIDERS.join('、')}）`,
        }
      }

      const from = current?.model ?? route.model
      if (from === model && target === (current?.provider ?? 'deepseek')) {
        return { ok: true, from, to: model }
      }
      // 写一条 model/selection 事件；installModelSelection 会在下一步插入切换提示
      handle.agent.model.select({ provider: target, model })
      return { ok: true, from, to: model }
    },

    async send(text: string): Promise<TurnReport> {
      if (busy) throw new Error('上一轮还没结束')
      busy = true
      chars = 0
      calls = 0
      aborted = false
      usageIn = 0
      usageOut = 0
      const started = Date.now()
      try {
        handle.agent.followup(
          createUserMessage({
            content: [{ type: 'text', text }],
            source: { kind: 'user' },
          }),
        )
        await handle.agent.whenIdle()
        const sessions = ctx.get('sessions')
        if (sessions !== undefined) await sessions.flush(handle.agent.session)
      } catch (error) {
        aborted = true
        throw error
      } finally {
        busy = false
        flushTrace()
      }
      return {
        ms: Date.now() - started,
        chars,
        calls,
        aborted,
        usage: { input: usageIn, output: usageOut },
      }
    },

    cancel(): void {
      if (!busy) return
      handle.agent.cancel({ kind: 'user' })
    },

    async dispose(): Promise<void> {
      await handle.dispose()
    },
  }
}
