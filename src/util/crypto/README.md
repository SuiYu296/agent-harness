# util/crypto

上游包：`@deepseek-ai/dsh-util-crypto` @ 0.2.2-alpha.2

Zero-dependency browser-safe UUID and byte-encoding helpers

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 42 | UUID minting that works in every JavaScript context this repository ships to. `crypto.randomUUID` is a secure-context Web API — a page or worker served over plain HTTP on a LAN address has no such... | `bytesToBase64`、`randomUUID` | `Uuid` |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 1 个 TypeScript 文件。

```mermaid
graph LR
    f0["index.ts<br/>UUID minting that works in every…"]
```

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/dsh-util-crypto` | 本工程 `src/util/crypto` |
