# plugins/

插件层。**一个插件一个目录**，目录名就是它在 `presets.yml` 里的名字。

```
plugins/
  providers/            模型协议适配，一层一家，按名字加目录
    deepseek/
      index.ts          出口：外部只认这里
      adapter.ts        LlmAdapter 实现，只负责发请求、串流程
      messages.ts       请求方向：中立消息 → Anthropic messages[]
      sse.ts            响应方向：SSE 字节流 → 中立 StreamChunk
      failure.ts        HTTP 失败 → LlmError（含 code 分类）
      types.ts          选项与默认值
  web-search/           联网搜索工具（Tavily）
    index.ts            装配成 ToolDefinition + key 自检
    schema.ts           模型看到的契约：名字、说明、参数/输出 schema、结果渲染
    client.ts           网络层：拼请求、超时、状态码分类
    types.ts            公共词汇（SearchHit / SearchPayload / 配置）
  get-time/             当前时间（无网络、无 key，进预设即注册）
    index.ts            装配成 ToolDefinition
    schema.ts           模型契约：名字、说明、空参数、输出渲染
  web-fetch/            抓网页正文（无 key，进预设即注册）
    index.ts            装配成 ToolDefinition
    schema.ts           模型契约：名字、说明、参数/输出 schema、结果渲染
    client.ts           网络层：重定向、超时、content-type 判断
    extract.ts          HTML → 标题 + 正文（正则清洗，不引 cheerio/jsdom）
    types.ts            公共词汇（FetchPayload / 配置）
  executor/             工具执行器（core 管线的壳）
  utils/                跨插件共用的纯函数，不放业务逻辑
    http.ts             统一请求壳 sendRequest：超时/取消/连不上分三类抛
    text.ts             压缩空白、按行截断
    args.ts             数值入参夹紧 clampInt（schema DSL 不支持范围）
```

## 五条约定

1. **出口唯一**：每个插件目录必须有 `index.ts`，外部（`app/tui/runtime.ts`）只从
   `plugins/<name>/index.ts` 引入。内部文件怎么拆、以后怎么改，上层不用知道。

2. **契约与网络分离**：`schema.ts` 是模型看得见的部分（提示词、参数、渲染），
   `client.ts` 是网络部分（URL、超时、状态码）。调提示词不动请求代码，换供应商不动
   schema —— 这也是为什么 `web-search` 的 `SearchHit` 故意不等于 Tavily 的字段。

3. **跨插件的东西只放 utils**：压缩空白、截断、超时合并、失败响应体读取，以及
   `sendRequest()` 这个统一请求壳（超时 / 取消 / 连不上三类分清楚再抛，文案由插件给）。
   状态码的解释留在各插件里——401 对搜索是 key 不对、对抓取是被站点拒绝，不能统一。
   重试统一走 `sendRequestWithRetry`（跨插件、可配置预算），缓存按业务自己管
   （如 web-fetch 的按 URL 缓存），两者都在调用点显式传参，没有隐式全局开关。

4. **插件不读环境变量**：要 key 的工具在签名上收 `config`（如 `createWebSearchTool({ apiKey })`），
   由 `app/tui/runtime.ts` 从 `app/config.ts` 读好后传进来。这样 `plugins/` 不依赖 `app/`。

5. **工具定义一律用 `defineTool`**：core 的入参校验（`validateArgs`）只挂在
   `defineTool` 生成的 `execute` 上，手写的 `ToolDefinition` 在框架眼里没有任何入参约束
   —— 模型给错类型、漏必填、传畸形 JSON 都会原样穿到 client。数值范围在这套 schema DSL
   里没有 `minimum`/`maximum`（编译期会被 `assertAuthorKeys` 拒掉），所以范围写进
   `description` 给模型看，真正的边界用 `utils` 的 `clampInt()` 在使用点夹紧。

## 加一个工具要动哪里

1. 建 `plugins/<name>/{index,schema,client,types}.ts`（不联网的工具不需要 client/types）；
2. 在 `app/tui/runtime.ts` 的 `createToolFactories()` 里加一行；
3. 在 `presets.yml` 对应预设的 `tools:` 里写上名字。

只有第 2 步碰装配代码，其余都是新文件。
