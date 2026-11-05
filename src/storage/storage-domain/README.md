# storage/storage-domain

上游包：`@deepseek-ai/dsh-storage-domain` @ 0.2.2-alpha.2

Domain data form (ctx.storage.domain): schema-validated, event-emitting KV domains over storage backends for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `domain.ts` | 410 | Runtime of one open domain: authoritative in-memory state, the single per-domain write chain, and change-event emission. Reads are synchronous from memory; every write queues on the chain, awaits b... | `DomainImpl` | `DomainGlobal`、`KvTable`、`DomainGlobalHandleOf`、`Domain` |
| `error.ts` | 54 | Error vocabulary of the domain data form. | `DomainError` | `DomainErrorCode`、`InvalidRecordDetail`、`DomainErrorOptions` |
| `events.ts` | 49 | Change-event vocabulary of the domain data form. Every durable write emits one event after the backend resolves durability, carrying the new snapshot and an operation discriminant — never the old v... | — | `DomainChangedBase`、`DomainChangedPut`、`DomainChangedDeleted`、`DomainChanged` |
| `index.ts` | 238 | Domain data form (`ctx.storage.domain`): schema-validated, change-emitting KV domains over storage backends. The single implementation of the domain layer — consumers depend on this package and nev... | `name`、`inject`、`Config`、`DomainFacility`、`apply`、`DomainError` 等 | `Config`、`DomainErrorCode`、`DomainErrorOptions`、`InvalidRecordDetail`、`DomainSpec`、`DomainGlobalSpec` 等 |
| `spec.ts` | 164 | Domain declaration vocabulary. A spec object is the single source of a domain's identity, layout, and record schemas: the owning package defines it once with {@link defineDomain} and both the type... | `domainTable`、`defineDomain`、`descriptorOf` | `DomainGlobalSpec`、`DomainTableSpec`、`DomainSpec`、`TableKeyOf`、`TableValueOf`、`GlobalValueOf` |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 5 个 TypeScript 文件。

```mermaid
graph LR
    f0["domain.ts<br/>Runtime of one open domain…"]
    f1["error.ts<br/>Error vocabulary of the domain…"]
    f2["events.ts<br/>Change-event vocabulary of the…"]
    f3["index.ts<br/>Domain data form…"]
    f4["spec.ts<br/>Domain declaration vocabulary"]
    f0 -->|值导入| f1
    f0 -.->|类型引用| f2
    f0 -.->|类型引用| f4
    f3 -->|值导入、类型引用、类型重导出| f0
    f3 -->|值导入、类型重导出、重导出| f1
    f3 -.->|类型重导出| f2
    f3 -->|值导入、类型引用、类型重导出、重导出| f4
```

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-storage` | 本工程 `src/storage/storage` |
