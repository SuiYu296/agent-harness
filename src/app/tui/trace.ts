/**
 * trace.ts —— 把会话事件缩成一行人话
 *
 * 会话日志本身是完整事件流（turn/start → step/start → ...），
 * 直接打印没法看。这里只挑工具调用，其余折叠。
 *
 * 每条工具事件保留三个信息：名字、参数、耗时，渲染成：
 *   ● web_search {"query": "...", "max_results": 5}
 *   ● web_search · 388 ms
 */
import type { Agent } from '../../core/agent/index.ts'

export interface TraceLine {
  seq: number
  kind: 'call' | 'result'
  name: string
  args: string
  ok: boolean
  ms: number
  /**
   * 这次调用拿回来的页面：标题 + 域名，用来证明"调用之后确实拿到了页面内容"。
   * 搜索取编号结果，抓取取「抓取/标题」两行。
   */
  sources: string[]
}

/** 从工具返回的文本里挑出编号结果的标题与域名 */
function pickSources(content: unknown, limit = 3): string[] {
  const parts = Array.isArray(content) ? content : []
  const text = parts
    .map((part) =>
      part !== null && typeof part === 'object' && 'text' in part ? String((part as { text?: unknown }).text ?? '') : '',
    )
    .join('\n')
  const lines = text.split('\n').map((line) => line.trim())
  const found: string[] = []
  for (let index = 0; index < lines.length; index++) {
    const match = /^\d+[.、]\s*(.+)$/.exec(lines[index])
    if (match === null) continue
    // 摘要行也可能是"1. 9℃ 6.9m/s …"，这类不是标题，跳过
    if (/^\d/.test(match[1].trim())) continue
    const title = match[1].replace(/\s+/g, ' ').slice(0, 42)
    let host = ''
    for (let probe = index + 1; probe < Math.min(index + 4, lines.length); probe++) {
      if (/^https?:\/\//.test(lines[probe])) {
        try {
          host = new URL(lines[probe]).hostname.replace(/^www\./, '')
        } catch {
          host = ''
        }
        break
      }
    }
    found.push(host === '' ? title : `${title} · ${host}`)
    if (found.length >= limit) break
  }

  // web-fetch 的返回没有编号列表，只有「抓取：URL / 标题：…」两行，
  // 单独认一下，好让抓取也有和搜索一致的 ↳ 来源行。
  if (found.length === 0) {
    const target = /^抓取：(\S+)/m.exec(text)?.[1]
    const title = /^标题：(.+)$/m.exec(text)?.[1]?.trim() ?? ''
    if (target !== undefined) {
      let host = ''
      try {
        host = new URL(target).hostname.replace(/^www\./, '')
      } catch {
        host = ''
      }
      const label = title === '' ? host : `${title.replace(/\s+/g, ' ').slice(0, 42)} · ${host}`
      if (label !== '') found.push(label)
    }
  }

  return found
}

function shortText(value: unknown, limit = 96): string {
  if (typeof value === 'string') {
    const flat = value.replace(/\s+/g, ' ').trim()
    return flat.length > limit ? `${flat.slice(0, limit)}…` : flat
  }
  let text: string
  try {
    text = JSON.stringify(value)
  } catch {
    text = String(value)
  }
  if (text === undefined) return ''
  return text.length > limit ? `${text.slice(0, limit)}…` : text
}

/** 从上次读到的位置继续扫，返回新产生的工具事件 */
export function createTracer(agent: Agent) {
  let cursor = 0
  // tool/result 里只有 callId，名字与起始时刻都要回查 tool/call
  const names = new Map<string, string>()
  const started = new Map<string, number>()

  return {
    drain(): TraceLine[] {
      const lines: TraceLine[] = []
      const total = agent.session.seq
      for (let seq = cursor; seq < total; seq++) {
        const event = agent.session.eventAt(seq as never)
        if (event === undefined) continue
        const type = String(event.type)

        if (type === 'tool/call') {
          const data = (event as { data?: { callId?: string; name?: string; arguments?: unknown } }).data
          const name = data?.name ?? '?'
          if (data?.callId !== undefined) {
            names.set(data.callId, name)
            // 事件自带毫秒时间戳，用它算耗时才能反映真实网络往返
            started.set(data.callId, Number((event as { time?: number }).time ?? Date.now()))
          }
          // arguments 本身就是 JSON 字符串，直接透传，避免二次转义
          const args = shortText(data?.arguments)
          lines.push({ seq, kind: 'call', name, args, ok: true, ms: 0, sources: [] })
        } else if (type === 'tool/result') {
          // 真实结构是 data.message.{toolCallId,isError,content}
          const data = (
            event as {
              data?: {
                message?: { toolCallId?: string; isError?: boolean; content?: unknown }
              }
            }
          ).data
          const message = data?.message
          const callId = message?.toolCallId
          const name = callId === undefined ? '?' : (names.get(callId) ?? '?')
          const begin = callId === undefined ? undefined : started.get(callId)
          const end = Number((event as { time?: number }).time ?? Date.now())
          const ms = begin === undefined ? 0 : Math.max(0, end - begin)
          lines.push({
            seq,
            kind: 'result',
            name,
            args: '',
            ok: message?.isError !== true,
            ms,
            sources: pickSources(message?.content),
          })
        }
      }
      cursor = total
      return lines
    },
    reset(): void {
      cursor = 0
      names.clear()
      started.clear()
    },
    /** 把游标挪到当前末尾：开启追踪时跳过历史事件 */
    seek(): void {
      cursor = agent.session.seq
    },
    get position(): number {
      return cursor
    },
  }
}
