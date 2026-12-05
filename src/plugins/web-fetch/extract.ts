/**
 * extract.ts —— HTML → 标题 + 正文纯文本。
 *
 * 刻意用正则而不是引 cheerio / jsdom：这两个都几十 MB，而这里只需要
 * 「去标签、保段落」。代价是遇到畸形 HTML 时结果会糙一点，但模型读得懂，
 * 而且不会因为一个坏页面把依赖树撑大。
 *
 * 处理顺序很关键：先抠 title、再整块删 script/style/svg/iframe/head，
 * 然后才把块级标签换成换行、剥掉剩下的标签 —— 顺序错了，脚本里的
 * `a < b` 会被当成标签吃掉正文。
 */

/** 命名实体只列常见的一批，其余靠数字实体兜底。 */
const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  middot: '·',
  copy: '©',
  reg: '®',
  times: '×',
  trade: '™',
  equiv: '≡',
  bull: '•',
  sect: '§',
  deg: '°',
  euro: '€',
  pound: '£',
  laquo: '«',
  raquo: '»',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, body: string) => {
    if (body.startsWith('#')) {
      const hex = body[1] === 'x' || body[1] === 'X'
      const code = Number.parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10)
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return whole
      try {
        return String.fromCodePoint(code)
      } catch {
        return whole
      }
    }
    const named = ENTITIES[body.toLowerCase()]
    return named ?? whole
  })
}

function firstMatch(html: string, pattern: RegExp): string {
  const match = pattern.exec(html)
  return match?.[1] === undefined ? '' : decodeEntities(match[1]).trim()
}

/**
 * 正文里那些「不是给读者看的」块，整段连内容一起删。
 * 注意用非贪婪 + 全局，并且大小写不敏感：老站点常写 `<SCRIPT>`。
 *
 * nav / footer / aside 整块丢：留着只会在正文前面塞一堆「首页 登录 更多>>」。
 * header 不丢 —— 很多站点的文章标题 <h1> 就在 <header> 里。
 */
function dropNoiseBlocks(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, ' ')
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/gi, ' ')
}

/** 块级元素不能只删标签：删掉之后两段文字会粘成一行，所以先换成换行。 */
function breakBlocks(html: string): string {
  const BLOCK = 'p|div|br|hr|li|ul|ol|dl|dt|dd|tr|td|th|table|section|article|header|footer|main|nav|aside|figure|figcaption|blockquote|pre|h[1-6]'
  return html
    .replace(new RegExp(`<\\/?(?:${BLOCK})\\b[^>]*>`, 'gi'), '\n')
    .replace(/<[^>]+>/g, ' ')
}


/**
 * 连续 3 个以上 <a> 组成的块，多半是导航、相关推荐、标签云 —— 正文不会这样排。
 * 但如果这串链接的总文本很长，可能是「参考资料」列表，那就留着。
 */
function dropLinkWalls(html: string): string {
  return html.replace(/(?:<a\b[^>]*>[\s\S]*?<\/a>\s*){3,}/gi, (block) => {
    const count = (block.match(/<a\b/gi) ?? []).length
    const text = block.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    // 导航/标签云的单项通常只有几个字；正文里的参考链接会有完整标题。
    // 用平均值而不是总长度，免得「5 条长标题」被误判成链接墙。
    return text.length / Math.max(1, count) < 20 ? ' ' : block
  })
}

/**
 * 表格按行压成「单元格 | 单元格」。
 *
 * 原来 breakBlocks 把每个 <td> 换成换行，三列表格会变成一行一个词，模型看不出
 * 谁和谁同一行。嵌套表格用非贪婪匹配会被截断 —— 正文里的嵌套表极少，先不管。
 * 单元格里先解一遍实体：这里已是纯文本，外层再解一次不会误伤（解完不含 &xxx;）。
 */
function formatTables(html: string): string {
  return html.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (table) => {
    const rows: string[] = []
    for (const row of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells: string[] = []
      for (const cell of row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)) {
        const content = decodeEntities(cell[1].replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' '))
          .replace(/\s+/g, ' ')
          .trim()
        if (content !== '') cells.push(content)
      }
      if (cells.length > 0) rows.push(cells.join(' | '))
    }
    return rows.length > 0 ? `\n${rows.join('\n')}\n` : ' '
  })
}

