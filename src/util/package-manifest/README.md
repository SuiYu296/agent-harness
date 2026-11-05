# util/package-manifest

上游包：`@deepseek-ai/dsh-package-manifest` @ 0.2.2-alpha.2

Shared type declarations for package.json.dsh configuration fields

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 16 | Public package manifest and plugin display types, with no runtime exports. | — | `DshBundleManifest`、`DshClientManifest`、`DshEnginesManifest`、`DshManifest`、`DshPackageManifest`、`DshProfileManifest` 等 |
| `types.ts` | 101 | Shared declarations for package.json fields and plugin display metadata. Each reader owns JSON validation and resolved defaults. | — | `DshPackageManifest`、`DshManifest`、`LocalizedText`、`PluginLocalizedMeta`、`DshEnginesManifest`、`DshBundleManifest` 等 |
