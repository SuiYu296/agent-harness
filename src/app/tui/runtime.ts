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
import { createGetTimeTool } from '../../plugins/get-time/index.ts'
import { DeepSeekAdapter } from '../../plugins/providers/deepseek/index.ts'
import { createWebSearchTool, hasWebSearchKey } from '../../plugins/web-search/index.ts'
import { createWebFetchTool } from '../../plugins/web-fetch/index.ts'
import { baseUrlOf, defaultProviderId, hasProviderKey, loadRoute, optional } from '../config.ts'
import { PROVIDERS, findProvider } from '../models.ts'
import { findPresetFile, pickPreset, readPresetTable } from '../preset.ts'
import { installBehaviorPrompt } from './prompt.ts'

const BOOT_DELAY_MS = 400
// 输出额度。原来的 4096 太小：写长文时模型先把额度花在推理上，
// 正文一个 token 都没轮到就 max-tokens 收场。16k 够一次写完三五千字，
// 真不够的场次用 DSH_MAX_TOKENS 覆盖。
const MAX_TOKENS = Number.parseInt(process.env['DSH_MAX_TOKENS'] ?? '', 10) || 16_384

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

/**
 * 同理：preset 里的工具名 → 构造函数。加工具只加一行。
 *
 * 需要外部依赖的工具（搜索要 key）由这一层把值传进去，插件自己不读 env。
 * 这样 plugins/ 不依赖 app/，同一个工具可以脱离这个 TUI 单独装到别处。
 */
function createToolFactories(tavilyKey: string): Record<string, () => ToolDefinition> {
  return {
    get_time: () => createGetTimeTool(),
    'web-search': () => createWebSearchTool({ apiKey: tavilyKey }),
    'web-fetch': () => createWebFetchTool(),
  }
}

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
  /** 模型把输出额度用尽被截断（turn/end 的 reason 是 max-tokens） */
  truncated: boolean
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

export interface RuntimeOptions {
  /** 指定用哪个 preset；不传就读 DSH_PRESET，再不行用 presets.yml 里的 default */
  preset?: string
  /** 指定 preset 文件；默认从 cwd 向上找 presets.yml */
  presetFile?: string
}

