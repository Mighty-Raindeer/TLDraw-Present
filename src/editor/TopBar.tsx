import { useRef } from 'react'
import type { Editor } from 'tldraw'
import { presentationController } from '../presentation/controller'
import { sortedSlides } from '../schemas/presentation'
import { applyImportFile, downloadExportFile, parseImportFile } from '../storage/exportImport'
import { EXAMPLES, loadExampleById } from '../storage/examples'
import { usePresentationStore } from '../state/presentationStore'

export function TopBar({ editor }: { editor: Editor | null }) {
  const presentation = usePresentationStore((s) => s.presentation)
  const settings = usePresentationStore((s) => s.settings)
  const selectedSlideId = usePresentationStore((s) => s.selectedSlideId)
  const setTitle = usePresentationStore((s) => s.setTitle)
  const setSettings = usePresentationStore((s) => s.setSettings)
  const setPresentation = usePresentationStore((s) => s.setPresentation)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const startPresentation = () => {
    const slides = sortedSlides(presentation)
    const startIndex = Math.max(
      0,
      slides.findIndex((slide) => slide.id === selectedSlideId)
    )
    void presentationController.start(startIndex)
  }

  const onImportFile = async (file: File) => {
    if (!editor) return
    try {
      const parsed = parseImportFile(await file.text())
      applyImportFile(editor, parsed)
      setPresentation(parsed.presentation)
    } catch (error) {
      alert(`Import failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  return (
    <header className="topbar">
      <span className="topbar-logo">tldraw Present</span>
      <input
        className="topbar-title"
        data-testid="title-input"
        value={presentation.title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Presentation title"
      />
      <div className="topbar-actions">
        <label className="topbar-check" title="Advance with mouse clicks during the presentation">
          <input
            type="checkbox"
            checked={settings.clickToAdvance}
            onChange={(e) => setSettings({ clickToAdvance: e.target.checked })}
          />
          Click advances
        </label>
        <select
          data-testid="load-example"
          title="Replace the canvas with an example presentation"
          value=""
          onChange={(e) => {
            const exampleId = e.target.value
            if (!editor || !exampleId) return
            if (
              presentation.slides.length === 0 ||
              confirm('Replace the current canvas and slides with this example presentation?')
            ) {
              const loaded = loadExampleById(editor, exampleId)
              if (loaded) setPresentation(loaded)
            }
          }}
        >
          <option value="" disabled>
            Load example…
          </option>
          {EXAMPLES.map((example) => (
            <option key={example.id} value={example.id} title={example.description}>
              {example.name}
            </option>
          ))}
        </select>
        <button
          data-testid="export-button"
          onClick={() => editor && downloadExportFile(editor, presentation)}
        >
          Export
        </button>
        <button data-testid="import-button" onClick={() => fileInputRef.current?.click()}>
          Import
        </button>
        <input
          ref={fileInputRef}
          data-testid="import-input"
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void onImportFile(file)
            e.target.value = ''
          }}
        />
        <button
          className="present-button"
          data-testid="present-button"
          disabled={presentation.slides.length === 0}
          onClick={startPresentation}
        >
          ▶ Present
        </button>
      </div>
    </header>
  )
}
