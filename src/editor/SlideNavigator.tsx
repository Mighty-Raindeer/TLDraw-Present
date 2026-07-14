import type { Editor } from 'tldraw'
import { sortedSlides } from '../schemas/presentation'
import { usePresentationStore } from '../state/presentationStore'
import { applyCameraState, getCameraState } from '../utils/camera'

export function SlideNavigator({ editor }: { editor: Editor | null }) {
  const presentation = usePresentationStore((s) => s.presentation)
  const selectedSlideId = usePresentationStore((s) => s.selectedSlideId)
  const selectSlide = usePresentationStore((s) => s.selectSlide)
  const addSlideFromCamera = usePresentationStore((s) => s.addSlideFromCamera)
  const updateSlideCamera = usePresentationStore((s) => s.updateSlideCamera)
  const renameSlide = usePresentationStore((s) => s.renameSlide)
  const deleteSlide = usePresentationStore((s) => s.deleteSlide)
  const moveSlide = usePresentationStore((s) => s.moveSlide)
  const duplicateSlide = usePresentationStore((s) => s.duplicateSlide)

  const slides = sortedSlides(presentation)

  return (
    <aside className="slide-navigator" data-testid="slide-navigator">
      <div className="panel-header">Slides</div>
      <div className="slide-list">
        {slides.map((slide, index) => (
          <div
            key={slide.id}
            className={`slide-item ${slide.id === selectedSlideId ? 'selected' : ''}`}
            data-testid="slide-item"
            onClick={() => {
              selectSlide(slide.id)
              if (editor) applyCameraState(editor, slide.camera)
            }}
          >
            <span className="slide-index">{index + 1}</span>
            <input
              className="slide-name"
              value={slide.name}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => renameSlide(slide.id, e.target.value)}
            />
            {slide.id === selectedSlideId && (
              <span className="slide-item-actions" onClick={(e) => e.stopPropagation()}>
                <button title="Move up" onClick={() => moveSlide(slide.id, -1)}>
                  ↑
                </button>
                <button title="Move down" onClick={() => moveSlide(slide.id, 1)}>
                  ↓
                </button>
                <button
                  title="Duplicate slide"
                  data-testid="duplicate-slide"
                  onClick={() => duplicateSlide(slide.id)}
                >
                  ⧉
                </button>
                <button
                  title="Delete slide"
                  data-testid="delete-slide"
                  onClick={() => confirm(`Delete "${slide.name}"?`) && deleteSlide(slide.id)}
                >
                  ✕
                </button>
              </span>
            )}
          </div>
        ))}
        {slides.length === 0 && (
          <div className="empty-hint">
            No slides yet. Frame a view on the canvas, then add a slide from the current viewport.
          </div>
        )}
      </div>
      <div className="panel-footer">
        <button
          data-testid="add-slide"
          disabled={!editor}
          onClick={() => editor && addSlideFromCamera(getCameraState(editor))}
        >
          + Slide from view
        </button>
        <button
          data-testid="update-slide-camera"
          disabled={!editor || !selectedSlideId}
          title="Save the current viewport as this slide's camera"
          onClick={() =>
            editor && selectedSlideId && updateSlideCamera(selectedSlideId, getCameraState(editor))
          }
        >
          ⌖ Set camera
        </button>
      </div>
    </aside>
  )
}
