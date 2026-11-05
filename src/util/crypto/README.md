# util/crypto

上游包：`@deepseek-ai/dsh-util-crypto` @ 0.2.2-alpha.2

Zero-dependency browser-safe UUID and byte-encoding helpers

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 42 | UUID minting that works in every JavaScript context this repository ships to. `crypto.randomUUID` is a secure-context Web API — a page or worker served over plain HTTP on a LAN address has no such... | `bytesToBase64`、`randomUUID` | `Uuid` |

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/dsh-util-crypto` | 本工程 `src/util/crypto` |
