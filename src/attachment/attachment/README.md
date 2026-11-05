# attachment/attachment

上游包：`@deepseek-ai/dsh-attachment` @ 0.2.2-alpha.2

Durable immutable attachment storage seam for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `admission.ts` | 75 | Wire-form admission of base64-encoded image uploads. | `admitEncodedImages`、`admitEncodedFile` | — |
| `brand.ts` | 28 | Attachment identifier brand. | `AttachmentId`、`ImageVariantId` | `AttachmentId`、`ImageVariantId` |
| `error.ts` | 87 | Attachment failure class. | `AttachmentError`、`isAttachmentError`、`isImageAdmissionError` | `ImageAdmissionErrorCode`、`AttachmentErrorCode` |
| `index.ts` | 294 | Durable attachment storage seam (`ctx.attachments`). | `AttachmentId`、`ImageVariantId`、`AttachmentError`、`isAttachmentError`、`isImageAdmissionError`、`admitEncodedFile` 等 | `AttachmentErrorCode`、`ImageAdmissionErrorCode`、`ProjectedDimensions`、`AttachmentIdType`、`AdmittedPromptContentPart`、`AttachmentAdmissionPart` 等 |
| `request-projection.ts` | 63 | Pure request-projection geometry shared by model routes and provider-side request pricing. | `requestImageDimensions`、`longEdgeDimensions` | `ProjectedDimensions` |
| `types.ts` | 170 | Durable attachment vocabulary. | — | `ImageMediaType`、`ImageAttachmentRef`、`FileAttachmentRef`、`EncodedFileAttachment`、`SaveFileAttachment`、`SaveFileStreamAttachment` 等 |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 6 个 TypeScript 文件。

```mermaid
graph LR
    f0["admission.ts<br/>Wire-form admission of…"]
    f1["brand.ts<br/>Attachment identifier brand"]
    f2["error.ts<br/>Attachment failure class"]
    f3["index.ts<br/>Durable attachment storage seam…"]
    f4["request-projection.ts<br/>Pure request-projection geometry…"]
    f5["types.ts<br/>Durable attachment vocabulary"]
    f0 -->|值导入| f2
    f0 -.->|类型引用| f3
    f0 -.->|类型引用| f5
    f3 -->|值导入、重导出| f0
    f3 -->|重导出| f1
    f3 -->|值导入、类型重导出、重导出| f2
    f3 -->|类型重导出、重导出| f4
    f3 -.->|类型引用、类型重导出| f5
    f5 -.->|类型引用、类型重导出| f1
```

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-brand` | 本工程 `src/util/brand` |
| `@deepseek-ai/dsh-llm` | 本工程 `src/core/llm` |
