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
  const main = /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(html)?.[1]
  if (main === undefined) return html
  const candidate = tidy(breakBlocks(dropNoiseBlocks(main)))
  return candidate.length >= 300 ? main : html
}

export interface ExtractResult {
  title: string
  text: string
}

/** 从整页 HTML 里取标题与正文。 */
export function extractHtml(html: string): ExtractResult {
  const title = firstMatch(html, /<title\b[^>]*>([\s\S]*?)<\/title>/i)
    || firstMatch(html, /<meta\b[^>]*property=["']og:title["'][^>]*content=["']([\s\S]*?)["']/i)

  const bodyOnly = /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html
  const text = decodeEntities(tidy(breakBlocks(dropNoiseBlocks(pickRoot(bodyOnly)))))

  return { title, text }
}

/** 非 HTML 的纯文本（text/plain、json、markdown）只需要统一空白的收尾。 */
export function extractPlain(text: string): ExtractResult {
  return { title: '', text: tidy(text) }
}
