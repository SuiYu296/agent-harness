/**
 * 进程内的抓取缓存。
 *
 * 同一个 URL 在对话里被反复抓很常见（模型先抓一遍、用户追问、又抓一遍），
 * 每次都走网络 + 抽取是纯浪费。TTL 默认 60 秒：够覆盖一轮追问，又不至于让
 * 刚更新的页面一直拿到旧内容。
 *
 * 只缓存成功结果 —— 失败也缓存的话，一次网络抖动会让这个地址在一分钟内都拿不到。
 * 容量按条数封顶，超了淘汰最早写入的；抓取是短时行为，不需要真正的 LRU 精度。
 */
import type { FetchPayload } from './types.ts'

const MAX_ENTRIES = 50

export interface FetchCache {
  /** ttlMs <= 0 视为关闭缓存 */
  get(key: string, ttlMs: number): FetchPayload | undefined
  set(key: string, payload: FetchPayload, ttlMs: number): void
}

export function createFetchCache(): FetchCache {
  const entries = new Map<string, { at: number; payload: FetchPayload }>()

  return {
    get(key, ttlMs) {
      if (ttlMs <= 0) return undefined
      const hit = entries.get(key)
      if (hit === undefined) return undefined
      if (Date.now() - hit.at > ttlMs) {
        entries.delete(key)
        return undefined
      }
      // 命中后挪到队尾，配合 set 里的「删最早」近似 LRU
      entries.delete(key)
      entries.set(key, hit)
      return hit.payload
    },

    set(key, payload, ttlMs) {
      if (ttlMs <= 0) return
      entries.delete(key)
      entries.set(key, { at: Date.now(), payload })
      while (entries.size > MAX_ENTRIES) {
        const oldest = entries.keys().next().value
        if (oldest === undefined) break
        entries.delete(oldest)
      }
    },
  }
}