/** <pre> 的内容在 tidy 里会被压掉缩进，先换成占位符，等 tidy 跑完再放回去。 */
const PRE_MARK = '\u0000pre'

function protectPre(html: string): { text: string; blocks: string[] } {
  const blocks: string[] = []
  const text = html.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_whole, inner: string) => {
    const code = decodeEntities(inner.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))
    blocks.push(code.replace(/^\n+/, '').replace(/\n+$/, ''))
    return `${PRE_MARK}${blocks.length - 1}\u0000`
  })
  return { text, blocks }
}

function restorePre(text: string, blocks: readonly string[]): string {
  return text.replace(/\u0000pre(\d+)\u0000/g, (_whole, index: string) => `\n${blocks[Number(index)] ?? ''}\n`)
}

/** 行内压缩：去掉行首尾空白、把连续空格压成一个、丢掉空行与相邻重复行。 */
function tidy(text: string): string {
  const lines = text
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
    .filter((line) => line !== '')
    .filter((line) => !/^[|\-–—·•/>»«\s]+$/.test(line))
  // 相邻重复行多半是「移动端 / 桌面端各渲染一份」，留一份就够
  return lines.filter((line, index) => index === 0 || line !== lines[index - 1]).join('\n')
}

/**
 * 挑一段「最可能是正文」的根节点。
 *
 * <main> 存在且内容够长就用它，否则退回 <body>。列表页/首页没有 main，
 * 会退回 body 并带上一些导航，这是纯正则方案的已知代价，比引 readability 轻。
 */
function pickRoot(html: string): string {
  // article 用非贪婪、main 用贪婪：main 正常只有一个，article 可能多个（列表页），
  // 取第一个足够。不做 div 的 content/article 类候选 —— 正则配不了嵌套 div，
  // 非贪婪会在第一个 </div> 处截断，反而把正文切掉一半。
  const candidates: string[] = []
  for (const pattern of [
    /<article\b[^>]*>([\s\S]*?)<\/article>/i,
    /<main\b[^>]*>([\s\S]*)<\/main>/i,
  ]) {
    const found = pattern.exec(html)?.[1]
    if (found !== undefined) candidates.push(found)
  }

  let best = ''
  let bestLength = 0
  for (const candidate of candidates) {
    const length = tidy(breakBlocks(dropNoiseBlocks(candidate))).length
    if (length > bestLength) {
      bestLength = length
      best = candidate
    }
  }
  return bestLength >= 300 ? best : html
}

/** 这些词出现在地址或 alt 里，基本不是正文配图（导航图标、头像、广告位、二维码、相关推荐）。 */
const NOISE_IMAGE = /(icon|logo|avatar|emoji|sprite|placeholder|loading|spacer|lazyload|pixel|qrcode|qr[-_]?code|share|banner|advert|doubleclick|analytics|blank\.|1x1|preview|related|recommend)/i

/** head 里声明图片的 meta key（property 或 name 都可能）。 */
const META_IMAGE_KEYS = new Set([
  'og:image',
  'og:image:url',
  'og:image:secure_url',
  'twitter:image',
  'twitter:image:src',
])

/** 站点图标的 rel 取值；shortcut icon 是 IE 时代的老写法，仍然常见。 */
const ICON_RELS = new Set(['icon', 'shortcut icon', 'apple-touch-icon', 'apple-touch-icon-precomposed'])

/** 一张页面最多带几张图：再多模型也不会引用，只会把上下文撑长。 */
const MAX_IMAGES = 10

/** CSS 背景图最多带几张：装饰性 url() 很多，给个独立上限免得挤占正文图。 */
const MAX_CSS_IMAGES = 4

/** CSS 里 url(...) 的取值，引号可有可无。 */
const CSS_URL = /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi

