# typert/protocol

上游包：`@deepseek-ai/dsh-typert-protocol` @ 0.2.2-alpha.2

Compiler-independent Remote metadata and Typert provider protocols

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 489 | Remote decorators and explicit Gateway bindings backed by versioned descriptors carried on decorated class prototypes. Strict reflection remains a Typert compiler responsibility. | `isTypertRemoteSegment`、`bindTypertRemote`、`Remote`、`RemoteScope`、`remoteMethods`、`RemoteError` 等 | `TypertGatewayBindingOptions`、`TypertGatewayBinding`、`RemoteInvocationMarker`、`RemoteMethodMarker`、`RemoteScopeOptions`、`RemoteMethodOptions` 等 |
| `json-value.ts` | 54 | Lossless JSON checks every Remote carrier shares: the Client handle before it queues an uplink item, the Gateway at its wire and codec-less uplink boundaries, and the in-process mock. | `isRemoteJsonValue`、`isRemoteUplinkItem` | — |
| `owned-value.ts` | 40 | Generic invocation-owned values returned by synchronous Client Context resolvers. | `TYPERT_OWNED_VALUE`、`typertOwnedValue`、`isTypertOwnedValue` | `TypertOwnedValue` |
| `principal.ts` | 18 | Reads the non-owner caller of the current Remote call. | `principalOf` | — |
| `remote-access.ts` | 39 | Resources of Remote access control: the built-in identity-less `global` resource and one resource per identity of a kind declared in `TypertResourceMap`. Resources are independent: access to one re... | — | `RemoteAccessResourceKind`、`RemoteAccessResource`、`RemoteAccessResourceOf` |
| `remote-error.ts` | 50 | The one Remote failure class shared by owners, the Gateway, and consumers. | `RemoteError`、`remoteErrorOf` | — |
| `remote-info.ts` | 162 | Lazy assembly of generated Remote definitions using caller-supplied Zod; no runtime imports. | `createTypertRemoteInfo`、`isTypertRemoteMethod` | — |
| `types.ts` | 958 | Compiler-independent Typert protocol shared by business packages, generated Remote artifacts, the Host Gateway, and Client API implementations. | — | `TypertLookup`、`TypertLookupHost`、`TypertLookupWire`、`TypertContext`、`TypertContextWire`、`TypertLookupMap` 等 |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 8 个 TypeScript 文件。

```mermaid
graph LR
    f0["index.ts<br/>Remote decorators and explicit…"]
    f1["json-value.ts<br/>Lossless JSON checks every Remote…"]
    f2["owned-value.ts<br/>Generic invocation-owned values…"]
    f3["principal.ts<br/>Reads the non-owner caller of the…"]
    f4["remote-access.ts<br/>Resources of Remote access…"]
    f5["remote-error.ts<br/>The one Remote failure class…"]
    f6["remote-info.ts<br/>Lazy assembly of generated Remote…"]
    f7["types.ts<br/>Compiler-independent Typert…"]
    f0 -->|重导出| f1
    f0 -->|类型重导出、重导出| f2
    f0 -->|重导出| f3
    f0 -.->|类型重导出| f4
    f0 -->|重导出| f5
    f0 -->|重导出| f6
    f0 -.->|类型引用、类型重导出| f7
    f3 -.->|类型引用| f7
    f4 -.->|类型引用| f7
    f5 -.->|类型引用| f7
    f6 -.->|类型引用| f7
    f7 -.->|类型引用| f2
```

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-brand` | 本工程 `src/util/brand` |
| `@deepseek-ai/dsh-typert-protocol` | 本工程 `src/typert/protocol` |
