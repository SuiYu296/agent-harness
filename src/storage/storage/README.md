# storage/storage

上游包：`@deepseek-ai/dsh-storage` @ 0.2.2-alpha.2

Storage hub (ctx.storage): named backend registry plus mounted data-form facilities for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `backend.ts` | 169 | Backend-facing vocabulary of the storage hub: a backend owns one medium (a file-tree root, a database file) and exposes operation groups over it. This module defines the normative contract text for... | `UNIT_NAME_RE` | `StorageBackend`、`KvFacet`、`KvUnitDescriptor`、`KvUnit` |
| `error.ts` | 37 | Error vocabulary for the storage hub and its backends. | `StorageError` | `StorageErrorCode` |
| `index.ts` | 99 | Storage hub (`ctx.storage`): a named backend registry plus mounted data-form facilities. The hub itself performs no IO — backends own media, data forms (the domain layer first) own semantics. | `storageBackendServiceKey`、`Storage`、`BackendRegistry`、`StorageError`、`UNIT_NAME_RE` | `StorageForms`、`StorageErrorCode`、`StorageBackend`、`KvFacet`、`KvUnit`、`KvUnitDescriptor` |
| `registry.ts` | 63 | Named backend registry of the storage hub. | `BackendRegistry` | — |

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
