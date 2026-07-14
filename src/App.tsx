import { useCallback, useState } from 'react'
import { Tldraw, type Editor, type TLShape } from 'tldraw'
import 'tldraw/tldraw.css'
import { ErrorBoundary } from './components/ErrorBoundary'
import { PropertiesPanel } from './editor/PropertiesPanel'
import { SlideNavigator } from './editor/SlideNavigator'
import { StepPanel } from './editor/StepPanel'
import { TopBar } from './editor/TopBar'
import { presentationController } from './presentation/controller'
import { PresentationOverlay } from './presentation/PresentationOverlay'
import { usePlaybackStore } from './state/playbackStore'
import { usePresentationStore } from './state/presentationStore'
import { DEFAULT_EXAMPLE_ID, loadExampleById } from './storage/examples'
import './styles.css'

function getShapeVisibility(shape: TLShape) {
  return shape.meta.hidden ? ('hidden' as const) : ('inherit' as const)
}

export default function App() {
  const [editor, setEditor] = useState<Editor | null>(null)
  const isPresenting = usePlaybackStore((s) => s.playback.isPresenting)

  const handleMount = useCallback((mountedEditor: Editor) => {
    setEditor(mountedEditor)
    presentationController.attach(mountedEditor)

    if (import.meta.env.DEV) {
      // Ground-truth hook for e2e tests and debugging.
      ;(window as unknown as Record<string, unknown>).__tldrawEditor = mountedEditor
    }

    // First run: seed the example so the app demonstrates itself.
    const { presentation, setPresentation } = usePresentationStore.getState()
    if (presentation.slides.length === 0 && mountedEditor.getCurrentPageShapeIds().size === 0) {
      const seeded = loadExampleById(mountedEditor, DEFAULT_EXAMPLE_ID)
      if (seeded) setPresentation(seeded)
    }

    return () => {
      presentationController.detach()
      setEditor(null)
    }
  }, [])

  return (
    <ErrorBoundary>
      <div className={`app ${isPresenting ? 'presenting' : ''}`}>
        {!isPresenting && <TopBar editor={editor} />}
        <div className="app-main">
          {!isPresenting && <SlideNavigator editor={editor} />}
          <div className="app-canvas">
            <Tldraw
              persistenceKey="tldraw-present"
              hideUi={isPresenting}
              getShapeVisibility={getShapeVisibility}
              onMount={handleMount}
            />
            <PresentationOverlay />
          </div>
          {!isPresenting && (
            <aside className="right-panel">
              <StepPanel editor={editor} />
              <PropertiesPanel editor={editor} />
            </aside>
          )}
        </div>
      </div>
    </ErrorBoundary>
  )
}
