# File Upload Support for Chat AI

## Summary

Generalize the existing image-only upload pipeline to accept PDFs and plain text files (.txt, .md, .csv). Files are saved to disk and their path is passed in the prompt so Claude CLI reads them directly -- same pattern as images today. No server-side text extraction.

## Supported File Types

| Category | MIME Types | Extensions |
|----------|-----------|------------|
| Images | image/png, image/jpeg, image/webp, image/gif | .png, .jpeg, .webp, .gif |
| PDF | application/pdf | .pdf |
| Text | text/plain, text/markdown, text/csv | .txt, .md, .csv |

## File Changes

### Server

**`server/api/ai/upload.post.ts`**
- Rename `ALLOWED_TYPES` to include all supported MIME types
- Rename multipart field from `image` to `file`
- Remove the `MAX_SIZE` check entirely -- no file size limit
- Export stays the same (`uploadManager` singleton)

**`server/utils/uploadManager.ts`**
- Add MIME-to-extension mappings for PDF and text types: `application/pdf` -> `.pdf`, `text/plain` -> `.txt`, `text/markdown` -> `.md`, `text/csv` -> `.csv`
- Add reverse mappings in `EXT_TO_MIME`
- No structural changes to save/resolve/readAsBase64/cleanup

**`server/api/ai/chat.post.ts`**
- Accept `fileId` in request body (keep `imageId` as fallback for backward compat)
- Resolve the upload and determine file category from MIME type
- Pass `fileContext` (instead of `imageContext`) to `buildPrompt`, including a `type` field (`image` | `pdf` | `text`)

**`server/utils/aiSessionManager.ts`**
- Rename `imageContext` to `fileContext` in `buildPrompt` options
- Add `type` field to file context: `'image' | 'pdf' | 'text'`
- Prompt text varies by type:
  - **image**: `[Attached image: "{filename}" at {path} (upload ID: {id}). You can reference this ID in attachImage.sourceId when proposing entity updates.]`
  - **pdf**: `[Attached PDF: "{filename}" at {path} (upload ID: {id}). Read this file to answer the user's question.]`
  - **text**: `[Attached file: "{filename}" at {path} (upload ID: {id}). Read this file to answer the user's question.]`

### Frontend

**`composables/useAiChat.ts`**
- Rename `uploadImage()` to `uploadFile()` -- POST FormData with field name `file` instead of `image`
- `sendMessage` signature: `image?: File` becomes `file?: File`
- `ChatMessage.images` becomes `ChatMessage.attachments` with structure: `Array<{ id: string; filename: string; url: string; type: 'image' | 'pdf' | 'text' }>`
- Determine attachment type from file MIME type at upload time
- History parsing: recognize `[Attached image:`, `[Attached PDF:`, and `[Attached file:` patterns

**`components/AiChatPanel.vue`**
- File input `accept` attribute: `image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,text/markdown,text/csv`
- Change attach button icon from `ImagePlus` to `Paperclip` (Lucide)
- Preview area before sending:
  - Images: thumbnail (unchanged)
  - Non-images: compact chip with file-type icon + filename + human-readable file size
- In-message rendering:
  - Images: thumbnail (unchanged)
  - Non-images: file chip (icon + filename)

## Backward Compatibility

- API accepts both `fileId` and `imageId` (`fileId` takes precedence)
- Old conversations with `[Attached image:` pattern parse correctly
- Upload GET endpoint (`/api/ai/upload/[id].get.ts`) already serves any file by MIME type -- no changes needed
- Upload cleanup (24h TTL) applies to all file types equally

## Out of Scope

- Persistent/pinned files per conversation (future feature)
- Page range selection for large PDFs (future feature)
- Server-side text extraction (Claude CLI reads files directly)
- .docx, .rtf, or other complex document formats
