import type { AnimatorDriver } from '../../src/animations/animator'
import type {
  EngineShapePartial,
  EngineShapeState,
  PresentationEditorPort,
} from '../../src/presentation/editorPort'
import type { PresentationEngine } from '../../src/presentation/engine'
import type { CameraState, Presentation, SlideDefinition } from '../../src/schemas/presentation'

/** Deterministic clock/scheduler for driving the Animator in tests. */
export class ManualDriver implements AnimatorDriver {
  private time = 0
  private nextHandle = 1
  private frames = new Map<number, (nowMs: number) => void>()
  private timers = new Map<number, { at: number; cb: () => void }>()

  now(): number {
    return this.time
  }

  requestFrame(cb: (nowMs: number) => void): number {
    const handle = this.nextHandle++
    this.frames.set(handle, cb)
    return handle
  }

  cancelFrame(handle: number): void {
    this.frames.delete(handle)
  }

  setTimeout(cb: () => void, ms: number): ReturnType<typeof setTimeout> {
    const handle = this.nextHandle++
    this.timers.set(handle, { at: this.time + ms, cb })
    return handle as unknown as ReturnType<typeof setTimeout>
  }

  clearTimeout(handle: ReturnType<typeof setTimeout>): void {
    this.timers.delete(handle as unknown as number)
  }

  /** Advance time, then fire due timers and one round of animation frames. */
  tick(ms: number): void {
    this.time += ms
    for (const [handle, timer] of [...this.timers]) {
      if (timer.at <= this.time) {
        this.timers.delete(handle)
        timer.cb()
      }
    }
    const frames = [...this.frames]
    this.frames.clear()
    for (const [, cb] of frames) cb(this.time)
  }
}

/** Let promise chains (action runner, engine) progress. */
export function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

/** Tick the clock until the engine reports idle (or a safety limit). */
export async function runUntilIdle(
  engine: PresentationEngine,
  driver: ManualDriver,
  stepMs = 100
): Promise<void> {
  await flush()
  for (let i = 0; i < 200; i++) {
    const state = engine.getPlaybackState()
    if (!state.isAnimating && !state.hasPendingTimer) return
    driver.tick(stepMs)
    await flush()
  }
  throw new Error('Engine did not settle within the safety limit')
}

interface MockShapeInit {
  x?: number
  y?: number
  rotation?: number
  opacity?: number
  props?: Record<string, unknown>
  meta?: Record<string, unknown>
}

/** In-memory canvas double for the engine's editor port. */
export class MockPort implements PresentationEditorPort {
  shapes = new Map<string, EngineShapeState>()
  camera: CameraState = { x: 0, y: 0, zoom: 1 }

  addShape(id: string, init: MockShapeInit = {}): void {
    this.shapes.set(id, {
      x: init.x ?? 0,
      y: init.y ?? 0,
      rotation: init.rotation ?? 0,
      opacity: init.opacity ?? 1,
      props: { w: 100, h: 100, ...init.props },
      meta: { ...init.meta },
    })
  }

  deleteShape(id: string): void {
    this.shapes.delete(id)
  }

  shapeExists(id: string): boolean {
    return this.shapes.has(id)
  }

  getShapeState(id: string): EngineShapeState | undefined {
    const shape = this.shapes.get(id)
    return shape ? structuredClone(shape) : undefined
  }

  updateShapes(partials: EngineShapePartial[]): void {
    for (const partial of partials) {
      const shape = this.shapes.get(partial.id)
      if (!shape) continue
      if (partial.x !== undefined) shape.x = partial.x
      if (partial.y !== undefined) shape.y = partial.y
      if (partial.rotation !== undefined) shape.rotation = partial.rotation
      if (partial.opacity !== undefined) shape.opacity = partial.opacity
      if (partial.props) shape.props = { ...shape.props, ...partial.props }
      if (partial.meta) shape.meta = { ...shape.meta, ...partial.meta }
    }
  }

  resizeShapeBy(id: string, scaleX: number, scaleY: number): void {
    const shape = this.shapes.get(id)
    if (!shape) return
    shape.props = {
      ...shape.props,
      w: (shape.props.w as number) * scaleX,
      h: (shape.props.h as number) * scaleY,
    }
  }

  rotateShapesBy(ids: string[], deltaRadians: number): void {
    for (const id of ids) {
      const shape = this.shapes.get(id)
      if (shape) shape.rotation += deltaRadians
    }
  }

  getCamera(): CameraState {
    return { ...this.camera }
  }

  setCamera(camera: CameraState): void {
    this.camera = { ...camera }
  }

  isHidden(id: string): boolean {
    return this.shapes.get(id)?.meta.hidden === true
  }
}

let idCounter = 0

export function makeSlide(partial: Partial<SlideDefinition> = {}): SlideDefinition {
  idCounter++
  return {
    id: `slide-${idCounter}`,
    name: `Slide ${idCounter}`,
    order: 0,
    camera: { x: 0, y: 0, zoom: 1 },
    steps: [],
    // Keep tests simple: no camera transition unless a test opts in.
    transitionMs: 0,
    ...partial,
  }
}

export function makePresentation(slides: SlideDefinition[]): Presentation {
  return {
    id: 'presentation-test',
    title: 'Test',
    version: 1,
    slides: slides.map((slide, index) => ({ ...slide, order: index })),
  }
}
