/**
 * web-search 对模型暴露的全部契约：名字、说明、入参 schema、输出 schema、结果怎么渲染成文字。
 *
 * 这个文件是「提示词工程」的落点——想调模型什么时候搜、搜几次，改这里；
 * 不要动 client.ts，那里只管怎么发请求。
 */
import type { ContentBlock } from '../../core/llm/types.ts'
import type { ParameterSchemaSpec, ValueSchemaSpec } from '../../core/tools/schema.ts'
import type { SearchPayload } from './types.ts'

export const TOOL_NAME = 'web-search'

export const DESCRIPTION =
  '用 Tavily 搜索互联网，返回若干条结果（标题、链接、页面节选）和一段多来源拼接的摘要。' +
  '需要最新信息、事实核查、或你不知道的内容时调用它；同一轮可以搜多次，但不要为同一个意思换措辞反复搜。' +
  '结果是二手摘要：把某条链接给用户之前，先用 web-fetch 打开它确认内容对得上；' +
  '综合摘要由多个来源拼接，不代表任何单条链接的内容，不要把它挂到某条链接上；' +
  '只想要某个站点的内容时，在 query 里写 site:域名。'

/**
 * 入参 schema（core 的参数 DSL，不是裸 JSON Schema）。
 *
 * 走 defineTool 才有运行时校验：类型、必填、未知字段在这里说了算。
 * 数值范围不写 minimum/maximum —— 这套 DSL 只认 type/enum/const，写了会在编译期
 * 被 assertAuthorKeys 拒掉；范围写进 description 给模型看，真正的边界由 client
 * 里的 clampInt 夹紧，不指望模型自觉。
 */
export const PARAMETERS = {
  query: {
    type: 'string',
    required: true,
    description: '搜索词，用自然语言描述要找什么，不要写成关键词堆砌',
  },
  max_results: {
    type: 'integer',
    description: '返回条数，1~20，默认 5，一般 3~5 够用；超出范围按边界处理',
  },
} satisfies ParameterSchemaSpec

/**
 * 规范输出的 schema。
 *
 * 和入参一样用参数 DSL：requiredness 写在每个属性上，而不是顶层的 required 数组。
 * core 会把这份 DSL 编译成裸 JSON Schema 去校验 execute 的返回值，
 * 所以这里改一个字段，渲染和校验会同时跟着变。
 */
export const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    query: { type: 'string', required: true },
    answer: { type: 'string', required: true },
    hits: {
      type: 'array',
      required: true,
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          title: { type: 'string', required: true },
          url: { type: 'string', required: true },
          snippet: { type: 'string', required: true },
        },
      },
    },
  },
} satisfies ValueSchemaSpec

/**
 * 把规范输出渲染成模型读的那段文字。
 *
 * 编号列表是刻意的：模型在两轮检索之间更容易引用「第 2 条」，
 * 也让 trace 里的来源行（标题 · 域名）和正文对得上。
 *
 * 顺序也是刻意的：Tavily 的综合摘要是把多个来源拼在一起的，
 * 放在最前面时模型会把它当成「第 1 条链接的内容」，然后给出一个
 * 对不上的链接 —— 这是「结果里链接点开内容不符」最常见的一种。
 * 所以摘要挪到最后，并写明它不对应任何单条链接。
 */
export function renderWebSearch(_args: unknown, value: unknown): ContentBlock[] {
  const payload = value as SearchPayload
  const lines: string[] = [`搜索：${payload.query}`]

  if (payload.hits.length === 0) {
    lines.push('', '（没有搜到结果，可以换个说法再试一次）')
  } else {
    lines.push(
      '',
      `结果 ${payload.hits.length} 条。下面的片段只是该页面正文的一小段节选，不是全文；要引用某条链接，先 web-fetch 打开核对。`,
    )
    payload.hits.forEach((hit, index) => {
      lines.push('', `${index + 1}. ${hit.title}`, `   ${hit.url}`, `   片段：${hit.snippet}`)
    })
  }

  if (payload.answer !== '') {
    lines.push(
      '',
      '【综合摘要】多个来源拼接而成，不对应上面任何一条链接；不要把它当成某条链接的内容。',
      payload.answer,
    )
  }

  return [{ type: 'text', text: lines.join('\n') }]
}
