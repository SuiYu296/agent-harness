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

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-storage` | 本工程 `src/storage/storage` |
