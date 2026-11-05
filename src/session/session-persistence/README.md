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

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 5 个 TypeScript 文件。

```mermaid
graph LR
    f0["errors.ts<br/>Stable failures exposed by the…"]
    f1["handle.ts<br/>The per-session storage handle…"]
    f2["index.ts<br/>Durable session-persistence…"]
    f3["revision.ts<br/>Opaque revision identity for…"]
    f4["storage-contract.ts<br/>Backend-shared storage…"]
    f2 -->|类型引用、类型重导出、重导出| f0
    f2 -.->|类型引用、类型重导出| f1
    f2 -->|类型引用、重导出| f3
    f2 -->|重导出| f4
    f4 -->|值导入| f0
```

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-brand` | 本工程 `src/util/brand` |
| `@deepseek-ai/dsh-session` | 本工程 `src/core/session` |
| `@deepseek-ai/dsh-util-values` | 本工程 `src/util/values` |
