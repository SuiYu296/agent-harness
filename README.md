# agent-harness

从 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 拍平而来的 agent 骨架工程。
上游是多包 monorepo，这里把需要的包**剥壳**成单层目录 `src/<分组>/<包>/*.ts`，导入路径全部改为相对路径，
只保留 `@deepseek-ai/cordis` 与 `@deepseek-ai/schemastery` 作为 npm 依赖。

## 目录

| 路径 | 文件数 | 上游包 | 说明 |
|---|---|---|---|
| `src/attachment/attachment` | 6 | `@deepseek-ai/dsh-attachment` | Durable immutable attachment storage seam for the DeepSeek H |
| `src/core/agent` | 8 | `@deepseek-ai/dsh-agent` | Agent interface, registry, initiator scope, and event vocabu |
| `src/core/agent-loop` | 6 | `@deepseek-ai/dsh-agent-loop` | The concrete agent loop plugin for the DeepSeek Harness |
| `src/core/llm` | 13 | `@deepseek-ai/dsh-llm` | Provider-neutral LLM service interface for the DeepSeek Harn |
| `src/core/scope` | 2 | `@deepseek-ai/dsh-scope` | Scoped-context registration primitive (scope tags, scope-fil |
| `src/core/session` | 10 | `@deepseek-ai/dsh-session` | Event-sourced session store for the DeepSeek Harness |
| `src/core/system-prompt` | 1 | `@deepseek-ai/dsh-system-prompt` | System prompt assembly registry for the DeepSeek Harness |
| `src/core/tools` | 9 | `@deepseek-ai/dsh-tools` | Tool registry and execution pipeline for the DeepSeek Harnes |
| `src/interaction/user-approval` | 2 | `@deepseek-ai/dsh-user-approval` | User-approval seam (ctx.approval) for the DeepSeek Harness:  |
| `src/session/session-persistence` | 5 | `@deepseek-ai/dsh-session-persistence` | Abstract durable session persistence seam (ctx.sessionPersis |
| `src/session/session-projection` | 2 | `@deepseek-ai/dsh-session-projection` | Session-projection seam: the merge-extensible projection typ |
| `src/storage/storage` | 4 | `@deepseek-ai/dsh-storage` | Storage hub (ctx.storage): named backend registry plus mount |
| `src/storage/storage-domain` | 5 | `@deepseek-ai/dsh-storage-domain` | Domain data form (ctx.storage.domain): schema-validated, eve |
| `src/typert/protocol` | 8 | `@deepseek-ai/dsh-typert-protocol` | Compiler-independent Remote metadata and Typert provider pro |
| `src/util/brand` | 1 | `@deepseek-ai/dsh-brand` | Stateless branded primitive types for the DeepSeek Harness |
| `src/util/crypto` | 1 | `@deepseek-ai/dsh-util-crypto` | Zero-dependency browser-safe UUID and byte-encoding helpers |
| `src/util/package-manifest` | 2 | `@deepseek-ai/dsh-package-manifest` | Shared type declarations for package.json.dsh configuration  |
| `src/util/timeout` | 1 | `@deepseek-ai/dsh-timeout` | Zero-dependency timeout/deadline primitive: clampTimeout, de |
| `src/util/values` | 2 | `@deepseek-ai/dsh-util-values` | Duplicate-install-safe value primitives for the DeepSeek Har |
| `src/workspace/workspace` | 5 | `@deepseek-ai/dsh-workspace` | Workspace entity registry (ctx.workspaceRegistry): durable w |

上游共 20 个模块、93 个 TS 文件。再加上自己写的 `src/app/`（10 个）、`src/plugins/`（22 个）
与自检入口 `src/main.ts`，当前 `src/` 下共 126 个 TS 文件。

## 命令

```sh
npm install          # 安装 cordis / schemastery / zod
npm run check        # tsc --noEmit，只做类型检查
npm run build        # 先清 dist/ 再编译
npm start            # 运行 TUI（dist/app/tui/index.js）
npm run selfcheck    # 运行 dist/main.js 骨架自检
```

`src/main.ts` 是自检入口：会 import 七个 core 模块并创建一个 Cordis `Context`，
用来证明「相对路径能解析、ESM 能加载、框架本体可用」三件事。它不参与对话，
真正的入口是 `src/app/tui/index.ts`。

## 与上游的关系

- 溯源信息见 [`UPSTREAM.json`](UPSTREAM.json)：每个目标目录对应哪个上游包、什么版本。
- 本仓库**不含上游 git 历史**（源码来自 zip 快照），升级只能整包替换，不能 `git pull`。
- 上游源码本身未改动，唯一的例外是所有 `@deepseek-ai/dsh-*` 导入被重写为相对路径。
- 自己写的东西只在 `src/app/`（终端与装配）、`src/plugins/`（工具与 provider）和 `src/main.ts`，
  不碰 `src/core/`、`src/session/`、`src/storage/` 等上游目录——这样上游重建时不会冲突。

## 已知差异

- 上游 `packages/core` 现有 10 个包，本工程只取 `agent`、`agent-loop`、`scope`、`session`、
  `system-prompt`、`tools` 六个，另加 `llm`；`tool-executor-*`、`agent-tool-presentation`、
  `agent-default-model` 未纳入。
- 依赖闭包按实际 import 自动展开，因此额外带入了 `typert`、`storage`、`workspace`、
  `attachment`、`interaction`、`guard`、`util` 等支撑模块。

## 启动对话

```bash
./dsh              # 已编译就直接进对话
./dsh --build      # 先重新编译（约 7 秒）
```

`dist/` 不存在时脚本会自动编译。需要 node 在 PATH 里（nvm 装在 `~/.nvm`，登录 shell 直接可用）。

### 配置

真实 key 只放在 `~/.dsh/.env`（项目目录之外，权限 600）。变量名以提供商为前缀，
一个变量只属于一家——`/model` 里用的名字就是这个前缀：

```bash
# ~/.dsh/.env —— 只放数据类变量（key、模型名、端点）
BAILIAN_API_KEY=sk-...        # /model bailian/...
DEEPSEEK_API_KEY=             # /model deepseek/...   不填就自动跳过这家
TAVILY_API_KEY=tvly-...       # 不填就只少了 web-search 工具，其余照常
# DEEPSEEK_THINKING=disabled  # 可选；不填就用服务端默认（DeepSeek 默认开思考）
```

**有一条硬边界：名字以 `DSH_` 开头的变量不能写进 `.env`。** `DSH_PROVIDER`、`DSH_PRESET`
这类「启动类」变量决定进程怎么起来、代码与指令从哪加载、请求走哪条网络，dsh 只认继承来的
进程环境；写进任何 `.env` 都会直接拒绝启动，`~/.dsh/.env` 也不例外：

```
dsh: /home/you/.dsh/.env sets "DSH_PROVIDER", which only the launching environment may set;
export DSH_PROVIDER instead of putting it in a .env file
```

默认厂商得在 shell 里给 —— 或者干脆不给，不设就取表里第一个配了 key 的：

```bash
export DSH_PROVIDER=bailian            # 常驻
DSH_PROVIDER=bailian ./dsh             # 只对这一次生效
```

同一份黑名单里还有一个按名字精确匹配的 `DEEPSEEK_BASE_URL`（不是前缀规则，只有它自己），
而 `BAILIAN_BASE_URL`、`*_MODEL` 都不受限，可以正常放 `.env`。

> 为什么这个坑很隐蔽：`./dsh` 走的是项目自己的 `src/app/config.ts`，它自己解析 `.env`，
> 不跑 dsh 这层校验。于是同一行 `DSH_PROVIDER=bailian` 在 `./dsh` 下能跑，换成
> `dsh --profile headless …` 就起不来。两处共用一个 `.env` 时，只有按「`DSH_*` 只 export」
> 写才不会分裂。

端点与默认模型都有兜底值，写在 `src/app/models.ts`——**加厂商、加同厂商的模型都只改这一个文件**：

```ts
{
  id: 'bailian', label: '阿里百炼', protocol: 'anthropic',
  apiKeyEnv: 'BAILIAN_API_KEY', baseUrlEnv: 'BAILIAN_BASE_URL',
  baseUrl: 'https://dashscope.aliyuncs.com/apps/anthropic',
  modelEnv: 'BAILIAN_MODEL', defaultModel: 'deepseek-v4.1-flash',
}
```

变量名单见项目根 `.env.example`。**密钥类变量（`*_API_KEY`、`*_MODEL`）不要在 shell 里
再 export**：`process.env` 的优先级高于 `.env`，两处都写会互相打架，而且登录 shell 与非登录
shell 读到的值还不一样（前者读 `~/.profile`，后者不读）。

反过来，`DSH_*` 只能 export、不能进 `.env` —— 见上一段。两类的方向是相反的，别写反。

**思考模式默认是开的。** 请求体里不带 `thinking` 字段，于是走服务端默认（DeepSeek 文档：
默认 enabled、effort=high），每轮先出一段思维链再答，首字延迟和输出 token 都明显变多。
要关掉就在 `.env` 里写 `<PROVIDER>_THINKING=disabled`（如 `DEEPSEEK_THINKING=disabled`），
这时请求体才会带 `{"thinking":{"type":"disabled"}}`；不写这个变量时代码一个字段都不加，
行为与服务端默认完全一致。`/reasoning` 只是控制思维链要不要回显，不影响开关。

有没有生效不用猜：启动横幅的「工具」一行会直接标出来——
`get_time · web-search · web-fetch` 表示三个都接了；`（缺 TAVILY_API_KEY，搜索未注册）`
表示搜索没注册，模型根本看不到它。`/model` 会列出每家提供商是「已加载」还是「未配置」。

### 对话命令

| 命令 | 作用 |
|---|---|
| `/help` | 命令列表 |
| `/model` | 查看当前提供商、端点，以及每家是否配了 key |
| `/model <id>` | 换当前提供商下的模型，下一轮生效 |
| `/model <provider>/<id>` | 换到另一家提供商（首次切换时现场注册 adapter） |
| `/trace` | 开关事件追踪：工具名、参数、耗时、抓到的页面来源，画在正文之前 |
| `/reasoning` | 开关模型思考过程 |
| `/exit` | 退出 |
| Esc / Ctrl+C | 中断当前这一轮；空闲时 Ctrl+C 退出 |

直接打字回车即可，多轮上下文自动保留。

### 换模型的三条路

**启动时定**：改 `~/.dsh/.env` 里对应提供商的 `<PROVIDER>_MODEL`（如 `BAILIAN_MODEL`），
或改 `src/app/models.ts` 里的 `defaultModel`。影响下一次启动。

**运行中换同一家**：`/model <id>`。它调用 core 的 `agent.model.select()`，往会话追加一条
`model/selection` 事件；记录的选择优先于启动时的 `agentOptions`，所以同一会话里切过去
再切回来都保留上下文。

**运行中换另一家**：`/model <provider>/<id>`，例如 `/model deepseek/deepseek-chat`。
第一次切到某家时现场建 adapter：查 `models.ts` → 读它的 `<PROVIDER>_API_KEY` → 注册。
没配 key 会直接告诉你缺哪个变量，不会发出请求。

adapter 一旦建好，baseUrl 与 key 就固定了；core 也不允许同一个 provider 注册两次，
所以**换模型不用重启，换 key 必须重启**。core 不校验模型名是否存在，写错了要等下一次
请求才由服务端拒绝——那时会看到 `bailian 返回 400（模型名可能不存在…）`。

### 自己写的部分

| 文件 | 作用 |
|---|---|
| `src/app/tui/index.ts` | 终端交互：读一行、流式输出、状态栏、按键中断 |
| `src/app/tui/line.ts` | 自己写的单行编辑器：raw 模式读键、按显示宽度摆光标、忙时吞键 |
| `src/app/tui/style.ts` | 配色与分隔线：`dim`/`cyan`/`green`/`gray`/`red`，以及 `NO_COLOR` 判断 |
| `src/app/tui/views.ts` | 命令的整段输出：`/help`、`/model`、`/preset` |
| `src/app/tui/runtime.ts` | 装配 core 六服务 + adapter + 工具，产出可对话的 agent |
| `src/app/tui/prompt.ts` | 追加给模型的行为规矩 |
| `src/app/tui/trace.ts` | 把会话事件缩成一行人话（名字、参数、耗时、来源） |
| `src/app/models.ts` | 提供商表：名字 → 端点 → 密钥变量 → 默认模型，加厂商只改这里 |
| `src/app/config.ts` | 配置单一入口，唯一读 `process.env` 与 `.env` 的地方 |
| `src/app/preset.ts` | 读 `presets.yml`，解析与校验装配清单 |
| `presets.yml` | 声明式装配：插件、工具、提示段 |
| `src/plugins/get-time/` | 时间工具：无网络、无 key，只有 `schema.ts` 与 `index.ts` |
| `src/plugins/web-search/` | Tavily 搜索工具：`schema.ts` 模型契约、`client.ts` 网络层、`index.ts` 装配 |
| `src/plugins/web-fetch/` | 抓网页：`extract.ts` 正文清洗与图片直链提取、`client.ts` 抓取与内容类型判断 |
| `src/plugins/executor/` | 工具执行壳，内调 core 的 batch 管线（不是工具） |
| `src/plugins/providers/deepseek/` | Anthropic 协议适配：`messages.ts` 请求、`sse.ts` 响应、`failure.ts` 错误映射 |
| `src/plugins/utils/` | 插件层共用：文本压缩与截断、超时合并、统一请求壳 `sendRequest` |

`src/plugins/` 的目录约定见 `src/plugins/README.md`：一个插件一个目录，出口只有 `index.ts`，
契约（模型看得见）与网络（URL、超时、状态码）分文件。

依赖方向是单向的：

```
app/tui  ──→  plugins  ──→  core
    └───────────→  core
```

`plugins` 不 import `app`：搜索要的 key 由 `runtime.ts` 从 `app/config.ts` 读好后传进
`createWebSearchTool({ apiKey })`。任何一个工具都能脱离这个 TUI 单独装到别处。

## 装配：presets.yml

`runtime.ts` 不再写死"装哪几个插件"。装配清单来自项目根的 `presets.yml`：

```yaml
default: standard

presets:
  standard:
    label: 完整能力（时间 + 搜索 + 行为提示）
    plugins:
      - session-projections
      - system-prompt
      - tool-registry
      - llm-runtime
      - session-store
      - agents
      - agent-loop
    tools:
      - get_time
      - web-search
      - web-fetch
    prompt: full
```

| 字段 | 作用 |
|---|---|
| `plugins` | 依次 `ctx.plugin()` 的插件 id，顺序即装配顺序 |
| `tools` | 注册哪些工具；`web-search` 没 key 时自动跳过，`web-fetch` 无 key 直接注册 |
| `prompt` | `full` 追加行为提示段，`off` 只用 core 自带身份段 |

自带三个预设：

| 预设 | 工具 | 用途 |
|---|---|---|
| `standard`（默认） | `get_time` + `web-search` + `web-fetch` | 正常对话 |
| `minimal` | `get_time` | 验证"工具由配置决定" |
| `search` | `web-search` | 单独验证检索链路 |

切换方式，优先级从高到低：

```bash
./dsh --preset minimal     # 命令行最高
DSH_PRESET=minimal ./dsh   # 环境变量次之
./dsh                      # 都用 presets.yml 里的 default
```

进对话后 `/preset` 能看到这次实际装了什么。名字写错不会装到一半才炸：

```
启动失败：没有名为 nosuch 的 preset（现有：standard、minimal、search）
```

分层是这样的：`preset.ts` 只认字符串，不知道插件是什么；`runtime.ts` 的 `PLUGIN_MODULES` 与
`createToolFactories()` 是唯一把字符串变成构造函数的地方。加插件加一行映射，加工具加一行工厂，
然后在 yml 里引用即可。

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
