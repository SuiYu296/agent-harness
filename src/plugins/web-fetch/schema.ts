/**
 * web-fetch 对模型暴露的契约。
 *
 * 和 web-search 的 schema 一样，这里是唯一该改提示词的地方：
 * 「什么时候该抓页面」写在这里，而不是散在代码注释里。
 */
import type { ContentBlock } from '../../core/llm/types.ts'
import type { ParameterSchemaSpec, ValueSchemaSpec } from '../../core/tools/schema.ts'
import type { FetchPayload } from './types.ts'

export const TOOL_NAME = 'web-fetch'

export const DESCRIPTION =
  '抓取一个网页或文本地址，返回标题、去掉导航/脚本后的正文，以及图片直链（最多 10 张）。' +
  '当搜索结果的摘要不够、或用户直接给了链接需要核对原文时用它；' +
  '用户要图时把图片直链原样给出，不要只给文章页地址。' +
  '图片列表里既有正文配图，也有从 head 取的分享图和站点图标（og:image / twitter:image /' +
  'apple-touch-icon）；纯 JS 渲染的页面通常只有后一种，数量少、也不一定是正文图，' +
  '连续抓两次都是这样就告诉用户这是站点限制，不要换地址反复试。' +
  '抓图片/音视频地址时不会报错，而是返回它的类型和 inline 字段：true 表示浏览器直接显示，' +
  'false 表示服务端设了 attachment、点开就是下载。' +
  '用户问「能不能直接打开」时先抓一下那条地址看 inline，不要按 .jpg 后缀猜。'

/**
 * 入参 schema（core 的参数 DSL，不是裸 JSON Schema）。
 *
 * 走 defineTool 才有运行时校验；数值范围不写 minimum/maximum —— 这套 DSL 只认
 * type/enum/const，写了会在编译期被拒。范围写进 description 给模型看，真正的
 * 边界由 client 的 clampInt 夹紧：负数会让 slice(0, -1) 悄悄吃掉最后一个字，
 * 非数字会让截断判断恒假、把整页正文塞进上下文。
 */
export const PARAMETERS = {
  url: {
    type: 'string',
    required: true,
    description: '要抓取的完整地址，必须带 http:// 或 https://',
  },
  max_chars: {
    type: 'integer',
    description: '正文最多保留多少字，500~20000，默认 4000；只想知道大意就调小',
  },
} satisfies ParameterSchemaSpec

/**
 * 规范输出的 schema。
 *
 * inline / contentDisposition 是必填而不是可选：模型回答「点开会不会下载」
 * 只能靠这两个字段，缺了就会退回按后缀猜。
 */
export const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    url: { type: 'string', required: true },
    title: { type: 'string', required: true },
    text: { type: 'string', required: true },
    images: { type: 'array', items: { type: 'string' }, required: true },
    truncated: { type: 'boolean', required: true },
    contentType: { type: 'string', required: true },
    inline: { type: 'boolean', required: true },
    contentDisposition: { type: 'string', required: true },
    bytes: { type: 'integer', required: true },
    published: { type: 'string', required: true },
    author: { type: 'string', required: true },
    canonical: { type: 'string', required: true },
  },
} satisfies ValueSchemaSpec

/** 把字节数写成模型和人都能读的短形式。 */
function sizeText(bytes: number): string {
  if (bytes <= 0) return '大小未知'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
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

  // 媒体文件没有正文，唯一有用的是「点开是显示还是下载」，直接说清楚。
  // 这句必须写成确定语气：模型拿到 inline 之后不该再猜，也不该把猜测说成「已确认」。
  if (/^(?:image|audio|video)\//i.test(payload.contentType)) {
    head.push(`这是 ${payload.contentType}（${sizeText(payload.bytes)}），不是网页。`)
    if (payload.inline) {
      head.push('浏览器打开：在页面里直接显示，不会触发下载。')
    } else {
      const header = payload.contentDisposition === '' ? '' : `（content-disposition: ${payload.contentDisposition}）`
      head.push(`浏览器打开：会触发下载${header}，不能在页面里直接看。`)
    }
    return [{ type: 'text', text: head.join('\n') }]
  }

  if (payload.title !== '') head.push(`标题：${payload.title}`)
  if (payload.published !== '') head.push(`发布：${payload.published}`)
  if (payload.author !== '') head.push(`作者：${payload.author}`)
  // canonical 和请求地址相同时不用重复一遍，只有短链跳转、带参数等情况才值得说
  if (payload.canonical !== '' && payload.canonical !== payload.url) {
    head.push(`规范地址：${payload.canonical}`)
  }
  if (payload.truncated) head.push(`（正文已截断到 ${payload.text.length} 字，需要更多可调大 max_chars）`)

  // 图片放在正文前面：模型回答时常常只读开头，放后面容易被忽略。
  if (payload.images.length > 0) {
    head.push('', `文中图片（${payload.images.length} 张，直链）：`)
    payload.images.forEach((src, index) => head.push(`${index + 1}. ${src}`))
    head.push('（这些只是地址，能不能直接显示要逐条抓一次看 inline）')
  }

  return [{ type: 'text', text: `${head.join('\n')}\n\n${payload.text}` }]
}
