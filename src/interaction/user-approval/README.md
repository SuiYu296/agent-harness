# interaction/user-approval

上游包：`@deepseek-ai/dsh-user-approval` @ 0.2.2-alpha.2

User-approval seam (ctx.approval) for the DeepSeek Harness: one-shot permission decisions dispatched to composed answerers over the approval/request waterfall, fail-closed by default

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 337 | Service Definition for the approval capability seam, covering requests, cancellation, audit, and per-session policy. Missing answerers fail closed; grants apply only to the requested action. | `APPROVAL_POLICIES`、`setApprovalPolicy`、`ApprovalService`、`ApprovalRequestId` | `ApprovalPolicy`、`ApprovalRequest`、`Config`、`ApprovalOutcome` |
| `types.ts` | 94 | Wire-safe approval identifiers and outcome vocabulary, free of cordis/service imports so browser type chains can consume them without loading this package's Context augmentation. | `ApprovalRequestId` | `ApprovalRequestId`、`ApprovalOutcome`、`ApprovalRequestEvent` |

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
