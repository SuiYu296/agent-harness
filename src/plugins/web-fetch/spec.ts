/**
 * web-fetch / web-search 共用的抓取链路回归。
 *
 * 用 node:test，跑源码（Node 24 能直接执行 .ts），不依赖 dist ——
 * `npm test` 在改完代码后立刻就能验证，不需要先 build。
 *
 * 覆盖的都是「改过之后容易悄悄退化」的点：缓存与 max_chars 的配合、
 * 字节上限、字符集嗅探、正文抽取的表格与缩进、重定向的跨段判定。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import { fetchPage, isPrivateHost, redirectRisk } from './client.ts'
import { extractHtml } from './extract.ts'

/** 起一个只回固定内容的本地服务，返回地址和命中计数。 */
async function serve(
  payload: Buffer | string,
  headers: Record<string, string>,
): Promise<{ url: string; hits: () => number; close: () => void }> {
  let count = 0
  const server: Server = createServer((_req, res) => {
    count += 1
    res.writeHead(200, headers)
    res.end(payload)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0
  return {
    url: `http://127.0.0.1:${port}/`,
    hits: () => count,
    close: () => server.close(),
  }
}

/** 不设 content-length 的大响应：HTTP/1.1 自动走 chunked，专门用来验证字节上限。 */
async function serveChunked(bytes: number): Promise<{ url: string; close: () => void }> {
  const server: Server = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
    const chunk = 'x'.repeat(64 * 1024)
    let sent = 0
    const push = (): void => {
      while (sent < bytes) {
        sent += chunk.length
        if (!res.write(chunk)) {
          res.once('drain', push)
          return
        }
      }
      res.end()
    }
    push()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0
  return { url: `http://127.0.0.1:${port}/`, close: () => server.close() }
}

const ARTICLE = '<html><head><meta charset="utf-8"></head><body><main><p>' + '正文句子。'.repeat(400) + '</p></main></body></html>'

test('缓存按 max_chars 重新截断：先 500 再 20000 能拿到全文，且只请求一次', async () => {
  const site = await serve(ARTICLE, { 'content-type': 'text/html; charset=utf-8' })
  try {
    const short = await fetchPage({ url: site.url, maxChars: 500 }, {}, undefined)
    const full = await fetchPage({ url: site.url, maxChars: 20000 }, {}, undefined)
    const shortAgain = await fetchPage({ url: site.url, maxChars: 500 }, {}, undefined)

    assert.equal(short.truncated, true)
    assert.ok(short.text.length <= 600, `短版应接近 500 字，实际 ${short.text.length}`)
    assert.equal(full.truncated, false)
    assert.ok(full.text.length > 1500, `要 20000 字时应拿到全文，实际 ${full.text.length}`)
    assert.equal(shortAgain.truncated, true)
    assert.ok(shortAgain.text.length <= 600)
    assert.equal(site.hits(), 1, '三次调用只应下载一次')
  } finally {
    site.close()
  }
})

test('cacheTtlMs=0 关闭缓存', async () => {
  const site = await serve(ARTICLE, { 'content-type': 'text/html; charset=utf-8' })
  try {
    await fetchPage({ url: site.url, maxChars: 500 }, { cacheTtlMs: 0 }, undefined)
    await fetchPage({ url: site.url, maxChars: 500 }, { cacheTtlMs: 0 }, undefined)
    assert.equal(site.hits(), 2)
  } finally {
    site.close()
  }
})

test('分块传输的大响应按实际字节截断，不信 content-length', async () => {
  const site = await serveChunked(6 * 1024 * 1024)
  try {
    await assert.rejects(
      fetchPage({ url: site.url }, {}, undefined),
      /超过 4MB 上限|页面太大/,
    )
  } finally {
    site.close()
  }
})

test('GBK 页面按 meta 声明解码，不再整页乱码', async () => {
  const gbk = Buffer.from([0xd6, 0xd0, 0xce, 0xc4, 0xb2, 0xe2, 0xca, 0xd4]) // 「中文测试」
  const payload = Buffer.concat([
    Buffer.from('<html><head><meta charset="gbk"></head><body><main><p>', 'latin1'),
    Buffer.concat(Array.from({ length: 100 }, () => gbk)),
    Buffer.from('</p></main></body></html>', 'latin1'),
  ])
  const site = await serve(payload, { 'content-type': 'text/html' })
  try {
    const page = await fetchPage({ url: site.url }, {}, undefined)
    assert.ok(page.text.includes('中文测试'), `解码结果不对：${page.text.slice(0, 20)}`)
  } finally {
    site.close()
  }
})

test('表格按行压成「单元格 | 单元格」', () => {
  const html =
    '<html><body><main><p>' + '正文内容。'.repeat(80) +
    '</p><table><tr><th>姓名</th><th>分数</th><th>城市</th></tr>' +
    '<tr><td>张三</td><td>95</td><td>北京</td></tr></table></main></body></html>'
  const text = extractHtml(html, 'https://x/').text
  assert.ok(text.includes('姓名 | 分数 | 城市'), text)
  assert.ok(text.includes('张三 | 95 | 北京'), text)
})

test('<pre> 内容保留缩进', () => {
  const code = 'def f(a):\n    if a:\n        return a\n    return 0'
  const html =
    '<html><body><main><p>' + '正文内容。'.repeat(80) +
    '</p><pre><code>' + code + '</code></pre></main></body></html>'
  const text = extractHtml(html, 'https://x/').text
  assert.ok(text.includes('    if a:'), text)
  assert.ok(text.includes('        return a'), text)
})

test('连续短链接整块删除，长标题的参考列表保留', () => {
  const pad = '正文内容。'.repeat(80)
  const nav = Array.from({ length: 5 }, (_, i) => `<a href="/p${i}">推荐${i}</a>`).join(' ')
  const refs = Array.from(
    { length: 5 },
    (_, i) => `<a href="/r${i}">这是第 ${i} 篇参考文献的完整标题，篇幅较长，不像导航</a>`,
  ).join(' ')

  const navText = extractHtml(`<html><body><main><p>${pad}</p><div>${nav}</div></main></body></html>`, 'https://x/').text
  const refText = extractHtml(`<html><body><main><p>${pad}</p><div>${refs}</div></main></body></html>`, 'https://x/').text

  assert.ok(!navText.includes('推荐0'), '导航式链接墙应被删除')
  assert.ok(refText.includes('这是第 0 篇'), '长标题参考列表不应被删除')
})

test('重定向只拦「公网 -> 内网」与非 http(s)', () => {
  const url = (value: string): URL => new URL(value)
  assert.notEqual(redirectRisk(url('https://example.com/a'), url('http://127.0.0.1/')), undefined)
  assert.notEqual(redirectRisk(url('https://example.com/a'), url('http://169.254.169.254/latest/meta-data')), undefined)
  assert.notEqual(redirectRisk(url('https://example.com/a'), url('http://192.168.1.1/')), undefined)
  assert.notEqual(redirectRisk(url('https://example.com/a'), url('ftp://example.com/b')), undefined)
  assert.equal(redirectRisk(url('https://example.com/a'), url('https://cdn.example.com/b')), undefined)
  // 用户自己写的内网地址，跳到内网也放行
  assert.equal(redirectRisk(url('http://127.0.0.1:1/'), url('http://127.0.0.1:2/')), undefined)
})

test('isPrivateHost 认内网字面量', () => {
  for (const host of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.0.1', '169.254.169.254', 'localhost', '[::1]', 'fc00::1', 'fe80::1']) {
    assert.equal(isPrivateHost(host), true, host)
  }
  for (const host of ['8.8.8.8', '172.32.0.1', 'example.com']) {
    assert.equal(isPrivateHost(host), false, host)
  }
})
