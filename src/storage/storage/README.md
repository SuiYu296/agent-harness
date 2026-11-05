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

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 4 个 TypeScript 文件。

```mermaid
graph LR
    f0["backend.ts<br/>Backend-facing vocabulary of the…"]
    f1["error.ts<br/>Error vocabulary for the storage…"]
    f2["index.ts<br/>Storage hub (`ctx.storage`): a…"]
    f3["registry.ts<br/>Named backend registry of the…"]
    f2 -->|类型重导出、重导出| f0
    f2 -->|值导入、类型重导出、重导出| f1
    f2 -->|值导入、重导出| f3
    f3 -.->|类型引用| f0
    f3 -->|值导入| f1
```

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
