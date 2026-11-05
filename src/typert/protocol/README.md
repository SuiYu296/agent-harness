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

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-brand` | 本工程 `src/util/brand` |
| `@deepseek-ai/dsh-typert-protocol` | 本工程 `src/typert/protocol` |
