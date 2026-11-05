# util/package-manifest

上游包：`@deepseek-ai/dsh-package-manifest` @ 0.2.2-alpha.2

Shared type declarations for package.json.dsh configuration fields

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 16 | Public package manifest and plugin display types, with no runtime exports. | — | `DshBundleManifest`、`DshClientManifest`、`DshEnginesManifest`、`DshManifest`、`DshPackageManifest`、`DshProfileManifest` 等 |
| `types.ts` | 101 | Shared declarations for package.json fields and plugin display metadata. Each reader owns JSON validation and resolved defaults. | — | `DshPackageManifest`、`DshManifest`、`LocalizedText`、`PluginLocalizedMeta`、`DshEnginesManifest`、`DshBundleManifest` 等 |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 2 个 TypeScript 文件。

```mermaid
graph LR
    f0["index.ts<br/>Public package manifest and…"]
    f1["types.ts<br/>Shared declarations for…"]
    f0 -.->|类型重导出| f1
```
