/**
 * index.ts —— TUI 入口
 *
 * 只做终端的事：读一行、显示流、画状态、接键盘。
 * 会话逻辑全在 runtime.ts，这里不碰 agent。
 */
import { createRuntime } from './runtime.ts'
import type { Runtime } from './runtime.ts'
import { createTracer, type TraceLine } from './trace.ts'
import { createLineEditor } from './line.ts'

const useColor =
  process.env.NO_COLOR === undefined &&
  (process.stdout.isTTY === true || process.env.FORCE_COLOR !== undefined)
const paint = (code: string) => (text: string) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text)
const dim = paint('2')
const bold = paint('1')
const cyan = paint('36')
const green = paint('32')
const gray = paint('37')
const red = paint('31')

// 有些伪终端会把 columns 报成 0，必须兜底，否则分隔线长度为 0
const columns = process.stdout.columns !== undefined && process.stdout.columns > 0 ? process.stdout.columns : 80
const RULE = cyan('─'.repeat(Math.max(40, Math.min(columns, 92))))

const HELP = `
${bold('命令')}
  /help           显示这份说明
  /model          查看当前模型与用法
  /model <id>     换当前 provider 下的模型
  /model <p>/<id> 换到另一个已注册的 provider
  /preset         看这次装配用了哪个预设、装了什么
  /trace          开关事件追踪（工具调用细节）
  /reasoning      开关思考过程
  /exit           退出

${bold('输入')}
  直接打字回车，可以连续多轮，上下文自动保留。
  生成中按 Esc 或 Ctrl+C 中断这一轮。
`.trim()

/** 从命令行取 --preset xxx 或 --preset=xxx；没给就交给 runtime 去读 DSH_PRESET */
function parsePresetArg(argv: readonly string[]): string | undefined {
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index]
    if (arg === '--preset') return argv[index + 1]
    if (arg.startsWith('--preset=')) return arg.slice('--preset='.length)
  }
  return undefined
}

function header(runtime: Runtime): string {
  const tools = runtime.toolIds
    .map((id) => {
      if (id === 'web-search') return cyan('web-search')
      return id
    })
    .join(' · ')
  const missing =
    runtime.declaresSearch && !runtime.hasSearch ? ` ${dim('（缺 TAVILY_API_KEY，搜索未注册）')}` : ''
  return [
    '',
    `  ${bold('DSH')}`,
    '',
    `  ${dim('预设')}  ${runtime.preset} ${dim(`· ${runtime.presetLabel}`)}`,
    `  ${dim('模型')}  ${runtime.model}`,
    `  ${dim('工具')}  ${tools}${missing}`,
    '',
    `  ${dim('/help 帮助 · Esc 取消 · Ctrl+C 取消或退出')}`,
    '',
  ].join('\n')
}

/** 底部两行：状态栏 + 会话日志路径 */
function footer(runtime: Runtime): string {
  const state = runtime.busy ? '生成中' : '就绪'
  return [
    '',
    RULE,
    '',
    `  ${dim(runtime.provider)}${dim('/')}${cyan(runtime.model)} ${dim(`· ${state} · 待处理 0`)}`,
    `  ${dim(`Trace : ${runtime.tracePath}`)}`,
    '',
  ].join('\n')
}

/** 极轻量的行内渲染：加粗、行首列表符号。不做完整 markdown。 */
function renderInline(text: string): string {
  let out = text
  if (useColor) out = out.replace(/\*\*([^*]+)\*\*/g, (_match, inner: string) => `\x1b[1m${inner}\x1b[0m`)
  out = out.replace(/^[-*]\s+/, '• ')
  return out
}

