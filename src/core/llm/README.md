# core/llm

上游包：`@deepseek-ai/dsh-llm` @ 0.2.2-alpha.2

Provider-neutral LLM service interface for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `adapter-failure.ts` | 108 | Normalization for values thrown by a final LLM adapter boundary. | `normalizeLlmFailure` | — |
| `api-key.ts` | 42 | The one definition of a well-formed provider API key, shared by every adapter that puts one in an HTTP header. | `normalizeApiKey` | `ApiKeyRejection`、`ApiKeyCheck` |
| `assembler.ts` | 209 | Incremental chunk-to-message assembler. This is the single canonical assembly algorithm used by the agent loop to build an assistant message from a chunk stream while logging the raw chunks for rep... | `BlockAssembler` | — |
| `assistant-stream.ts` | 535 | Lossless compact representation of one model-stream attempt, plus record-level readers that answer common consumer questions without materializing members. Readers trust the static record type; exp... | `AssistantStreamAccumulator`、`expandAssistantStream`、`isTokenDelta`、`isVisibleChunk`、`chunkHasVisibleText`、`runFirstTokenTime` 等 | `TimedStreamChunk`、`AssistantStreamRecord`、`AssistantStreamRun`、`RawStreamChunkType` |
| `attribution.ts` | 69 | Centralize the non-secret product identity every provider request sends as `User-Agent`, keeping adapters from drifting. See `docs/subsystems/llm-streaming.md#appidentity--app-attribution`. App-att... | `APP_IDENTITY`、`userAgent`、`attributionHeaders` | `AppIdentity` |
| `brand.ts` | 77 | dsh-llm's owned branded ids: tool-call correlation and provider request diagnostics. The `Branded<B>` primitive and stateless constructor live in `@deepseek-ai/dsh-brand` so every owner of a cross-... | `MessageId`、`ToolCallId`、`ProviderRequestId`、`LlmAttemptId`、`ReasoningEffortId` | `MessageId`、`ToolCallId`、`ProviderRequestId`、`LlmAttemptId`、`ReasoningEffortId` |
| `call-config.ts` | 97 | Conversation call configuration and freeze utilities. Provider routing, model, reasoning effort, and sampling values are request-header state that can affect cache reuse; request waterfalls replace... | `callConfigEquals`、`markAgentLoopRequest`、`isAgentLoopRequest` | `LlmCallControls`、`LlmCallConfig`、`ConfigureCall`、`LlmCallConfigAdapterDefaults` |
| `content.ts` | 493 | Content-block structure helpers. | `resolveImageAttachmentAccess`、`textOnlyImageText`、`requestImageHandleText`、`offloadedImageText`、`contentHasImage`、`contentHasFile` 等 | `ImageAttachmentAccess`、`ImageAttachmentAccessResolver`、`ProjectedToolUpdates` |
| `error.ts` | 176 | Harness error base with a stable machine-routable code and chained cause. Package errors extend it so tool results and replay can retain failure class. | `HarnessError`、`CONTEXT_WINDOW_EXCEEDED_CODE`、`QUOTA_EXCEEDED_CODE`、`ACCOUNT_QUOTA_EXCEEDED_CODE`、`EMPTY_RESPONSE_CODE`、`INVALID_CREDENTIAL_CODE` 等 | — |
| `index.ts` | 1223 | LLM service: adapter registry with a waterfall-interceptable streaming call API. Exports the `LlmRuntime` default, the abstract `LlmAdapter` for provider backends, and `BlockAssembler` for chunk as... | `LlmError`、`assertUsableApiKey`、`LlmRuntime`、`BlockAssembler`、`callConfigEquals`、`isAgentLoopRequest` 等 | `LlmErrorOptions`、`PreparedLlmCall`、`PreparedAdapterCall`、`AdapterRegistrationHandle`、`DirectoryRegistrationHandle`、`ConfigureCall` 等 |
| `message.ts` | 308 | Message value types, identity, and immutable construction helpers. | `CONTEXT_SUMMARY_MAX_CHARS`、`boundContextSummary`、`freezeMessage`、`createMessage`、`createDeveloperMessage`、`createUserMessage` 等 | `AssistantProviderMetadata`、`ModelMessageSource`、`ToolMessageSource`、`SystemPromptMessageSource`、`ContextForm`、`ContextSnapshotSection` 等 |
| `retry-policy.ts` | 196 | Provider-owned request-retry policy configuration and resolution. Adapters expose one resolved policy per registered provider route; the optional dsh-llm-retry plugin executes it on the agent's fai... | `RetryPolicySchema`、`resolveRetryPolicy` | `BackoffConfig`、`NormalRetryPolicyConfig`、`AlwaysRetryPolicyConfig`、`RetryPolicyConfig`、`ResolvedRetryBackoff`、`ResolvedNormalRetryPolicy` 等 |
| `types.ts` | 607 | Canonical provider-neutral message and streaming vocabulary for the loop, session log, and plugins. Adapters alone translate provider wire messages; mapped interfaces make the content, source, and... | — | `LlmFailure`、`TextBlock`、`ReasoningBlock`、`ImageBlock`、`FileBlock`、`ToolCallBlock` 等 |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 13 个 TypeScript 文件。

