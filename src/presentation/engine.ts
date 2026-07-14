import { Animator, type AnimationHandle } from '../animations/animator'
import { getEasing } from '../animations/easings'
import {
  collectInitiallyHiddenTargets,
  collectSlideTargets,
  DEFAULT_SLIDE_TRANSITION_MS,
  sortedSlides,
  sortedSteps,
  type AnimationStep,
  type Presentation,
  type SlideDefinition,
} from '../schemas/presentation'
import { applyActionInstant, runAction, RunContext, tweenCamera } from './actionRunner'
import type { EngineShapePartial, EngineShapeState, PresentationEditorPort } from './editorPort'

export interface PlaybackState {
  isPresenting: boolean
  currentSlideIndex: number
  /** Number of steps already played on the current slide == index of the next step. */
  currentStepIndex: number
  totalSteps: number
  slideCount: number
  isAnimating: boolean
  isSlideComplete: boolean
  hasPendingTimer: boolean
}

const IDLE_STATE: PlaybackState = {
  isPresenting: false,
  currentSlideIndex: -1,
  currentStepIndex: 0,
  totalSteps: 0,
  slideCount: 0,
  isAnimating: false,
  isSlideComplete: false,
  hasPendingTimer: false,
}

/**
 * Drives presentation playback against a {@link PresentationEditorPort}.
 *
 * Input policy (race-condition handling):
 * - `next()` during an active animation finishes it immediately instead of
 *   queueing; the following `next()` starts the next step.
 * - `next()` while a timer step is pending fires that step immediately.
 * - Going backward or leaving a slide cancels animations and timers, then
 *   restores from snapshots, so no timer survives navigation or replays twice.
 *
 * All shape mutations go through the port, which must bypass undo history.
 * Original shape states are snapshotted on first touch and restored on slide
 * re-entry, reset, and presentation end, so documents are never corrupted.
 */
export class PresentationEngine {
  private presentation: Presentation | null = null
  private slides: SlideDefinition[] = []
  private slideIndex = -1
  private steps: AnimationStep[] = []
  private stepsCompleted = 0
  private presenting = false

  private currentRun: RunContext | null = null
  private pendingTimer: AnimationHandle | null = null

  /** Original state of every shape touched during this presentation session. */
  private originalStates = new Map<string, EngineShapeState>()

  private listeners = new Set<(state: PlaybackState) => void>()

  constructor(
    private port: PresentationEditorPort,
    private animator: Animator = new Animator()
  ) {}

  loadPresentation(presentation: Presentation): void {
    this.presentation = presentation
    this.slides = sortedSlides(presentation)
  }

  getPlaybackState(): PlaybackState {
    if (!this.presenting) return { ...IDLE_STATE, slideCount: this.slides.length }
    return {
      isPresenting: true,
      currentSlideIndex: this.slideIndex,
      currentStepIndex: this.stepsCompleted,
      totalSteps: this.steps.length,
      slideCount: this.slides.length,
      isAnimating: this.currentRun !== null,
      isSlideComplete:
        this.stepsCompleted >= this.steps.length &&
        this.currentRun === null &&
        this.pendingTimer === null,
      hasPendingTimer: this.pendingTimer !== null,
    }
  }

