# core/agent-loop

上游包：`@deepseek-ai/dsh-agent-loop` @ 0.2.2-alpha.2

The concrete agent loop plugin for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `agent.ts` | 746 | Default Agent driver over queued turns and step-boundary input. Every request is derived from the session log. | `ReactLoopAgent` | — |
| `assistant-stream.ts` | 141 | Process-local assistant attempt framing and durable stream accumulation. | `AssistantStreamAttempt` | — |
| `constants.ts` | 7 | Shared agent-loop scheduler defaults. | `DEFAULT_MAX_PARALLEL_TOOL_CALLS` | — |
| `inbox.ts` | 233 | Driver-owned durable agent inbox projection and command facade. | `inboxProjectionSchema`、`inboxProjectionDefinition`、`ReactLoopInbox` | — |
| `index.ts` | 839 | Concrete agent-loop plugin: creates scoped ReactLoopAgents, publishes them through the agent/session registries, and owns their ordered teardown. | `CONFIGURED_AGENT_IDENTITIES_KEY`、`AgentLoop`、`DEFAULT_MAX_PARALLEL_TOOL_CALLS` | `LauncherAgentIdentity`、`ConfiguredAgentIdentities`、`Config` |
| `runtime-context.ts` | 170 | Durable projection state for the two loop-owned surface messages the system prompt plugin forms: the system prompt (surface node 0 and any in-history replacement) and the dynamic runtime-context sn... | `SystemPromptProjection`、`RuntimeContextProjection` | `SystemPromptCommit`、`SystemPromptDecisionInput` |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 6 个 TypeScript 文件。

```mermaid
graph LR
    f0["agent.ts<br/>Default Agent driver over queued…"]
    f1["assistant-stream.ts<br/>Process-local assistant attempt…"]
    f2["constants.ts<br/>Shared agent-loop scheduler…"]
    f3["inbox.ts<br/>Driver-owned durable agent inbox…"]
    f4["index.ts<br/>Concrete agent-loop plugin…"]
    f5["runtime-context.ts<br/>Durable projection state for the…"]
    f0 -->|值导入| f1
    f0 -->|值导入| f3
    f0 -->|值导入| f5
    f4 -->|值导入| f0
    f4 -->|值导入| f2
    f4 -->|值导入| f3
    f4 -.->|类型引用| f5
```

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-agent` | 本工程 `src/core/agent` |
| `@deepseek-ai/dsh-brand` | 本工程 `src/util/brand` |
| `@deepseek-ai/dsh-llm` | 本工程 `src/core/llm` |
| `@deepseek-ai/dsh-scope` | 本工程 `src/core/scope` |
| `@deepseek-ai/dsh-session` | 本工程 `src/core/session` |
| `@deepseek-ai/dsh-session-persistence` | 本工程 `src/session/session-persistence` |
| `@deepseek-ai/dsh-session-projection` | 本工程 `src/session/session-projection` |
| `@deepseek-ai/dsh-system-prompt` | 本工程 `src/core/system-prompt` |
| `@deepseek-ai/dsh-tools` | 本工程 `src/core/tools` |
| `@deepseek-ai/dsh-util-values` | 本工程 `src/util/values` |
