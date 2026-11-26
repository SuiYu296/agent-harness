/**
 * web-search 对模型暴露的全部契约：名字、说明、入参 schema、输出 schema、结果怎么渲染成文字。
 *
 * 这个文件是「提示词工程」的落点——想调模型什么时候搜、搜几次，改这里；
 * 不要动 client.ts，那里只管怎么发请求。
 */
import type { ContentBlock } from '../../core/llm/types.ts'
import type { JsonSchemaNode } from '../../core/tools/json-schema.ts'
import type { SearchPayload } from './types.ts'

export const TOOL_NAME = 'web-search'

export const DESCRIPTION =
  '用 Tavily 搜索互联网，返回若干条结果（标题、链接、摘要）和一段综合答案。' +
  '需要最新信息、事实核查、或你不知道的内容时调用它；同一轮可以搜多次，但不要为同一个意思换措辞反复搜。'

/**
 * 入参 schema。
 *
 * 这里的类型是 Record<string, unknown> 而不是 JsonSchemaNode：core 把「模型侧参数」
 * 和「输出侧 schema」当两种东西（前者宽松、直接透传给厂商，后者严格校验规范输出），
 * minimum / maximum 只在前者合法。
 */
export const PARAMETERS: Record<string, unknown> = {
  type: 'object',
  properties: {
    query: {
      type: 'string',
      description: '搜索词，用自然语言描述要找什么，不要写成关键词堆砌',
    },
    max_results: {
      type: 'integer',
      minimum: 1,
      maximum: 20,
      description: '返回条数，默认 5，一般 3~5 够用',
    },
  },
  required: ['query'],
  additionalProperties: false,
}

export const OUTPUT_SCHEMA: JsonSchemaNode = {
  type: 'object',
  properties: {
    query: { type: 'string' },
    answer: { type: 'string' },
    hits: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          url: { type: 'string' },
          snippet: { type: 'string' },
        },
        required: ['title', 'url', 'snippet'],
        additionalProperties: false,
      },
    },
  },
  required: ['query', 'answer', 'hits'],
  additionalProperties: false,
}

/**
 * 把规范输出渲染成模型读的那段文字。
 *
 * 编号列表是刻意的：模型在两轮检索之间更容易引用「第 2 条」，
 * 也让 trace 里的来源行（标题 · 域名）和正文对得上。
 */
export function renderWebSearch(_args: unknown, value: unknown): ContentBlock[] {
  const payload = value as SearchPayload
  const lines: string[] = [`搜索：${payload.query}`]

  if (payload.answer !== '') lines.push('', `摘要：${payload.answer}`)

  if (payload.hits.length === 0) {
    lines.push('', '（没有搜到结果，可以换个说法再试一次）')
  } else {
    payload.hits.forEach((hit, index) => {
      lines.push('', `${index + 1}. ${hit.title}`, `   ${hit.url}`, `   ${hit.snippet}`)
    })
  }

  return [{ type: 'text', text: lines.join('\n') }]
}
