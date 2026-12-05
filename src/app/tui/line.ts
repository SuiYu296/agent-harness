/**
 * line.ts —— 自己实现的单行输入
 *
 * 为什么不用 node:readline：
 *   1. 它自己管 raw 模式。我们为了忙时能收 Esc/Ctrl+C 也去 setRawMode，
 *      两边抢同一个终端状态，一旦谁把它退回 cooked，方向键就变成 `^[[D`
 *      字面量、字符也不再落在光标处。
 *   2. 忙时 rl.pause() 只是暂停流；我们为了收按键再 resume，readline 会跟着
 *      一起醒过来，把你打的字回显到正在输出的正文里，回车还会再发一条消息。
 *   3. 它的 Ctrl+C 默认走 close()，接口上没有 SIGINT 监听就顺手把进程关了。
 *
 * 所以这里只做三件事：自己读字节、自己算宽度（汉字算 2 列）、自己摆光标。
 * 忙时一个字符都不回显，只认 Esc / Ctrl+C。
 */

/** 一个码点占几列：组合符 0，CJK/全角/emoji 2，其余 1。 */
export function codePointWidth(cp: number): number {
  if (cp === 0) return 0
  if (cp < 32 || (cp >= 0x7f && cp < 0xa0)) return 0
  if (cp >= 0x0300 && cp <= 0x036f) return 0

  const wide: readonly (readonly [number, number])[] = [
    [0x1100, 0x115f],
    [0x2e80, 0x303e],
    [0x3041, 0x33ff],
    [0x3400, 0x4dbf],
    [0x4e00, 0x9fff],
    [0xa000, 0xa4cf],
    [0xa960, 0xa97f],
    [0xac00, 0xd7a3],
    [0xf900, 0xfaff],
    [0xfe10, 0xfe19],
    [0xfe30, 0xfe6f],
    [0xff00, 0xff60],
    [0xffe0, 0xffe6],
    [0x1f300, 0x1f64f],
    [0x1f900, 0x1f9ff],
    [0x20000, 0x2fffd],
    [0x30000, 0x3fffd],
  ]
  for (const [from, to] of wide) {
    if (cp >= from && cp <= to) return 2
  }
  return 1
}

/** 一段字符串占几列。 */
export function displayWidth(text: string): number {
  let width = 0
  for (const char of text) {
    const cp = char.codePointAt(0)
    if (cp !== undefined) width += codePointWidth(cp)
  }
  return width
}

export interface LineEditorOptions {
  /** 已经上色的提示符，直接写进终端 */
  promptText: string
  /** 提示符的显示宽度（不含 ANSI），用于摆光标 */
  promptWidth: number
  /** 回车提交；忙时不会触发 */
  onSubmit(line: string): void
  /** Esc 或 Ctrl+C */
  onInterrupt(): void
  /** 空行按 Ctrl+D */
  onExit(): void
}

export interface LineEditor {
  /** 重画提示符（打印完输出之后调用） */
  prompt(): void
  /** 忙时只收 Esc/Ctrl+C，其余按键吞掉，且不回显 */
  setBusy(busy: boolean): void
  /** 擦掉当前输入行（开始流式输出前调用） */
  clear(): void
  close(): void
}

const KEY = {
  ctrlA: 0x01,
  ctrlB: 0x02,
  ctrlC: 0x03,
  ctrlD: 0x04,
  ctrlE: 0x05,
  ctrlF: 0x06,
  ctrlK: 0x0b,
  ctrlU: 0x15,
  ctrlW: 0x17,
  backspace: 0x7f,
  newline: 0x0a,
  carriage: 0x0d,
} as const

/**
 * bracketed paste 的起止标记（不含前导 ESC）。
 *
 * 不开这个模式，终端粘贴时把整段文字原样送进来，里面的换行和「用户按了回车」
 * 长得一模一样 —— 一段多行提示词只会发出第一行，后面全部丢掉。
 * 开启后终端会用 ESC[200~ … ESC[201~ 把粘贴内容包起来，这段区间里的换行
 * 就可以当普通文本处理了。老终端不认这个序列，只是不生效，不影响正常输入。
 */