export async function createRuntime(hooks: RuntimeHooks, options: RuntimeOptions = {}): Promise<Runtime> {
  // ① 读配置：装配清单来自文件，不来自代码
  const presetFile = options.presetFile ?? findPresetFile()
  const table = readPresetTable(presetFile)
  const preset = pickPreset(table, options.preset ?? process.env.DSH_PRESET)

  // 工具的依赖在这一层读齐再传下去：插件只收值，不碰 process.env
  const tavilyKey = optional('TAVILY_API_KEY', '')
  const toolFactories = createToolFactories(tavilyKey)

  // ② 先校验再动手：名字写错就在建 Context 之前报，不要装到一半
  for (const id of preset.plugins) {
    if (!(id in PLUGIN_MODULES)) {
      throw new Error(`presets.yml 里的插件 ${id} 不认识（可用：${Object.keys(PLUGIN_MODULES).join('、')}）`)
    }
  }
  for (const id of preset.tools) {
    if (!(id in toolFactories)) {
      throw new Error(`presets.yml 里的工具 ${id} 不认识（可用：${Object.keys(toolFactories).join('、')}）`)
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
  const hasSearchKey = hasWebSearchKey({ apiKey: tavilyKey })
  const toolIds: string[] = []
  for (const id of preset.tools) {
    if (id === 'web-search' && !hasSearchKey) continue
    tools.register(toolFactories[id]())
    toolIds.push(id)
  }
  const hasSearch = toolIds.includes('web-search')

  const llm = ctx.get('llm')
  if (llm === undefined) throw new Error('ctx.llm 缺失')

  // ⑤ 提供商按需注册：表里有、env 里有 key，才建 adapter。
  //    adapter 建好之后 baseUrl/key 就固定了，core 也不允许同名注册两次，所以用 Set 记账。
  const registered = new Set<string>()

  type EnsureResult = { ok: true; route: ReturnType<typeof loadRoute> } | { ok: false; reason: string }

  const ensureProvider = (id: string): EnsureResult => {
    const spec = findProvider(id)
    if (spec === undefined) {
      return {
        ok: false,
        reason: `没有名为 ${id} 的提供商（可用：${PROVIDERS.map((item) => item.id).join('、')}）`,
      }
    }
    if (registered.has(id)) return { ok: true, route: loadRoute(id) }
    if (!hasProviderKey(id)) return { ok: false, reason: `${spec.label} 未配置 ${spec.apiKeyEnv}` }
    if (spec.protocol !== 'anthropic') {
      return { ok: false, reason: `${spec.label} 的协议 ${spec.protocol} 还没有 adapter` }
    }
    const route = loadRoute(id)
    llm.registerAdapter(
      [id],
      new DeepSeekAdapter({
        baseUrl: route.baseUrl,
        apiKey: route.apiKey,
        maxTokens: MAX_TOKENS,
        thinking: route.thinking,
      }),
    )
    registered.add(id)
    return { ok: true, route }
  }

  const initial = ensureProvider(defaultProviderId())
  if (!initial.ok) throw new Error(initial.reason)
  const route = initial.route

  if (preset.prompt === 'full') installBehaviorPrompt(ctx)

  const agents = ctx.get('agents')
  if (agents === undefined) throw new Error('ctx.agents 缺失')
  const sessionId = brandString<SessionId>(`session-${randomUUID()}`)
  const handle = await agents.create({
    sessionId,
    meta: { cwd: process.cwd() },
    agentOptions: { provider: route.provider, model: route.model },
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

  // 会话日志落盘。刻意放 ~/.dsh/traces/ 而不是 ~/.dsh/sessions/：
  // 后者归 dsh 自己所有，它扫描时会按配置的压缩格式（zstd）解析其中的文件，
  // 撞到我们写的 .jsonl 就以「compression 不匹配」为由拒绝启动。
  // 路径形如 ~/.dsh/traces/<16hex>/<sessionId>.jsonl
  const traceDir = join(homedir(), '.dsh', 'traces', randomBytes(8).toString('hex'))
  const tracePath = join(traceDir, `${String(sessionId)}.jsonl`)
  let writtenSeq = 0

  /** 把这一轮新产生的事件追加进 jsonl。只管落盘，不负责显示。 */
  const appendSessionLog = (): void => {
    const total = handle.agent.session.seq
    if (total <= writtenSeq) return
    const lines: string[] = []
    for (let seq = writtenSeq; seq < total; seq++) {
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
    writtenSeq = total
    if (lines.length === 0) return
    try {
      mkdirSync(traceDir, { recursive: true })
      appendFileSync(tracePath, `${lines.join('\n')}\n`, 'utf8')
    } catch {
      // 落盘失败不影响对话
    }
  }

  /**
   * 本轮是否被输出上限截断。只看 fromSeq 之后新增的事件：
   * 会话里每条 turn/end 都带 reason，max-tokens 是「额度用尽」。
   * 不判断这个的话，界面上只会出现一堆工具调用然后「本轮完成」，
   * 用户完全看不出来正文压根没开始写。
   */
  const turnHitMaxTokens = (fromSeq: number): boolean => {
    const total = handle.agent.session.seq
    for (let seq = fromSeq; seq < total; seq++) {
      const event = handle.agent.session.eventAt(seq as never) as
        | { type?: string; data?: { reason?: { kind?: string } } }
        | undefined
      if (event?.type === 'turn/end' && event.data?.reason?.kind === 'max-tokens') return true
    }
    return false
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
      return handle.agent.model.current()?.provider ?? route.provider
    },
    get baseUrl() {
      const id = handle.agent.model.current()?.provider ?? route.provider
      return baseUrlOf(id) || route.baseUrl
    },
    hasSearch,
    declaresSearch: preset.tools.includes('web-search'),
    preset: preset.name,
    presetLabel: preset.label,
    pluginIds: preset.plugins,
    toolIds,
    presetSource: table.source,
    get registeredProviders() {
      return Array.from(registered)
    },
    get busy() {
      return busy
    },

    selectModel(next: string, provider?: string): ModelSwitchResult {
      const model = next.trim()
      if (model === '') return { ok: false, reason: '模型名不能为空' }
      if (busy) return { ok: false, reason: '正在生成，等这一轮结束再切' }

      const current = handle.agent.model.current()
      const target = provider ?? current?.provider ?? route.provider
      // 没注册过就现场注册：查表 → 读 env 里的 key → 建 adapter。
      // 失败（没 key / 名字错）不改变当前选择。
      const ensured = ensureProvider(target)
      if (!ensured.ok) return { ok: false, reason: ensured.reason }

      const from = current?.model ?? route.model
      if (from === model && target === (current?.provider ?? route.provider)) {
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
      // 记下起点，跑完后只扫这一段新增事件，免得把上一轮的截断算到这一轮头上
      const fromSeq = handle.agent.session.seq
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
        appendSessionLog()
      }
      return {
        ms: Date.now() - started,
        chars,
        calls,
        aborted,
        truncated: turnHitMaxTokens(fromSeq),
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
