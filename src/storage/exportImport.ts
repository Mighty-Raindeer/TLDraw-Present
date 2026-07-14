import { getSnapshot, loadSnapshot, type Editor, type TLEditorSnapshot } from 'tldraw'
import { migrateExportedFile } from '../schemas/migrations'
import { PRESENTATION_FORMAT_VERSION, type Presentation } from '../schemas/presentation'
import type { ExportedFile } from '../schemas/validation'

/** Serialize the presentation and the tldraw document into one JSON file. */
export function buildExportFile(editor: Editor, presentation: Presentation): ExportedFile {
  return {
    formatVersion: PRESENTATION_FORMAT_VERSION,
    presentation,
    document: getSnapshot(editor.store),
  }
}

export function downloadExportFile(editor: Editor, presentation: Presentation): void {
  const file = buildExportFile(editor, presentation)
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${presentation.title.replace(/[^\w.-]+/g, '-') || 'presentation'}.json`
  anchor.click()
  URL.revokeObjectURL(url)
}

/** Parse, migrate, and validate an exported file. Throws ImportError on bad input. */
export function parseImportFile(text: string): ExportedFile {
  return migrateExportedFile(JSON.parse(text))
}

/** Apply an imported file: replace the tldraw document and presentation data. */
export function applyImportFile(editor: Editor, file: ExportedFile): void {
  if (file.document) {
    loadSnapshot(editor.store, file.document as Partial<TLEditorSnapshot>)
  }
}
