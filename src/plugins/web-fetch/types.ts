/**
 * web-fetch 的公共词汇。
 *
 * 和 web-search 一样，这里的形状是「模型用得上的」而不是「服务器返回的」：
 * 不发 header、不发 status、不发原始 HTML —— 模型要的是标题和正文。
 */
import type { RetryOptions } from '../utils/index.ts'

/** 一次抓取的规范输出。 */
export interface FetchPayload {
  /** 跟随重定向后的最终地址（可能和入参不同，比如 http→https） */
  url: string
  /** <title> 或 og:title，取不到就是空串 */
  title: string
  /** 正文纯文本，已去掉标签、脚本、样式，按空行分段 */
  text: string
  /**
   * 正文里的图片直链（绝对地址，最多 10 张）。
   * 已按标签尺寸与地址关键字滤掉图标、头像、二维码一类噪音，但站点可能开防盗链，
   * 拿到直链能不能直接打开取决于对方。
   */
  images: string[]
  /** 是否因为 max_chars 被截断 */
  truncated: boolean
  /** 原始响应的 content-type，便于判断「这是不是网页」 */
  contentType: string
  /**
   * 浏览器打开这条地址时会不会在页面里直接显示。
   * false 表示服务端设了 content-disposition: attachment，点开就是下载。
   * 决定这件事的是响应头，不是地址后缀 —— .jpg 结尾一样可能下载。
   */
  inline: boolean
  /** 响应里的 content-disposition 原文，没有就是空串（渲染时给模型看证据） */
  contentDisposition: string
  /** content-length，未知就是 0 */
  bytes: number
  /** 发布/更新时间，原样返回（ISO 8601 或站点自己的格式）；取不到就是空串 */
  published: string
  /** 作者，取不到就是空串 */
  author: string
  /** rel=canonical 声明的规范地址；和最终 URL 不同时渲染出来 */
  canonical: string
}

/** 装配时可覆盖的默认值。 */
export interface WebFetchConfig {
  /** 单次抓取超时，默认 15 秒。网页比 API 慢，但也不该等太久 */
  timeoutMs?: number
  /** 模型没写 max_chars 时的默认截断长度 */
  defaultMaxChars?: number
  /** 有的站点会拦默认 UA，允许装配时换一个 */
  userAgent?: string
  /** 同 URL 的缓存时长（毫秒），默认 60 秒；0 关闭缓存 */
  cacheTtlMs?: number
  /** 429/5xx/网络错误的退避重试参数 */
  retry?: RetryOptions
}

/** 一次抓取的入参（url 已由工具层校验过格式）。 */
export interface FetchRequest {
  url: string
  maxChars?: number
}
