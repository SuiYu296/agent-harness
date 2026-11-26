/**
 * 响应方向：SSE 字节流 → 中立 StreamChunk。
 *
 * 三个坑，都在这一个文件里解决：
 *   1. 一个 chunk 可能从半行开始（网络分片），必须按 \n 攒行再解析；
 *   2. tool_use 的参数是 JSON 片段，要按 index 累加，到 content_block_stop 才拼成完整块；
 *   3. usage 会分两次来（message_start 给输入、message_delta 给输出），这里原样透出，由上层合并。
 */
import type { ContentBlock, StreamChunk } from '../../../core/llm/types.ts'

interface BlockAccumulator {
  blockType: ContentBlock['type']
  text: string
  id: string
  name: string
  json: string
}

/** 逐行读取 SSE，产出中立 StreamChunk。 */
export async function* parseSse(body: ReadableStream<Uint8Array>, signal?: AbortSignal): AsyncIterable<StreamChunk> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  const blocks = new Map<number, BlockAccumulator>()
  let buffer = ''
  let stopReason = 'end_turn'

  const handleEvent = (payload: string): StreamChunk[] => {
    const chunks: StreamChunk[] = []
    let parsed: Record<string, any>
    try {
      parsed = JSON.parse(payload) as Record<string, any>
    } catch {
      return chunks
    }
    switch (parsed.type) {
      case 'message_start': {
        const usage = parsed.message?.usage
        if (usage !== undefined) {
          chunks.push({
            type: 'usage',
            usage: {
              inputTokens: Number(usage.input_tokens ?? 0),
              outputTokens: Number(usage.output_tokens ?? 0),
              ...(typeof usage.cache_read_input_tokens === 'number'
                ? { cacheReadTokens: usage.cache_read_input_tokens }
                : {}),
              ...(typeof usage.cache_creation_input_tokens === 'number'
                ? { cacheWriteTokens: usage.cache_creation_input_tokens }
                : {}),
            },
          })
        }
        return chunks
      }
      case 'content_block_start': {
        const index = Number(parsed.index ?? 0)
        const block = parsed.content_block ?? {}
        const blockType: ContentBlock['type'] =
          block.type === 'thinking' ? 'reasoning' : block.type === 'tool_use' ? 'tool-call' : 'text'
        blocks.set(index, {
          blockType,
          text: typeof block.text === 'string' ? block.text : '',
          id: typeof block.id === 'string' ? block.id : '',
          name: typeof block.name === 'string' ? block.name : '',
          json: '',
        })
        chunks.push({ type: 'block-start', index, blockType })
        // 少数实现会在 start 里带初始文本，这里补发一次增量。
        if (typeof block.text === 'string' && block.text !== '') {
          chunks.push({ type: blockType === 'reasoning' ? 'reasoning-delta' : 'text-delta', index, text: block.text })
        }
        return chunks
      }
      case 'content_block_delta': {
        const index = Number(parsed.index ?? 0)
        const delta = parsed.delta ?? {}
        const acc = blocks.get(index)
        if (delta.type === 'text_delta') {
          const text = String(delta.text ?? '')
          if (acc !== undefined) acc.text += text
          chunks.push({ type: 'text-delta', index, text })
        } else if (delta.type === 'thinking_delta') {
          const text = String(delta.thinking ?? '')
          if (acc !== undefined) acc.text += text
          chunks.push({ type: 'reasoning-delta', index, text })
        } else if (delta.type === 'input_json_delta') {
          const fragment = String(delta.partial_json ?? '')
          if (acc !== undefined) acc.json += fragment
          chunks.push({
            type: 'tool-call-delta',
            index,
            id: (acc?.id ?? '') as never,
            name: acc?.name,
            argumentsDelta: fragment,
          })
        }
        return chunks
      }
      case 'content_block_stop': {
        const index = Number(parsed.index ?? 0)
        const acc = blocks.get(index)
        if (acc === undefined) return chunks
        let block: ContentBlock
        if (acc.blockType === 'tool-call') {
          block = {
            type: 'tool-call',
            id: acc.id as never,
            name: acc.name,
            arguments: acc.json === '' ? '{}' : acc.json,
          }
        } else if (acc.blockType === 'reasoning') {
          block = { type: 'reasoning', text: acc.text }
        } else {
          block = { type: 'text', text: acc.text }
        }
        blocks.delete(index)
        chunks.push({ type: 'block-end', index, block })
        return chunks
      }
      case 'message_delta': {
        if (parsed.delta?.stop_reason !== undefined && parsed.delta.stop_reason !== null) {
          stopReason = String(parsed.delta.stop_reason)
        }
        const usage = parsed.usage
        if (usage !== undefined && typeof usage.output_tokens === 'number') {
          chunks.push({
            type: 'usage',
            usage: { inputTokens: 0, outputTokens: usage.output_tokens },
          })
        }
        return chunks
      }
      case 'error': {
        throw new Error(String(parsed.error?.message ?? 'provider stream error'))
      }
      default:
        return chunks
    }
  }

  const finishReason = (): StreamChunk => {
    if (stopReason === 'tool_use') return { type: 'finish', reason: { kind: 'tool-calls' } }
    if (stopReason === 'max_tokens') return { type: 'finish', reason: { kind: 'max-tokens' } }
    return { type: 'finish', reason: { kind: 'stop' } }
  }

  try {
    while (true) {
      if (signal?.aborted === true) throw new Error('aborted')
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let boundary = buffer.indexOf('\n')
      while (boundary >= 0) {
        const line = buffer.slice(0, boundary).replace(/\r$/, '')
        buffer = buffer.slice(boundary + 1)
        if (line.startsWith('data:')) {
          const payload = line.slice(5).trim()
          if (payload !== '' && payload !== '[DONE]') {
            for (const chunk of handleEvent(payload)) yield chunk
          }
        }
        boundary = buffer.indexOf('\n')
      }
    }
    yield finishReason()
  } finally {
    try {
      await reader.cancel()
    } catch {
      // 取消失败不影响已产出的内容
    }
  }
}
