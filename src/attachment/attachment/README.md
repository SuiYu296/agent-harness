# attachment/attachment

上游包：`@deepseek-ai/dsh-attachment` @ 0.2.2-alpha.2

Durable immutable attachment storage seam for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `admission.ts` | 75 | Wire-form admission of base64-encoded image uploads. @module @deepseek-ai/dsh-attachment/admission | `admitEncodedImages`、`admitEncodedFile` | — |
| `brand.ts` | 28 | Attachment identifier brand. @module @deepseek-ai/dsh-attachment/brand | `AttachmentId`、`ImageVariantId` | `AttachmentId`、`ImageVariantId` |
| `error.ts` | 87 | Attachment failure class. @module @deepseek-ai/dsh-attachment/error | `AttachmentError`、`isAttachmentError`、`isImageAdmissionError` | `ImageAdmissionErrorCode`、`AttachmentErrorCode` |
| `index.ts` | 294 | Durable attachment storage seam (`ctx.attachments`). @module @deepseek-ai/dsh-attachment | `AttachmentId`、`ImageVariantId`、`AttachmentError`、`isAttachmentError`、`isImageAdmissionError`、`admitEncodedFile` 等 | `AttachmentErrorCode`、`ImageAdmissionErrorCode`、`ProjectedDimensions`、`AttachmentIdType`、`AdmittedPromptContentPart`、`AttachmentAdmissionPart` 等 |
| `request-projection.ts` | 63 | Pure request-projection geometry shared by model routes and provider-side request pricing. @module @deepseek-ai/dsh-attachment/request-projection | `requestImageDimensions`、`longEdgeDimensions` | `ProjectedDimensions` |
| `types.ts` | 170 | Durable attachment vocabulary. @module @deepseek-ai/dsh-attachment/types | — | `ImageMediaType`、`ImageAttachmentRef`、`FileAttachmentRef`、`EncodedFileAttachment`、`SaveFileAttachment`、`SaveFileStreamAttachment` 等 |

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-brand` | 本工程 `src/util/brand` |
| `@deepseek-ai/dsh-llm` | 本工程 `src/core/llm` |
