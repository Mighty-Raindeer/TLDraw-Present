import type { Editor } from 'tldraw'
import { usePlaybackStore } from '../state/playbackStore'
import { usePresentationStore } from '../state/presentationStore'
import { PresentationEngine } from './engine'
import { TldrawEditorPort } from './tldrawPort'

/**
 * Bridges the presentation engine to the browser: keyboard shortcuts,
 * fullscreen, blank screens, the slide overview, and click-to-advance.
 * A singleton — presentation mode exists at most once per window.
 */
export class PresentationController {
  private engine: PresentationEngine | null = null
  private editor: Editor | null = null
  private unsubscribeEngine: (() => void) | null = null
  private wasFullscreen = false

  attach(editor: Editor): void {
    this.detach()
    this.editor = editor
    this.engine = new PresentationEngine(new TldrawEditorPort(editor))
    this.unsubscribeEngine = this.engine.subscribe((state) => {
      usePlaybackStore.getState().setPlayback(state)
      if (!state.isPresenting) this.onPresentationEnded()
    })
  }

  detach(): void {
    if (this.engine?.isPresenting) this.exit()
    this.unsubscribeEngine?.()
    this.unsubscribeEngine = null
    this.engine = null
    this.editor = null
  }

  get isPresenting(): boolean {
    return this.engine?.isPresenting ?? false
  }

  async start(slideIndex = 0): Promise<void> {
    const { engine, editor } = this
    if (!engine || !editor || engine.isPresenting) return
    const presentation = usePresentationStore.getState().presentation
    if (presentation.slides.length === 0) return

    engine.loadPresentation(presentation)

    window.addEventListener('keydown', this.handleKeyDown, { capture: true })
    document.addEventListener('fullscreenchange', this.handleFullscreenChange)
    editor.selectNone()
    editor.setCurrentTool('select')
    editor.updateInstanceState({ isReadonly: true })

    this.wasFullscreen = false
    try {
      await document.documentElement.requestFullscreen()
      this.wasFullscreen = true
    } catch {
      // Fullscreen unsupported or denied: present in-window.
    }

    await engine.startPresentation(slideIndex)
  }

  exit(): void {
    this.engine?.endPresentation()
  }

  private onPresentationEnded(): void {
    this.editor?.updateInstanceState({ isReadonly: false })
    window.removeEventListener('keydown', this.handleKeyDown, { capture: true })
    document.removeEventListener('fullscreenchange', this.handleFullscreenChange)
    const playbackStore = usePlaybackStore.getState()
    playbackStore.setScreen('none')
    playbackStore.setOverviewOpen(false)
    if (this.wasFullscreen && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    }
    this.wasFullscreen = false
  }

  private handleFullscreenChange = (): void => {
    // Browser-initiated fullscreen exit (e.g. Escape swallowed by the browser)
    // should also leave presentation mode.
    if (this.wasFullscreen && !document.fullscreenElement && this.isPresenting) {
      this.exit()
    }
  }

  next(): void {
    void this.engine?.next()
  }

  previous(): void {
    void this.engine?.previous()
  }

  goToSlide(index: number): void {
    void this.engine?.goToSlide(index)
  }

  resetSlide(): void {
    void this.engine?.resetSlide()
  }

  /** Click handler for the presentation overlay. */
  handleClick(): void {
    const { screen, overviewOpen } = usePlaybackStore.getState()
    if (overviewOpen) return
    if (screen !== 'none') {
      usePlaybackStore.getState().setScreen('none')
      return
    }
    if (usePresentationStore.getState().settings.clickToAdvance) this.next()
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.isPresenting) return
    if (isTypingTarget(event.target)) return

    const playbackStore = usePlaybackStore.getState()
    const { screen, overviewOpen } = playbackStore

    switch (event.key) {
      case ' ':
      case 'Enter':
      case 'PageDown':
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault()
        event.stopPropagation()
        if (overviewOpen) return
        if (screen !== 'none') {
          playbackStore.setScreen('none')
          return
        }
        this.next()
        return
      case 'ArrowLeft':
      case 'ArrowUp':
      case 'Backspace':
      case 'PageUp':
        event.preventDefault()
        event.stopPropagation()
        if (overviewOpen) return
        this.previous()
        return
      case 'Escape':
        event.preventDefault()
        event.stopPropagation()
        if (overviewOpen) {
          playbackStore.setOverviewOpen(false)
          return
        }
        this.exit()
        return
      case 'Home':
        event.preventDefault()
        event.stopPropagation()
        this.goToSlide(0)
        return
      case 'End':
        event.preventDefault()
        event.stopPropagation()
        this.goToSlide(usePlaybackStore.getState().playback.slideCount - 1)
        return
      case 'b':
      case 'B':
        event.preventDefault()
        event.stopPropagation()
        playbackStore.toggleScreen('black')
        return
      case 'w':
      case 'W':
        event.preventDefault()
        event.stopPropagation()
        playbackStore.toggleScreen('white')
        return
      case 'g':
      case 'G':
        event.preventDefault()
        event.stopPropagation()
        playbackStore.setOverviewOpen(!overviewOpen)
        return
      case 'r':
      case 'R':
        event.preventDefault()
        event.stopPropagation()
        this.resetSlide()
        return
    }
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

export const presentationController = new PresentationController()
