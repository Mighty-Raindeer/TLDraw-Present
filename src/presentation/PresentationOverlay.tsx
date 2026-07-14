import { sortedSlides } from '../schemas/presentation'
import { usePlaybackStore } from '../state/playbackStore'
import { usePresentationStore } from '../state/presentationStore'
import { presentationController } from './controller'

/**
 * Rendered on top of the canvas while presenting. Captures clicks so shapes
 * can't be edited mid-show (configurable), renders blank screens, the HUD,
 * and the slide overview (G).
 */
export function PresentationOverlay() {
  const playback = usePlaybackStore((s) => s.playback)
  const screen = usePlaybackStore((s) => s.screen)
  const overviewOpen = usePlaybackStore((s) => s.overviewOpen)
  const settings = usePresentationStore((s) => s.settings)
  const presentation = usePresentationStore((s) => s.presentation)

  if (!playback.isPresenting) return null

  const slides = sortedSlides(presentation)
  const blockPointer = settings.blockCanvasInteraction || screen !== 'none' || overviewOpen

  return (
    <div
      className="present-overlay"
      data-testid="present-overlay"
      data-animating={playback.isAnimating ? 'true' : 'false'}
      style={{ pointerEvents: blockPointer ? 'auto' : 'none' }}
      onPointerDown={(e) => {
        // Only advance on primary-button clicks on the overlay itself.
        if (e.button === 0) presentationController.handleClick()
      }}
    >
      {screen === 'black' && <div className="blank-screen black" data-testid="screen-black" />}
      {screen === 'white' && <div className="blank-screen white" data-testid="screen-white" />}

      {overviewOpen && (
        <div className="overview" data-testid="overview" onPointerDown={(e) => e.stopPropagation()}>
          <div className="overview-title">Slides — click to jump (G or Esc to close)</div>
          <div className="overview-grid">
            {slides.map((slide, index) => (
              <button
                key={slide.id}
                className={`overview-slide ${
                  index === playback.currentSlideIndex ? 'current' : ''
                }`}
                data-testid="overview-slide"
                onClick={() => {
                  usePlaybackStore.getState().setOverviewOpen(false)
                  presentationController.goToSlide(index)
                }}
              >
                <span className="overview-index">{index + 1}</span>
                {slide.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="present-hud" data-testid="present-hud">
        <span data-testid="hud-slide">
          {playback.currentSlideIndex + 1} / {playback.slideCount}
        </span>
        <span data-testid="hud-step">
          step {Math.min(playback.currentStepIndex, playback.totalSteps)} / {playback.totalSteps}
        </span>
        {playback.hasPendingTimer && <span className="hud-timer">⏱</span>}
      </div>
    </div>
  )
}
