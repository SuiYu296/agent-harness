# session/session-persistence

上游包：`@deepseek-ai/dsh-session-persistence` @ 0.2.2-alpha.2

Abstract durable session persistence seam (ctx.sessionPersistence) for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `errors.ts` | 138 | Stable failures exposed by the session-persistence service and its handles, including the format refusals shared by every backend: a stored log this build cannot faithfully interpret is refused, ne... | `SessionPersistenceNotFoundError`、`SessionAlreadyExistsError`、`SessionAlreadyOwnedError`、`SessionReadOnlyError`、`SessionOwnershipLostError`、`SessionHandleClosedError` 等 | `SessionLocation` |
| `handle.ts` | 118 | The per-session storage handle: one open channel onto a stored session's append-only event log, returned by `SessionPersistence.create`/`open`. | — | `SessionAccess`、`SessionHandleReadOptions`、`SessionHandleReadResult`、`SessionHandleAppendOptions`、`SessionHandleFlushOptions`、`SessionHandle` |
| `index.ts` | 214 | Durable session-persistence Service Definition (`ctx.sessionPersistence`). Backends store {@link SessionEvent}s as the event-sourced log and carry non-replayable {@link SessionHeader} metadata sepa... | `SessionPersistenceRevision`、`SessionAlreadyExistsError`、`SessionAlreadyOwnedError`、`SessionFormatUnsupportedError`、`SessionHandleClosedError`、`SessionOwnershipLostError` 等 | `SessionPersistenceSnapshot`、`SessionPersistenceCreateOptions`、`SessionStorageMetadata`、`SessionInspection`、`SessionPersistenceOpenOptions`、`SessionPersistenceStatOptions` 等 |
| `revision.ts` | 19 | Opaque revision identity for lightweight persistence observations. | `SessionPersistenceRevision` | `SessionPersistenceRevision` |
| `storage-contract.ts` | 152 | Backend-shared storage validation: the version gate, the fail-closed event vocabulary, append-batch materialization, and contiguity — one place so every backend refuses the same inputs identically. | `assertStoredId`、`assertVersion`、`validateStoredEvents`、`materializeCreateHeader`、`materializeAppendBatch`、`assertContiguous` | — |

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-brand` | 本工程 `src/util/brand` |
| `@deepseek-ai/dsh-session` | 本工程 `src/core/session` |
| `@deepseek-ai/dsh-util-values` | 本工程 `src/util/values` |
