# interaction/user-approval

上游包：`@deepseek-ai/dsh-user-approval` @ 0.2.2-alpha.2

User-approval seam (ctx.approval) for the DeepSeek Harness: one-shot permission decisions dispatched to composed answerers over the approval/request waterfall, fail-closed by default

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 337 | Service Definition for the approval capability seam, covering requests, cancellation, audit, and per-session policy. Missing answerers fail closed; grants apply only to the requested action. | `APPROVAL_POLICIES`、`setApprovalPolicy`、`ApprovalService`、`ApprovalRequestId` | `ApprovalPolicy`、`ApprovalRequest`、`Config`、`ApprovalOutcome` |
| `types.ts` | 94 | Wire-safe approval identifiers and outcome vocabulary, free of cordis/service imports so browser type chains can consume them without loading this package's Context augmentation. | `ApprovalRequestId` | `ApprovalRequestId`、`ApprovalOutcome`、`ApprovalRequestEvent` |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 2 个 TypeScript 文件。

```mermaid
graph LR
    f0["index.ts<br/>Service Definition for the…"]
    f1["types.ts<br/>Wire-safe approval identifiers…"]
    f0 -->|值导入、类型引用、类型重导出、重导出| f1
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
| `@deepseek-ai/dsh-session-projection` | 本工程 `src/session/session-projection` |
| `@deepseek-ai/dsh-system-prompt` | 本工程 `src/core/system-prompt` |