  subscribe(listener: (state: PlaybackState) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private notify(): void {
    const state = this.getPlaybackState()
    for (const listener of this.listeners) listener(state)
  }

  get isPresenting(): boolean {
    return this.presenting
  }

  getSlides(): SlideDefinition[] {
    return this.slides
  }

  async startPresentation(slideIndex = 0): Promise<void> {
    if (!this.presentation || this.slides.length === 0) return
    if (this.presenting) return
    this.presenting = true
    this.originalStates.clear()
    await this.enterSlide(Math.max(0, Math.min(slideIndex, this.slides.length - 1)))
  }

  /** Cancel all work, restore every touched shape, leave presentation mode. */
  endPresentation(): void {
    if (!this.presenting) return
    this.cancelActiveWork()
    this.restoreShapes([...this.originalStates.keys()])
    this.originalStates.clear()
    this.presenting = false
    this.slideIndex = -1
    this.steps = []
    this.stepsCompleted = 0
    this.notify()
  }

  async enterSlide(index: number, opts: { playAll?: boolean } = {}): Promise<void> {
    const slide = this.slides[index]
    if (!this.presenting || !slide) return

    this.cancelActiveWork()
    // Leaving the previous slide: put its shapes back to their document state.
    if (this.slideIndex >= 0) {
      const previous = this.slides[this.slideIndex]
      if (previous) this.restoreShapes([...collectSlideTargets(previous)])
    }

    this.slideIndex = index
    this.steps = sortedSteps(slide)
    this.stepsCompleted = 0

    this.snapshotTargets(slide)
    this.restoreShapes([...collectSlideTargets(slide)])
    this.applyInitialHidden(slide)

    if (opts.playAll) {
      // Entering from the right (backward navigation): land fully played.
      const ctx = this.createRunContext()
      for (const step of this.steps) {
        for (const action of step.actions) applyActionInstant(ctx, action)
      }
      this.stepsCompleted = this.steps.length
    }
    this.notify()

    await this.runCameraTransition(slide)

    if (!opts.playAll) this.maybeScheduleTimer()
    this.notify()
  }

  /** Restore the current slide to its initial state and re-arm its timers (replay). */
  async resetSlide(): Promise<void> {
    const slide = this.slides[this.slideIndex]
    if (!this.presenting || !slide) return
    this.cancelActiveWork()
    this.restoreShapes([...collectSlideTargets(slide)])
    this.applyInitialHidden(slide)
    this.stepsCompleted = 0
    this.notify()
    await this.runCameraTransition(slide)
    this.maybeScheduleTimer()
    this.notify()
  }

  /**
   * Advance: skip the active animation if one is running; otherwise fire a
   * pending timer step immediately; otherwise play the next step; otherwise
   * go to the next slide; on the last slide, end the presentation.
   */
  async next(): Promise<void> {
    if (!this.presenting) return

    if (this.currentRun && !this.currentRun.settled) {
      this.currentRun.skip()
      return
    }

    if (this.pendingTimer) {
      const timer = this.pendingTimer
      this.pendingTimer = null
      timer.cancel()
      await this.playStep(this.stepsCompleted)
      return
    }

    if (this.stepsCompleted < this.steps.length) {
      await this.playStep(this.stepsCompleted)
      return
    }

    if (this.slideIndex < this.slides.length - 1) {
      await this.enterSlide(this.slideIndex + 1)
      return
    }

    this.endPresentation()
  }

  /**
   * Go back one step (re-derived by resetting the slide and fast-forwarding),
   * or to the previous slide in its fully-played state.
   */
  async previous(): Promise<void> {
    if (!this.presenting) return
    this.cancelActiveWork()

    if (this.stepsCompleted > 0) {
      this.resetToStep(this.stepsCompleted - 1)
      this.notify()
      return
    }

    if (this.slideIndex > 0) {
      await this.enterSlide(this.slideIndex - 1, { playAll: true })
    }
  }

  async goToSlide(index: number): Promise<void> {
    if (!this.presenting) return
    if (index < 0 || index >= this.slides.length) return
    await this.enterSlide(index)
  }

  async goToSlideById(slideId: string): Promise<void> {
    const index = this.slides.findIndex((slide) => slide.id === slideId)
    if (index >= 0) await this.goToSlide(index)
  }

  // ------------------------------------------------------------------ private

  private createRunContext(): RunContext {
    return new RunContext(this.port, this.animator, this.originalStates)
  }

  private cancelActiveWork(): void {
    if (this.currentRun) {
      this.currentRun.cancel()
      this.currentRun = null
    }
    if (this.pendingTimer) {
      this.pendingTimer.cancel()
      this.pendingTimer = null
    }
  }

  /** Snapshot targets of a slide the first time they are touched this session. */
  private snapshotTargets(slide: SlideDefinition): void {
    for (const id of collectSlideTargets(slide)) {
      if (this.originalStates.has(id)) continue
      const state = this.port.getShapeState(id)
      if (state) this.originalStates.set(id, state)
    }
  }

  private restoreShapes(ids: string[]): void {
    const partials: EngineShapePartial[] = []
    for (const id of ids) {
      const snapshot = this.originalStates.get(id)
      if (!snapshot || !this.port.shapeExists(id)) continue
      partials.push({
        id,
        x: snapshot.x,
        y: snapshot.y,
        rotation: snapshot.rotation,
        opacity: snapshot.opacity,
        props: snapshot.props,
        // meta is merged, so `hidden` must be written explicitly to clear it.
        meta: { ...snapshot.meta, hidden: snapshot.meta.hidden ?? false },
      })
    }
    if (partials.length) this.port.updateShapes(partials)
  }

  private applyInitialHidden(slide: SlideDefinition): void {
    const hidden = [...collectInitiallyHiddenTargets(slide)].filter((id) =>
      this.port.shapeExists(id)
    )
    if (hidden.length) {
      this.port.updateShapes(hidden.map((id) => ({ id, meta: { hidden: true } })))
    }
  }

  private async runCameraTransition(slide: SlideDefinition): Promise<void> {
    const ctx = this.createRunContext()
    this.currentRun = ctx
    this.notify()
    try {
      await tweenCamera(
        ctx,
        this.port.getCamera(),
        slide.camera,
        slide.transitionMs ?? DEFAULT_SLIDE_TRANSITION_MS,
        getEasing('ease-in-out-cubic')
      )
      if (ctx.cancelled === false && ctx.skipped) {
        this.port.setCamera(slide.camera)
      }
    } finally {
      if (this.currentRun === ctx) this.currentRun = null
    }
  }

  private async playStep(index: number): Promise<void> {
    const step = this.steps[index]
    if (!step) return
    const ctx = this.createRunContext()
    this.currentRun = ctx
    this.notify()
    try {
      for (const action of step.actions) {
        if (ctx.cancelled) break
        await runAction(ctx, action)
      }
    } finally {
      if (this.currentRun === ctx) this.currentRun = null
    }
    if (!ctx.cancelled) {
      this.stepsCompleted = index + 1
      this.notify()
      this.maybeScheduleTimer()
    }
    this.notify()
  }

  /**
   * If the next step is timer-triggered, arm it. Never called after backward
   * navigation, so timers don't fire when stepping back (spec requirement).
   */
  private maybeScheduleTimer(): void {
    if (!this.presenting) return
    const nextStep = this.steps[this.stepsCompleted]
    if (!nextStep || nextStep.trigger.type !== 'timer') return
    const handle = this.animator.delay(nextStep.trigger.delayMs)
    this.pendingTimer = handle
    void handle.done.then((completed) => {
      if (this.pendingTimer !== handle) return
      this.pendingTimer = null
      if (completed && this.presenting) {
        void this.playStep(this.stepsCompleted)
      } else {
        this.notify()
      }
    })
    this.notify()
  }

  /** Rebuild the slide's state as it is after `count` completed steps. */
  private resetToStep(count: number): void {
    const slide = this.slides[this.slideIndex]
    if (!slide) return
    this.restoreShapes([...collectSlideTargets(slide)])
    this.applyInitialHidden(slide)
    // Start from the slide camera, then let replayed camera actions override it.
    this.port.setCamera(slide.camera)
    const ctx = this.createRunContext()
    for (let i = 0; i < count; i++) {
      const step = this.steps[i]
      if (!step) continue
      for (const action of step.actions) applyActionInstant(ctx, action)
    }
    this.stepsCompleted = count
  }
}
