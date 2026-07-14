import { Animator } from '../animations/animator'
import {
  collectActionTargets,
  collectInitiallyHiddenTargets,
  type AnimationStep,
  type SlideDefinition,
} from '../schemas/presentation'
import { runAction, RunContext } from './actionRunner'
import type { EngineShapePartial, EngineShapeState, PresentationEditorPort } from './editorPort'

/**
 * Plays a single step in the editor for previewing, then restores the shapes.
 * Independent of the presentation engine so it can run outside presentation mode.
 */
export class StepPreviewer {
  private snapshots = new Map<string, EngineShapeState>()
  private ctx: RunContext | null = null
  private savedCamera: { x: number; y: number; zoom: number } | null = null

  constructor(
    private port: PresentationEditorPort,
    private animator: Animator = new Animator()
  ) {}

  get isActive(): boolean {
    return this.ctx !== null
  }

  async previewStep(slide: SlideDefinition, step: AnimationStep): Promise<void> {
    this.restore()

    const targets = [...collectActionTargets(step.actions)].filter((id) =>
      this.port.shapeExists(id)
    )
    for (const id of targets) {
      const state = this.port.getShapeState(id)
      if (state) this.snapshots.set(id, state)
    }
    this.savedCamera = this.port.getCamera()

    // Targets revealed by this step should start hidden so the preview reads.
    const slideHidden = collectInitiallyHiddenTargets({ ...slide, steps: [step] })
    if (slideHidden.size) {
      this.port.updateShapes([...slideHidden].map((id) => ({ id, meta: { hidden: true } })))
    }

    const ctx = new RunContext(this.port, this.animator, this.snapshots)
    this.ctx = ctx
    for (const action of step.actions) {
      if (ctx.cancelled) break
      await runAction(ctx, action)
    }
    if (this.ctx === ctx) {
      // Let the end state linger briefly before restoring.
      await ctx.wait(this.animator.delay(700))
    }
    if (this.ctx === ctx) this.restore()
  }

  /** Cancel any running preview and put shapes and camera back. */
  restore(): void {
    if (this.ctx) {
      this.ctx.cancel()
      this.ctx = null
    }
    const partials: EngineShapePartial[] = []
    for (const [id, snapshot] of this.snapshots) {
      if (!this.port.shapeExists(id)) continue
      partials.push({
        id,
        x: snapshot.x,
        y: snapshot.y,
        rotation: snapshot.rotation,
        opacity: snapshot.opacity,
        props: snapshot.props,
        meta: { ...snapshot.meta, hidden: snapshot.meta.hidden ?? false },
      })
    }
    if (partials.length) this.port.updateShapes(partials)
    this.snapshots.clear()
    if (this.savedCamera) {
      this.port.setCamera(this.savedCamera)
      this.savedCamera = null
    }
  }
}
