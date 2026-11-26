/**
 * 请求方向：中立消息 → Anthropic Messages 的线格式。
 *
 * 只做翻译，不碰网络。最容易出错的地方都在这里：tool_use 的 input 必须是对象
 * （arguments 是空串时给 {}）、tool_result 要挂在 user 角色下、system 走顶层字段
 * 而不是 messages[]。
 */
import type { ContentBlock, GenerateOptions, RequestMessage, ToolSchema } from '../../../core/llm/types.ts'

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
      const content: unknown[] = []
      for (const block of message.content) {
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
      return content.length === 0 ? undefined : { role: 'assistant', content }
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

/** 组装 Anthropic 请求体。 */
export function buildRequestBody(options: GenerateOptions, maxTokens: number): Record<string, unknown> {
  let system = options.system ?? ''
  const messages: AnthropicMessage[] = []

  for (const message of options.messages) {
    if (message.role === 'system') {
      const text = textOf(message.content)
      if (text !== '') system = system === '' ? text : `${system}\n\n${text}`
      continue
    }
    const translated = toAnthropicMessage(message)
    if (translated !== undefined) messages.push(translated)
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
    ...(options.temperature === undefined ? {} : { temperature: options.temperature }),
    ...(options.stop === undefined || options.stop.length === 0 ? {} : { stop_sequences: options.stop }),
  }
}