/** 字体文件也会写成 url()，必须滤掉。 */
const FONT_EXT = /\.(?:woff2?|ttf|otf|eot)(?:[?#]|$)/i

/** CSS 里的装饰与追踪图（正文背景大图通常不含这些词）。 */
const CSS_NOISE = /(pixel|1x1|spacer|blank\.|loading|placeholder|sprite|avatar|emoji)/i

/** 小于这个像素宽/高的 <img> 一律当图标丢掉。 */
const MIN_IMAGE_SIDE = 120

/** 把 <img ...> 的属性摊平成 map，属性值已解实体。 */
function attrsOf(tag: string): Map<string, string> {
  const map = new Map<string, string>()
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(tag)) !== null) {
    map.set(match[1].toLowerCase(), decodeEntities(match[2] ?? match[3] ?? match[4] ?? ''))
  }
  return map
}

/**
 * srcset 里通常从最小到最大排，取最后一项（去描述符）。
 * 例：`a.jpg 1x, b.jpg 2x` → `b.jpg`；`a.jpg 640w, b.jpg 1280w` → `b.jpg`。
 */
function largestFromSrcset(srcset: string): string {
  const parts = srcset.split(',').map((part) => part.trim()).filter((part) => part !== '')
  const last = parts[parts.length - 1]
  return last === undefined ? '' : (last.split(/\s+/)[0] ?? '')
}

/**
 * 从 <a href> 里挖图片地址。两种常见写法：
 *   1. href 本身就是图片：`https://img/a.jpg`
 *   2. href 是看图页，真地址在查询串里：`/showimage/x.shtml?https://img/a.jpg`
 *      （游民星空这类站点的缩略图和原图就是这么配对的）
 */