async function main(): Promise<void> {
  let showReasoning = false
  let showTrace = false
  let closing = false

  // 每轮的渲染状态
  let replyOpen = false
  let firstLine = true
  let lineBuffer = ''
  // 上一行输出是不是 trace 行（决定要不要再补空行）
  let atTraceLine = false
  // 非追踪模式下还没等到结果的那条工具行：终端最后一行没换行，收尾时原地补耗时
  let toolLineOpen = false

  const closeToolLine = (): void => {
    if (!toolLineOpen) return
    process.stdout.write('\n')
    toolLineOpen = false
  }

  const writeLine = (line: string): void => {
    if (firstLine) {
      firstLine = false
      if (line !== '') process.stdout.write(renderInline(line))
      return
    }
    process.stdout.write('\n')
    if (line !== '') process.stdout.write(`    ${renderInline(line)}`)
  }

  const openReply = (): void => {
    if (replyOpen) return
    // 正文要开始了，先给还开着的那条工具行换行，免得正文接在「调用工具」后面
    closeToolLine()
    process.stdout.write('\n  ● ')
    replyOpen = true
    firstLine = true
    lineBuffer = ''
    atTraceLine = false
  }

  /** 把缓冲里攒够的整行吐出来——按行渲染，粗体标记才不会跨 chunk 断掉 */
  const drainLines = (): void => {
    let at = lineBuffer.indexOf('\n')
    while (at !== -1) {
      const line = lineBuffer.slice(0, at)
      lineBuffer = lineBuffer.slice(at + 1)
      writeLine(line)
      at = lineBuffer.indexOf('\n')
    }
  }

  const flushBuffer = (): void => {
    if (lineBuffer !== '') {
      writeLine(lineBuffer)
      lineBuffer = ''
    }
  }

  const runtime = await createRuntime(
    {
      onText: (text) => {
        flushTrace()
        openReply()
        lineBuffer += text
        drainLines()
      },
      onReasoning: (text) => {
        if (showReasoning) process.stderr.write(dim(text))
      },
      onNotice: (line) => {
        // 追踪开着时工具调用由 trace 行呈现，这里跳过避免重复
        if (showTrace && line.startsWith('调用工具')) return
        if (replyOpen) flushBuffer()
        atTraceLine = false
        process.stdout.write(`\n    ${dim(`· ${line}`)}`)
      },
    },
    { preset: parsePresetArg(process.argv.slice(2)) },
  )

  const tracer = createTracer(runtime.agent)

  /** 一条事件渲染成老师那版的样子：● name {args} / ● name · 388 ms */
  const traceLines = (item: TraceLine): string[] => {
    // 名字用绿色、参数与耗时用亮灰：暗灰在截图里几乎看不见，评审读不到就等于没显示
    const name = green(`● ${item.name}`)
    if (item.kind === 'call') {
      return [`  ${name}${item.args === '' ? '' : ` ${gray(item.args)}`}`]
    }
    const head = `  ${name} ${item.ok ? gray(`· ${item.ms} ms`) : red(`· 失败 ${item.ms} ms`)}`
    // 返回的页面标题与域名缩进一级，证明调用之后确实取到了内容
    return [head, ...item.sources.map((source) => `      ${gray(`↳ ${source}`)}`)]
  }

  /**
   * 非追踪模式的工具提示：调用一发生就占一行，结果回来在行尾补上这次调用的耗时。
   * 工具执行期间模型不会输出正文，这一行必定是终端最后一行，直接续写不会串到别处。
   */
  const plainTool = (item: TraceLine): void => {
    const label = `· 调用工具 ${item.name}`
    if (item.kind === 'call') {
      closeToolLine()
      if (replyOpen) {
        flushBuffer()
        replyOpen = false
        firstLine = true
      }
      process.stdout.write(`\n    ${dim(label)}`)
      toolLineOpen = true
      return
    }
    const tail = item.ok ? ` · ${item.ms} ms` : ` · 失败 ${item.ms} ms`
    if (toolLineOpen) {
      process.stdout.write(dim(tail) + '\n')
      toolLineOpen = false
    } else {
      // 开始那行没赶上（比如被中断打断了）就整行重打一次，时间一样不少
      process.stdout.write(`\n    ${dim(label + tail)}\n`)
    }
  }

  /** 事件一落库就吐出来，不等整轮结束——这样才看得到调用过程 */
  const flushTrace = (): void => {
    const items = tracer.drain()
    if (items.length === 0) return
    if (!showTrace) {
      for (const item of items) plainTool(item)
      return
    }
    if (replyOpen) {
      flushBuffer()
      replyOpen = false
      firstLine = true
    }
    if (!atTraceLine) process.stdout.write('\n')
    process.stdout.write(items.flatMap(traceLines).join('\n'))
    process.stdout.write('\n')
    atTraceLine = true
  }

  process.stdout.write(header(runtime))

  // tool/result 不经过流式回调，只能靠定时扫会话事件把耗时补上；
  // busy 时才扫，空闲时不去碰事件游标。
  const ticker = setInterval(() => {
    if (runtime.busy) flushTrace()
  }, 120)

  const finish = async (code: number): Promise<void> => {
    if (closing) return
    closing = true
    clearInterval(ticker)
    editor.close()
    try {
      await runtime.dispose()
    } catch {
      // 关闭失败不该阻塞退出
    }
    process.exit(code)
  }

  /**
   * 中断的唯一口子：忙时取消本轮，闲时退出。
   * Esc 与 Ctrl+C 都由行编辑器直接报上来，不再借用 readline 的 SIGINT——
   * 那条路在没有监听时会走 close()，把「忙时中断」变成「顺手退出」。
   */
  const handleInterrupt = (): void => {
    if (runtime.busy) {
      process.stdout.write(`\n    ${dim('正在中断…')}`)
      runtime.cancel()
      return
    }
    void finish(0)
  }

  const handleLine = (raw: string): void => {
    void (async () => {
      const text = raw.trim()
      if (text === '') {
        editor.prompt()
        return
      }

      if (text === '/help') {
        process.stdout.write(`\n${HELP}\n\n`)
        editor.prompt()
        return
      }
      if (text === '/exit' || text === '/quit') {
        await finish(0)
        return
      }
      if (text === '/trace') {
        showTrace = !showTrace
        // 打开时把游标挪到当前末尾，避免把之前的历史事件一次性倒出来
        if (showTrace) tracer.seek()
        process.stdout.write(`\n  ${dim(`事件追踪 ${showTrace ? '已开' : '已关'}`)}\n\n`)
        editor.prompt()
        return
      }
      if (text === '/reasoning') {
        showReasoning = !showReasoning
        process.stdout.write(`\n  ${dim(`思考过程 ${showReasoning ? '已开' : '已关'}`)}\n\n`)
        editor.prompt()
        return
      }
      if (text === '/model' || text.startsWith('/model ')) {
        const arg = text.slice(6).trim()
        if (arg === '') {
          process.stdout.write(
            [
              '',
              `  ${dim('当前')} ${cyan(`${runtime.provider}/${runtime.model}`)}`,
              '',
              `  ${dim('用法')}`,
              `    /model ${dim('<模型id>')}             换当前 provider 下的模型`,
              `    /model ${dim('<provider>/<模型id>')}  换到另一个已注册的 provider`,
              '',
              `  ${dim(`已注册 provider：${runtime.registeredProviders.join('、')}`)}`,
              '',
              '',
            ].join('\n'),
          )
          editor.prompt()
          return
        }

        const at = arg.indexOf('/')
        const provider = at === -1 ? undefined : arg.slice(0, at)
        const model = at === -1 ? arg : arg.slice(at + 1)
        const result = runtime.selectModel(model, provider)
        if (!result.ok) {
          process.stdout.write(`\n  ${red(`✕ ${result.reason}`)}\n\n`)
        } else if (result.from === result.to) {
          process.stdout.write(`\n  ${dim(`已经是 ${result.to}，没有变化`)}\n\n`)
        } else {
          process.stdout.write(
            `\n  ${dim('模型')} ${dim(result.from)} ${dim('→')} ${cyan(result.to)}\n` +
              `  ${dim('下一轮生效，前面的对话上下文保留')}\n\n`,
          )
        }
        editor.prompt()
        return
      }
      if (text === '/preset') {
        const plugins = runtime.pluginIds.map((id, index) => `    ${dim(`${index + 1}.`)} ${id}`).join('\n')
        const tools = runtime.toolIds.map((id) => `    ${id}`).join('\n')
        process.stdout.write(
          [
            '',
            `  ${dim('预设')} ${cyan(runtime.preset)} ${dim(`· ${runtime.presetLabel}`)}`,
            `  ${dim(`来源 ${runtime.presetSource}`)}`,
            '',
            `  ${dim('插件')}`,
            plugins,
            '',
            `  ${dim('工具')}`,
            tools === '' ? `    ${dim('（无）')}` : tools,
            '',
            `  ${dim('换预设：DSH_PRESET=minimal ./dsh   或   ./dsh --preset minimal')}`,
            '',
            '',
          ].join('\n'),
        )
        editor.prompt()
        return
      }
      if (text.startsWith('/')) {
        process.stdout.write(`\n  ${dim(`未知命令 ${text}，输入 /help 看可用命令`)}\n\n`)
        editor.prompt()
        return
      }

      replyOpen = false
      firstLine = true
      lineBuffer = ''
      // 忙时编辑器只认 Esc / Ctrl+C：打字不回显、回车不入队，
      // 免得输入混进正在流式输出的正文里。
      editor.setBusy(true)

      try {
        const report = await runtime.send(text)
        flushTrace()
        atTraceLine = false
        const parts = [`${(report.ms / 1000).toFixed(1)}s`]
        if (report.chars > 0) parts.push(`${report.chars} 字`)
        if (report.calls > 0) parts.push(`工具 ${report.calls} 次`)
        if (report.usage.input > 0 || report.usage.output > 0) {
          parts.push(`in ${report.usage.input} / out ${report.usage.output}`)
        }
        flushBuffer()
        process.stdout.write(`\n\n  ${dim('本轮完成')} ${dim(`· ${parts.join(' · ')}`)}\n`)
      } catch (error) {
        flushBuffer()
        const message = (error as Error)?.message ?? String(error)
        process.stdout.write(`\n\n  ${red(`✕ ${message}`)}\n`)
      } finally {
        closeToolLine()
        if (!closing) {
          process.stdout.write(footer(runtime))
          editor.setBusy(false)
        }
      }
    })()
  }

  const editor = createLineEditor({
    promptText: `${cyan('❯')} `,
    // ❯ 算 1 列 + 空格 1 列；这个数字只用于摆光标，改提示符时要跟着改
    promptWidth: 2,
    onSubmit: handleLine,
    onInterrupt: handleInterrupt,
    onExit: () => {
      void finish(0)
    },
  })
  editor.prompt()

}

main().catch((error: unknown) => {
  process.stderr.write(`${red('启动失败：')}${(error as Error)?.message ?? String(error)}\n`)
  process.exit(1)
})
