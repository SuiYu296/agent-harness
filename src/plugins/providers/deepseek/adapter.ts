/**
 * DeepSeekAdapter —— 只做「发一次流式请求」。
 *
 * 协议翻译在 messages.ts（请求方向）与 sse.ts（响应方向），失败映射在 failure.ts，
 * 这里负责串起来，并暴露 provider 自己的名字。
 *
 * 之所以按 Anthropic 协议写而不是 OpenAI 协议：
 *   - DeepSeek 官方端点是 https://api.deepseek.com/anthropic
 *   - 阿里百炼也有 Anthropic 兼容端点 https://dashscope.aliyuncs.com/apps/anthropic
 * 换 baseUrl + model 就能在两家之间切换，adapter 代码一行不用改。
 */
import { LlmAdapter } from '../../../core/llm/index.ts'
import type { GenerateOptions, StreamChunk } from '../../../core/llm/types.ts'
import { httpFailure } from './failure.ts'
import { buildRequestBody } from './messages.ts'
import { parseSse } from './sse.ts'
import { DEFAULT_MAX_TOKENS } from './types.ts'
import type { DeepSeekAdapterOptions } from './types.ts'

export class DeepSeekAdapter extends LlmAdapter {
  constructor(private readonly options: DeepSeekAdapterOptions) {
    super()
  }

  override providerInfo(provider: string) {
    return { id: provider, name: this.options.providerName ?? 'DeepSeek' }
  }

  override async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    const body = buildRequestBody(options, this.options.maxTokens ?? DEFAULT_MAX_TOKENS, this.options.thinking)
    const response = await fetch(`${this.options.baseUrl.replace(/\/$/, '')}/v1/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.options.apiKey,
        'authorization': `Bearer ${this.options.apiKey}`,
        'anthropic-version': '2023-06-01',
        'accept': 'text/event-stream',
      },
      body: JSON.stringify(body),
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw httpFailure(options.provider, response.status, detail)
    }
    if (response.body === null) throw new Error('provider returned an empty body')

    yield* parseSse(response.body, options.signal)
  }
}
