/**
 * web-fetch 对模型暴露的契约。
 *
 * 和 web-search 的 schema 一样，这里是唯一该改提示词的地方：
 * 「什么时候该抓页面」写在这里，而不是散在代码注释里。
 */
import type { ContentBlock } from '../../core/llm/types.ts'
import type { JsonSchemaNode } from '../../core/tools/json-schema.ts'
import type { FetchPayload } from './types.ts'

export const TOOL_NAME = 'web-fetch'

export const DESCRIPTION =
  '抓取一个网页或文本地址，返回标题、去掉导航/脚本后的正文，以及正文里的图片直链（最多 10 张）。' +
  '当搜索结果的摘要不够、或用户直接给了链接需要核对原文时用它；' +
  '用户要图时把图片直链原样给出，不要只给文章页地址；' +
  '图片直链可能受站点防盗链限制，打不开就让用户回原页面看。'

/** 入参是宽松类型（core 直接透传给厂商），所以可以写 minimum/maximum。 */
export const PARAMETERS: Record<string, unknown> = {
  type: 'object',
  properties: {
    url: {
      type: 'string',
      description: '要抓取的完整地址，必须带 http:// 或 https://',
    },
    max_chars: {
      type: 'integer',
      minimum: 500,
      maximum: 20000,
      description: '正文最多保留多少字，默认 4000；只想知道大意就调小',
    },
  },
  required: ['url'],
  additionalProperties: false,
}

export const OUTPUT_SCHEMA: JsonSchemaNode = {
  type: 'object',
  properties: {
    url: { type: 'string' },
    title: { type: 'string' },
    text: { type: 'string' },
    images: { type: 'array', items: { type: 'string' } },
    truncated: { type: 'boolean' },
    contentType: { type: 'string' },
  },
  required: ['url', 'title', 'text', 'images', 'truncated', 'contentType'],
  additionalProperties: false,
}

/**
 * 渲染成模型读的文字。
 *
 * 正文原样保留换行（不压成一行）：网页正文靠段落分意思，压平之后模型
 * 更容易把不同段落的内容接错。
 */
export function renderWebFetch(_args: unknown, value: unknown): ContentBlock[] {
  const payload = value as FetchPayload
  const head: string[] = [`抓取：${payload.url}`]
  if (payload.title !== '') head.push(`标题：${payload.title}`)
  if (payload.truncated) head.push(`（正文已截断到 ${payload.text.length} 字，需要更多可调大 max_chars）`)

  // 图片放在正文前面：模型回答时常常只读开头，放后面容易被忽略。
  if (payload.images.length > 0) {
    head.push('', `文中图片（${payload.images.length} 张，直链）：`)
    payload.images.forEach((src, index) => head.push(`${index + 1}. ${src}`))
  }

  return [{ type: 'text', text: `${head.join('\n')}\n\n${payload.text}` }]
}