```mermaid
graph LR
    f0["adapter-failure.ts<br/>Normalization for values thrown…"]
    f1["api-key.ts<br/>The one definition of a…"]
    f2["assembler.ts<br/>Incremental chunk-to-message…"]
    f3["assistant-stream.ts<br/>Lossless compact representation…"]
    f4["attribution.ts<br/>Centralize the non-secret product…"]
    f5["brand.ts<br/>dsh-llm's owned branded ids…"]
    f6["call-config.ts<br/>Conversation call configuration…"]
    f7["content.ts<br/>Content-block structure helpers"]
    f8["error.ts<br/>Harness error base with a stable…"]
    f9["index.ts<br/>LLM service: adapter registry…"]
    f10["message.ts<br/>Message value types, identity…"]
    f11["retry-policy.ts<br/>Provider-owned request-retry…"]
    f12["types.ts<br/>Canonical provider-neutral…"]
    f0 -->|值导入| f8
    f0 -.->|类型引用| f12
    f2 -.->|类型引用| f5
    f2 -->|值导入、类型引用| f10
    f2 -.->|类型引用| f12
    f3 -->|值导入| f2
    f3 -.->|类型引用| f5
    f3 -.->|类型引用| f12
    f6 -.->|类型引用| f5
    f6 -.->|类型引用| f12
    f7 -.->|类型引用| f10
    f7 -.->|类型引用| f12
    f9 -->|值导入| f0
    f9 -->|值导入、重导出| f1
    f9 -->|重导出| f2
    f9 -->|重导出| f3
    f9 -->|重导出| f4
    f9 -->|类型引用、重导出| f5
    f9 -->|值导入、类型引用、类型重导出、重导出| f6
    f9 -->|值导入、重导出| f7
    f9 -->|值导入、重导出| f8
    f9 -->|值导入、重导出| f10
    f9 -->|值导入、类型引用、重导出| f11
    f9 -->|类型引用、重导出| f12
    f10 -.->|类型引用| f5
    f10 -.->|类型引用| f12
    f11 -->|值导入| f8
    f12 -.->|类型引用| f5
    f12 -.->|类型引用、类型重导出| f10
```

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-attachment` | 本工程 `src/attachment/attachment` |
| `@deepseek-ai/dsh-brand` | 本工程 `src/util/brand` |
| `@deepseek-ai/dsh-package-manifest` | 本工程 `src/util/package-manifest` |
| `@deepseek-ai/dsh-timeout` | 本工程 `src/util/timeout` |
| `@deepseek-ai/dsh-typert-protocol` | 本工程 `src/typert/protocol` |
| `@deepseek-ai/dsh-util-crypto` | 本工程 `src/util/crypto` |
| `@deepseek-ai/dsh-util-values` | 本工程 `src/util/values` |