const PASTE_START = '[200~'
const PASTE_END = '[201~'
const PASTE_ON = '\x1b[?2004h'
const PASTE_OFF = '\x1b[?2004l'

export function createLineEditor(options: LineEditorOptions): LineEditor {
  const stdin = process.stdin
  const stdout = process.stdout
  // 管道输入（printf ... | ./dsh）没有光标也没有 raw 模式，走另一条分支：
  // 只按 \n 切行交给上层，不渲染、不回显、不碰终端状态。
  const interactive = stdin.isTTY === true

  let chars: string[] = []
  let cursor = 0
  /** 本批数据里改过缓冲，等这一批处理完统一重绘（粘贴时不至于一个字一次） */
  let pending = false
  let busy = false
  let closed = false
  /** 单独一个 ESC 要和方向键（ESC [ ...）区分，先挂 30ms 看有没有后续 */
  let escTimer: NodeJS.Timeout | undefined

  const columns = (): number => (stdout.columns === undefined || stdout.columns <= 0 ? 80 : stdout.columns)

  /**
   * 上一次渲染把光标留在了第几行（从这一行的首行算起）。
   * 输入超过一屏宽会折行，重绘时只清当前行是不够的，会叠出一串旧内容，
   * 所以每次重绘都先退回首行、再「清到屏幕底部」。
   */
  let leftRow = 0
  let rendered = false

  /** 把上一次渲染的整块擦掉，并把光标放回它的首行行首。 */
  const erase = (): void => {
    if (!rendered) return
    let out = '\r'
    if (leftRow > 0) out += `\x1b[${leftRow}A`
    out += '\x1b[0J'
    stdout.write(out)
    rendered = false
    leftRow = 0
  }

  /** 按终端宽度把内容切成视觉行，第一行带提示符宽度。 */
  const buildRows = (cols: number): { start: number; end: number; width: number }[] => {
    const rows: { start: number; end: number; width: number }[] = []
    let start = 0
    let width = options.promptWidth
    for (let i = 0; i < chars.length; i++) {
      const w = codePointWidth(chars[i].codePointAt(0) ?? 32)
      // 放不下就折行；i > start 保证「单字符比整行还宽」时不会原地打转
      if (width + w > cols && i > start) {
        rows.push({ start, end: i, width })
        start = i
        width = 0
      }
      width += w
    }
    rows.push({ start, end: chars.length, width })
    return rows
  }

  const render = (): void => {
    if (busy || !interactive) return
    const cols = columns()
    const rows = buildRows(cols)

    // 光标落在第几个视觉行
    let cursorRow = 0
    for (let r = 0; r < rows.length; r++) {
      if (cursor >= rows[r].start) cursorRow = r
    }

    // 输入框最多占「屏幕高度减两行」：超了就开窗，只画光标附近的一段。
    // 这是残影的根因所在 —— 整段几千字折成几十行后超出屏幕，erase 的
    // 相对上移退不回已经滚出去的行，每重绘一次就叠一份旧内容上去。
    const maxRows = Math.max(2, (stdout.rows ?? 24) - 2)
    const windowTop =
      rows.length > maxRows
        ? Math.min(Math.max(0, cursorRow - maxRows + 1), rows.length - maxRows)
        : 0
    const visible = rows.slice(windowTop, windowTop + maxRows)

    erase()
    let out = ''
    for (let i = 0; i < visible.length; i++) {
      const row = visible[i]
      if (i > 0) out += '\r\n'
      // 头部被窗口截掉时不画提示符，免得让人以为这就是内容的第一行
      if (windowTop === 0 && i === 0) out += options.promptText
      out += chars.slice(row.start, row.end).join('')
    }
    const back = windowTop + visible.length - 1 - cursorRow
    if (back > 0) out += `\x1b[${back}A`
    out += '\r'
    const offset = cursorRow === 0 ? options.promptWidth : 0
    const col = (offset + displayWidth(chars.slice(rows[cursorRow].start, cursor).join(''))) % cols
    if (col > 0) out += `\x1b[${col}C`
    stdout.write(out)
    rendered = true
    leftRow = visible.length - 1
  }

  const reset = (): void => {
    chars = []
    cursor = 0
  }

  const insert = (text: string): void => {
    if (text === '') return
    const incoming = Array.from(text)
    chars = [...chars.slice(0, cursor), ...incoming, ...chars.slice(cursor)]
    cursor += incoming.length
    pending = true
  }

  const submit = (): void => {
    const line = chars.join('')
    if (interactive) {
      // 先把光标挪到行尾再换行：折行时停在半路的话，回车会把这一行从中间劈开
      cursor = chars.length
      render()
      stdout.write('\n')
      rendered = false
      leftRow = 0
    }
    reset()
    if (busy) return
    options.onSubmit(line)
  }

  const moveTo = (next: number): void => {
    const clamped = Math.max(0, Math.min(chars.length, next))
    if (clamped === cursor) return
    cursor = clamped
    render()
  }

  const deleteBackward = (): void => {
    if (cursor === 0) return
    chars = [...chars.slice(0, cursor - 1), ...chars.slice(cursor)]
    cursor -= 1
    render()
  }

  const deleteForward = (): void => {
    if (cursor >= chars.length) return
    chars = [...chars.slice(0, cursor), ...chars.slice(cursor + 1)]
    render()
  }

  const deleteWordBackward = (): void => {
    let at = cursor
    while (at > 0 && chars[at - 1] === ' ') at -= 1
    while (at > 0 && chars[at - 1] !== ' ') at -= 1
    chars = [...chars.slice(0, at), ...chars.slice(cursor)]
    cursor = at
    render()
  }

  const handleEscape = (seq: string): void => {
    switch (seq) {
      case '[D':
        moveTo(cursor - 1)
        return
      case '[C':
        moveTo(cursor + 1)
        return
      case '[A':
      case '[B':
        // 不做历史：这个 TUI 的上下文由会话本身保存，翻旧输入意义不大
        return
      case '[H':
      case '[1~':
      case '[7~':
        moveTo(0)
        return
      case '[F':
      case '[4~':
      case '[8~':
        moveTo(chars.length)
        return
      case '[3~':
        deleteForward()
        return
      default:
        // 单独的 ESC（含鼠标/粘贴等不认识的序列）
        if (seq === '') options.onInterrupt()
    }
  }

  const handleControl = (byte: number): boolean => {
    switch (byte) {
      case KEY.ctrlC:
        options.onInterrupt()
        return true
      case KEY.ctrlD:
        if (chars.length === 0) options.onExit()
        else deleteForward()
        return true
      case KEY.ctrlA:
        moveTo(0)
        return true
      case KEY.ctrlE:
        moveTo(chars.length)
        return true
      case KEY.ctrlB:
        moveTo(cursor - 1)
        return true
      case KEY.ctrlF:
        moveTo(cursor + 1)
        return true
      case KEY.ctrlU:
        chars = chars.slice(cursor)
        cursor = 0
        render()
        return true
      case KEY.ctrlK:
        chars = chars.slice(0, cursor)
        render()
        return true
      case KEY.ctrlW:
        deleteWordBackward()
        return true
      case KEY.backspace:
      case 0x08:
        deleteBackward()
        return true
      case KEY.carriage:
      case KEY.newline:
        submit()
        return true
      default:
        return false
    }
  }

  let pipeBuffer = ''
  /** 正在接收一段粘贴内容（位于 ESC[200~ 与 ESC[201~ 之间） */
  let pasting = false
  /** 本批 data 判定为整段粘贴（终端不支持 bracketed paste 时的兜底） */
  let pasteChunk = false

  const onData = (chunk: string | Buffer): void => {
    if (closed) return
    if (escTimer !== undefined) {
      clearTimeout(escTimer)
      escTimer = undefined
    }

    const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8')
    if (!interactive) {
      pipeBuffer += text
      let at = pipeBuffer.indexOf('\n')
      while (at !== -1) {
        const line = pipeBuffer.slice(0, at).replace(/\r$/, '')
        pipeBuffer = pipeBuffer.slice(at + 1)
        options.onSubmit(line)
        at = pipeBuffer.indexOf('\n')
      }
      return
    }
    let index = 0
    // 兜底：终端不发 ESC[200~（PuTTY、部分 SSH 客户端）时，一段粘贴会作为
    // 一个 data 事件整块进来，特征是「长 + 带换行」。这里整批按粘贴处理，
    // 否则后面的换行会被当成回车，只发出第一行、其余全被 busy 丢掉。
    pasteChunk = text.length >= 200 && /[\r\n]/.test(text)
    while (index < text.length) {
      const char = text[index]
      const code = char.charCodeAt(0)

      if (char === '\x1b') {
        // 取到下一个字母为止：ESC [ 3 ~ / ESC [ 1 ; 5 D 这类
        const rest = text.slice(index + 1)
        const match = /^\[[0-9;?]*[A-Za-z~]/.exec(rest)
        if (match !== null) {
          index += 1 + match[0].length
          // 粘贴起止标记先认：这两个不是按键，是终端给内容打的括号
          if (match[0] === PASTE_START) {
            pasting = true
            continue
          }
          if (match[0] === PASTE_END) {
            pasting = false
            continue
          }
          if (!busy) handleEscape(match[0])
          continue
        }
        if (rest.length === 0) {
          // 可能是单独按了 Esc，等一小会儿确认没有后续字节
          escTimer = setTimeout(() => {
            escTimer = undefined
            options.onInterrupt()
          }, 30)
          index += 1
          continue
        }
        index += 1
        if (!busy) handleEscape('')
        continue
      }

      if (pending) {
        pending = false
        render()
      }

      if (code < 32 || code === 0x7f || code === 0x08) {
        index += 1
        // 粘贴内容里的换行与制表：单行编辑器装不下，压成空格接着输入。
        // 这里绝不能走 submit —— 走了就等于「粘贴只进第一行」。
        if ((pasting || pasteChunk) && (code === KEY.carriage || code === KEY.newline || code === 0x09)) {
          if (!busy) insert(' ')
          continue
        }
        // 忙时只放行 Ctrl+C（Esc 已在上面处理），别的控制键一概不动
        if (busy) {
          if (code === KEY.ctrlC) options.onInterrupt()
          continue
        }
        handleControl(code)
        continue
      }

      // 普通字符（含中文、emoji）；忙时不回显、不入缓冲
      if (busy) {
        const skip = (text.codePointAt(index) ?? code) > 0xffff ? 2 : 1
        index += skip
        continue
      }
      // 连续可打印字符攒成一段再插，粘贴 800 字也只重绘一次
      let run = ''
      while (index < text.length) {
        const at = text.codePointAt(index) ?? 0
        const size = at > 0xffff ? 2 : 1
        const char = text.slice(index, index + size)
        if (char === '\x1b' || at < 32 || at === 0x7f || at === 0x08) break
        run += char
        index += size
      }
      if (run !== '') insert(run)
    }
    pasteChunk = false
    // 这一批最后一个字符也要画出来，否则要等下一次按键才显示
    if (pending) {
      pending = false
      render()
    }
  }

  const onResize = (): void => {
    if (!busy) render()
  }

  if (interactive) {
    stdin.setRawMode(true)
    stdout.write(PASTE_ON)
  }
  stdin.resume()
  stdin.setEncoding('utf8')
  stdin.on('data', onData)
  stdout.on('resize', onResize)

  return {
    prompt(): void {
      if (closed) return
      // 提示符前先确保在新行：上一段输出不一定以换行收尾
      if (!busy) render()
    },
    setBusy(next: boolean): void {
      if (closed) return
      if (next === busy) return
      busy = next
      if (busy) {
        // 开始输出前把输入行整块擦掉，别让流式文字接在提示符后面
        if (interactive) erase()
      } else {
        render()
      }
    },
    clear(): void {
      if (!busy && interactive) erase()
    },
    close(): void {
      if (closed) return
      closed = true
      if (escTimer !== undefined) clearTimeout(escTimer)
      stdin.off('data', onData)
      stdout.off('resize', onResize)
      if (interactive) {
        stdout.write(PASTE_OFF)
        stdin.setRawMode(false)
      }
      stdin.pause()
    },
  }
}
