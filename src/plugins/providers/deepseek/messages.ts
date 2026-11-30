/**
 * 请求方向：中立消息 → Anthropic Messages 的线格式。
 *
 * 只做翻译，不碰网络。最容易出错的地方都在这里：tool_use 的 input 必须是对象
 * （arguments 是空串时给 {}）、tool_result 要挂在 user 角色下、system 走顶层字段
 * 而不是 messages[]。
 *
 * 还有两条官方端点校验得比百炼严，不满足直接 400：
 *
 *   1. 紧跟在 assistant 后面的那条 user 里，必须一次带上该 assistant 消息「所有」
 *      tool_use 的结果。core 每执行完一个工具就追加一条 role: 'tool'，逐条翻译会
 *      变成几条连续的 user，官方端点只认第一条，报
 *      「`tool_use` ids were found without `tool_result` blocks immediately after」。
 *      所以末尾的 flush 把连续同角色的消息合并成一条。
 *
 *   2. 请求带 tools 时，历史轮次的思考内容必须原样回传，否则报
 *      「The `content[].thinking` in the thinking mode must be passed back」。
 *      中立消息里对应的是 reasoning 块，翻译回 { type: 'thinking' }，
 *      并且必须排在 content 最前面。实测官方与百炼都不校验 signature。
 */
import type { ContentBlock, GenerateOptions, RequestMessage, ToolSchema } from '../../../core/llm/types.ts'
import type { ThinkingMode } from './types.ts'

interface AnthropicMessage {
  role: 'user' | 'assistant'
  content: unknown[]
}

function textOf(blocks: readonly ContentBlock[]): string {
  return blocks.filter((block) => block.type === 'text').map((block) => (block as { text: string }).text).join('')
}

/** 把一条中立消息翻译成 Anthropic 的 messages[] 条目（可能产出 0 或 1 条）。 */
function toAnthropicMessage(message: RequestMessage): AnthropicMessage | undefined {
  switch (message.role) {
    case 'system':
    case 'developer':
      return undefined
    case 'user': {
      const content: unknown[] = []
      for (const block of message.content) {
        if (block.type === 'text' && block.text !== '') content.push({ type: 'text', text: block.text })
      }
      return content.length === 0 ? undefined : { role: 'user', content }
    }
    case 'assistant': {
      // 思考块单独攒着：Anthropic 要求 thinking 永远是 content 的第一段
      const thinking: unknown[] = []
      const content: unknown[] = []
      for (const block of message.content) {
        if (block.type === 'reasoning') {
          const text = (block as { text: string }).text
          if (text !== '') thinking.push({ type: 'thinking', thinking: text })
          continue
        }
        if (block.type === 'text' && block.text !== '') {
          content.push({ type: 'text', text: block.text })
          continue
        }
        if (block.type === 'tool-call') {
          let input: unknown = {}
          try {
            input = block.arguments.trim() === '' ? {} : JSON.parse(block.arguments)
          } catch {
            input = {}
          }
          content.push({ type: 'tool_use', id: block.id, name: block.name, input })
        }
      }
      const merged = [...thinking, ...content]
      return merged.length === 0 ? undefined : { role: 'assistant', content: merged }
    }
    case 'tool': {
      const body = textOf(message.content)
      return {
        role: 'user',
        content: [{
          type: 'tool_result',
          tool_use_id: message.toolCallId,
          content: body === '' ? '(empty)' : body,
          ...(message.isError === true ? { is_error: true } : {}),
        }],
      }
    }
    default:
      return undefined
  }
}

/** 组装 Anthropic 请求体。thinking 为 undefined 时不发该字段，由服务端决定。 */
export function buildRequestBody(
  options: GenerateOptions,
  maxTokens: number,
  thinking?: ThinkingMode,
): Record<string, unknown> {
  let system = options.system ?? ''
  const messages: AnthropicMessage[] = []

  for (const message of options.messages) {
    if (message.role === 'system') {
      const text = textOf(message.content)
      if (text !== '') system = system === '' ? text : `${system}\n\n${text}`
      continue
    }
    const translated = toAnthropicMessage(message)
    if (translated === undefined) continue
    // 连续同角色合并：并发工具的结果必须挤进同一条 user，否则官方端点只认第一条
    const last = messages[messages.length - 1]
    if (last !== undefined && last.role === translated.role) {
      last.content.push(...translated.content)
      continue
    }
    messages.push(translated)
  }

  const tools = (options.tools ?? []).map((tool: ToolSchema) => ({
    name: tool.name,
    description: tool.description,
    input_schema: tool.parameters,
  }))

  return {
    model: options.model,
    max_tokens: options.maxTokens ?? maxTokens,
    stream: true,
    ...(system === '' ? {} : { system }),
    messages,
    ...(tools.length === 0 ? {} : { tools }),
    // 只有显式配了才发；不发 = 服务端默认（DeepSeek 目前默认开、effort=high）
    ...(thinking === undefined ? {} : { thinking: { type: thinking } }),
    ...(options.temperature === undefined ? {} : { temperature: options.temperature }),
    ...(options.stop === undefined || options.stop.length === 0 ? {} : { stop_sequences: options.stop }),
  }
}