function imageFromHref(href: string): string {
  // 先看查询串里有没有嵌着图片地址：`/showimage/x.shtml?https://img/a.jpg`
  // 必须先查这一条 —— 这种 href 本身也以 .jpg 结尾，先跑「本身是图片」的判断会
  // 把整个看图页地址当成图片链接返回。
  const query = href.indexOf('?')
  if (query >= 0) {
    let tail = href.slice(query + 1)
    try {
      tail = decodeURIComponent(tail)
    } catch {
      // 编码坏了就按原样找，找不到自然返回空
    }
    const found = /(https?:\/\/[^\s"'<>&]+\.(?:jpe?g|png|webp|gif|avif))/i.exec(tail)
    if (found !== null) return found[1]
  }
  if (/^https?:\/\/[^\s"'<>]+\.(?:jpe?g|png|webp|gif|avif)(?:[?#][^\s"'<>]*)?$/i.test(href)) return href
  return ''
}

/**
 * 取紧挨在 <img> 前面的那个 <a> 的 href。
 *
 * 只认「直接父级」：往前找最后一个 <a 开标签，如果它之前还有 </a>，说明这个 a
 * 在更外层包着别的块，不是这张图的看图链接，放弃。
 */
function parentAnchorHref(html: string, index: number): string {
  const before = html.slice(Math.max(0, index - 600), index)
  if (before.lastIndexOf('</a>') > before.lastIndexOf('<a ')) return ''
  const anchors = [...before.matchAll(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)]
  const last = anchors[anchors.length - 1]
  return last === undefined ? '' : decodeEntities(last[1] ?? last[2] ?? '')
}

/**
 * 抽正文里的图片直链。
 *
 * 顺序：先删 script/style/svg/nav 等噪音块（否则脚本里的图片字符串会被当成图），
 * 再扫 <img>。地址按这个优先级取：
 *
 *   父级 <a href> 里能挖到的原图  >  data-src 一类懒加载属性  >  srcset 最大项  >  src
 *
 * 很多站点的 <img> 只是缩略图（small_xxx.jpg），原图地址挂在外面那层看图链接上，
 * 先看 a 才能拿到可直接打开的大图。
 *
 * 再按标签里的 width/height（含 original-image-width）与地址关键字过滤图标、
 * 头像、二维码、追踪像素；剩下的漏网之鱼靠「最多 10 张」兜底。
 */
export function extractImages(html: string, baseUrl = ''): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const pattern = /<img\b[^>]*>/gi
  let match: RegExpExecArray | null

  while ((match = pattern.exec(html)) !== null && out.length < MAX_IMAGES) {
    const attrs = attrsOf(match[0])
    const alt = attrs.get('alt') ?? ''
    const width = Number.parseInt(attrs.get('original-image-width') ?? attrs.get('width') ?? '', 10)
    const height = Number.parseInt(attrs.get('original-image-height') ?? attrs.get('height') ?? '', 10)
    if (Number.isFinite(width) && width > 0 && width < MIN_IMAGE_SIDE) continue
    if (Number.isFinite(height) && height > 0 && height < MIN_IMAGE_SIDE) continue

    let raw = imageFromHref(parentAnchorHref(html, match.index ?? 0))
    if (raw === '') {
      raw = attrs.get('data-src')
        ?? attrs.get('data-original')
        ?? attrs.get('data-actualsrc')
        ?? attrs.get('data-lazy-src')
        ?? attrs.get('data-echo')
        ?? ''
    }
    if (raw === '') {
      const srcset = attrs.get('srcset') ?? ''
      if (srcset !== '') raw = largestFromSrcset(srcset)
    }
    if (raw === '') raw = attrs.get('src') ?? ''
    if (raw === '' || NOISE_IMAGE.test(raw) || NOISE_IMAGE.test(alt)) continue

    let absolute: string
    try {
      absolute = new URL(raw, baseUrl === '' ? undefined : baseUrl).href
    } catch {
      continue
    }
    if (!/^https?:/i.test(absolute)) continue
    if (/\.svg(?:[?#]|$)/i.test(absolute)) continue
    if (seen.has(absolute)) continue
    seen.add(absolute)
    out.push(absolute)
  }

  return out
}

/**
 * 从 style 属性和 <style> 块里抽背景图。
 *
 * 营销页的主视觉大量用 background-image 而不是 <img>，只扫 <img> 会整页没有图。
 * 字体文件也写成 url()，先滤后缀；data: 内联图和追踪像素一并丢掉。
 * 每个元素/样式表按出现顺序取，最多 MAX_CSS_IMAGES 张 —— 装饰图太容易刷屏。
 */
function styleImages(html: string, baseUrl: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()

  const add = (raw: string): void => {
    if (out.length >= MAX_CSS_IMAGES) return
    const value = raw.trim()
    if (value === '' || value.startsWith('data:')) return
    if (FONT_EXT.test(value) || /\.svg(?:[?#]|$)/i.test(value)) return
    if (CSS_NOISE.test(value)) return
    let absolute: string
    try {
      absolute = new URL(value, baseUrl === '' ? undefined : baseUrl).href
    } catch {
      return
    }
    if (!/^https?:/i.test(absolute) || seen.has(absolute)) return
    seen.add(absolute)
    out.push(absolute)
  }

  // style 属性的引号里可能还套着 url('...')，所以要按外层引号成对取，不能 [^"']*
  for (const tag of html.matchAll(/<[^>]+\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>/gi)) {
    for (const url of (tag[1] ?? tag[2] ?? '').matchAll(CSS_URL)) add(url[1] ?? '')
  }
  for (const block of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    for (const url of block[1].matchAll(CSS_URL)) add(url[1] ?? '')
  }
  return out
}

/**
 * 从 head 的元数据里取图片地址。
 *
 * 纯 JS 渲染的站点（官网首页、SPA）服务端 HTML 的 body 里往往一个 <img> 都没有，
 * 图片全是客户端生成的。但分享卡片和站点图标一般还写在 head 里 —— 这是这类页面
 * 唯一稳定存在的图片线索。
 *
 * 有意不过 NOISE_IMAGE：那条正则里有 logo，而 logo 正是这里想要的东西。head 里的
 * 地址是站点自己声明的，可信度比正文里随手写的 class/alt 高。
 */
function metaImages(html: string, baseUrl: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()

  const add = (raw: string): void => {
    if (out.length >= MAX_IMAGES) return
    const trimmed = raw.trim()
    if (trimmed === '') return
    let absolute: string
    try {
      absolute = new URL(trimmed, baseUrl === '' ? undefined : baseUrl).href
    } catch {
      return
    }
    if (!/^https?:/i.test(absolute)) return
    if (/\.svg(?:[?#]|$)/i.test(absolute)) return
    if (seen.has(absolute)) return
    seen.add(absolute)
    out.push(absolute)
  }

  // 顺序按信息量排：分享主图 > 站点图标（apple-touch-icon 通常 180×180，比 16×16 有用）
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = attrsOf(tag[0])
    const key = (attrs.get('property') ?? attrs.get('name') ?? '').toLowerCase()
    if (META_IMAGE_KEYS.has(key)) add(attrs.get('content') ?? '')
  }
  for (const tag of html.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = attrsOf(tag[0])
    const rel = (attrs.get('rel') ?? '').toLowerCase().trim()
    if (ICON_RELS.has(rel)) add(attrs.get('href') ?? '')
  }

  return out
}

/** 正文图在前、head 兜底在后，总数封顶；同一地址只留第一条。 */
function mergeImages(first: readonly string[], second: readonly string[]): string[] {
  const merged: string[] = []
  const seen = new Set<string>()
  for (const src of [...first, ...second]) {
    if (seen.has(src)) continue
    seen.add(src)
    merged.push(src)
    if (merged.length >= MAX_IMAGES) break
  }
  return merged
}

/** 页面级元数据：发布/更新时间、作者、规范地址。取不到就是空串。 */
export interface PageMeta {
  published: string
  author: string
  canonical: string
}

/** 在 meta 标签里按 key 找 content，property / name / itemprop 都认。 */
function metaContent(html: string, keys: readonly string[]): string {
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = attrsOf(tag[0])
    const key = (attrs.get('property') ?? attrs.get('name') ?? attrs.get('itemprop') ?? '').toLowerCase()
    if (!keys.includes(key)) continue
    const value = (attrs.get('content') ?? '').trim()
    if (value !== '') return value
  }
  return ''
}

function pageMeta(html: string): PageMeta {
  let canonical = ''
  for (const tag of html.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = attrsOf(tag[0])
    if (!(attrs.get('rel') ?? '').toLowerCase().includes('canonical')) continue
    const href = (attrs.get('href') ?? '').trim()
    if (href !== '') {
      canonical = href
      break
    }
  }
  const time = firstMatch(html, /<time\b[^>]*datetime=["']([^"']+)["']/i)
  return {
    published: metaContent(html, [
      'article:published_time',
      'datepublished',
      'date',
      'pubdate',
      'publishdate',
    ]) || time,
    author: metaContent(html, ['author', 'article:author', 'og:article:author']),
    canonical,
  }
}

export interface ExtractResult {
  title: string
  text: string
  /** 图片直链：正文配图在前，CSS 背景图居中，head 里的分享图/站点图标兜底 */
  images: string[]
  /** 发布/更新时间、作者、规范地址，供模型判断时效与来源 */
  meta: PageMeta
}

/** 从整页 HTML 里取标题、正文与图片直链。baseUrl 用来把相对地址补全。 */
export function extractHtml(html: string, baseUrl = ''): ExtractResult {
  const title = firstMatch(html, /<title\b[^>]*>([\s\S]*?)<\/title>/i)
    || firstMatch(html, /<meta\b[^>]*property=["']og:title["'][^>]*content=["']([\s\S]*?)["']/i)

  const bodyOnly = /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html
  const root = pickRoot(bodyOnly)
  // 顺序有讲究：先删链接墙（否则表格化的导航会被当成正文），再压表格，
  // 再把 pre 抠出来保护缩进，最后才交给 breakBlocks / tidy。
  const cleaned = dropLinkWalls(dropNoiseBlocks(root))
  const { text: guarded, blocks: preBlocks } = protectPre(formatTables(cleaned))
  const text = restorePre(decodeEntities(tidy(breakBlocks(guarded))), preBlocks)
  // 正文图靠 dropNoiseBlocks 去噪（nav 整块删，logo 一并没了），head 元数据再兜一层：
  // SPA 的 body 里常常一张 <img> 都没有，但 og:image / 站点图标还在。
  const images = mergeImages(
    mergeImages(extractImages(dropNoiseBlocks(root), baseUrl), styleImages(html, baseUrl)),
    metaImages(html, baseUrl),
  )

  return { title, text, images, meta: pageMeta(html) }
}

/** 非 HTML 的纯文本（text/plain、json、markdown）只需要统一空白的收尾。 */
export function extractPlain(text: string): ExtractResult {
  return { title: '', text: tidy(text), images: [], meta: { published: '', author: '', canonical: '' } }
}
