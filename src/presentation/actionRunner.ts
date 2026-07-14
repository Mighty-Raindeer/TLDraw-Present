import { Animator, type AnimationHandle } from '../animations/animator'
import { getEasing } from '../animations/easings'
import {
  getActionDurationMs,
  type AnimationAction,
  type CameraAction,
  type CameraState,
  type FadeInAction,
  type FadeOutAction,
  type HighlightAction,
  type MoveAction,
  type RotateAction,
  type ScaleAction,
} from '../schemas/presentation'
import type { EngineShapeState, PresentationEditorPort } from './editorPort'

/**
 * Shared context for one "run" (a step's actions, or a slide transition).
 *
 * Race-condition policy: `skip()` finishes every active handle immediately and
 * makes all remaining actions in the run apply their end state synchronously.
 * `cancel()` (slide exit / going backward) stops handles without applying end
 * states — the caller is expected to restore from snapshots afterwards.
 */
export class RunContext {
  skipped = false
  cancelled = false
  readonly handles = new Set<AnimationHandle>()

  constructor(
    readonly port: PresentationEditorPort,
    readonly animator: Animator,
    /** Original (pre-presentation) shape states, for e.g. fade-in target opacity. */
    readonly originalStates: ReadonlyMap<string, EngineShapeState>
  ) {}

  get settled(): boolean {
    return this.cancelled || (this.skipped && this.handles.size === 0)
  }

  skip(): void {
    this.skipped = true
    for (const handle of [...this.handles]) handle.finish()
  }

  cancel(): void {
    this.cancelled = true
    for (const handle of [...this.handles]) handle.cancel()
  }

  /** Track a handle for skip/cancel, await it, then untrack. */
  async wait(handle: AnimationHandle): Promise<void> {
    this.handles.add(handle)
    await handle.done
    this.handles.delete(handle)
  }
}

function existingTargets(ctx: RunContext, ids: string[]): string[] {
  // Shapes may have been deleted since the animation was authored; skip them.
  return ids.filter((id) => ctx.port.shapeExists(id))
}

function originalOpacity(ctx: RunContext, id: string): number {
  return ctx.originalStates.get(id)?.opacity ?? ctx.port.getShapeState(id)?.opacity ?? 1
}

/** Run one action with animation. Respects ctx.skipped/cancelled. */
export async function runAction(ctx: RunContext, action: AnimationAction): Promise<void> {
  if (ctx.cancelled) return
  if (ctx.skipped) {
    applyActionInstant(ctx, action)
    return
  }

  switch (action.type) {
    case 'sequence': {
      for (const child of action.actions) {
        if (ctx.cancelled) return
        await runAction(ctx, child)
      }
      return
    }
    case 'parallel': {
      await Promise.all(action.actions.map((child) => runAction(ctx, child)))
      return
    }
    case 'wait': {
      await ctx.wait(ctx.animator.delay(action.durationMs))
      return
    }
    case 'appear': {
      applyActionInstant(ctx, action)
      return
    }
    case 'disappear': {
      applyActionInstant(ctx, action)
      return
    }
    default:
      break
  }

  // Tweened actions share a delay/duration/easing envelope.
  if (action.delayMs && action.delayMs > 0) {
    await ctx.wait(ctx.animator.delay(action.delayMs))
    if (ctx.cancelled) return
    if (ctx.skipped) {
      applyActionInstant(ctx, action)
      return
    }
  }

  const durationMs = getActionDurationMs(action)
  const easing = getEasing(action.easing)

  switch (action.type) {
    case 'fadeIn':
      return runFadeIn(ctx, action, durationMs, easing)
    case 'fadeOut':
      return runFadeOut(ctx, action, durationMs, easing)
    case 'move':
      return runMove(ctx, action, durationMs, easing)
    case 'scale':
      return runScale(ctx, action, durationMs, easing)
    case 'rotate':
      return runRotate(ctx, action, durationMs, easing)
    case 'highlight':
      return runHighlight(ctx, action, durationMs, easing)
    case 'camera':
      return runCamera(ctx, action, durationMs, easing)
  }
}

/** Apply an action's end state synchronously (fast-forward / back-navigation replay). */
export function applyActionInstant(ctx: RunContext, action: AnimationAction): void {
  switch (action.type) {
    case 'sequence':
    case 'parallel':
      for (const child of action.actions) applyActionInstant(ctx, child)
      return
    case 'wait':
      return
    case 'appear':
    case 'fadeIn': {
      const ids = existingTargets(ctx, action.targetShapeIds)
      ctx.port.updateShapes(
        ids.map((id) => ({ id, opacity: originalOpacity(ctx, id), meta: { hidden: false } }))
      )
      return
    }
    case 'disappear': {
      const ids = existingTargets(ctx, action.targetShapeIds)
      ctx.port.updateShapes(ids.map((id) => ({ id, meta: { hidden: true } })))
      return
    }
    case 'fadeOut': {
      const ids = existingTargets(ctx, action.targetShapeIds)
      ctx.port.updateShapes(ids.map((id) => ({ id, opacity: 0, meta: { hidden: true } })))
      return
    }
    case 'move': {
      const ids = existingTargets(ctx, action.targetShapeIds)
      ctx.port.updateShapes(
        ids.flatMap((id) => {
          const state = ctx.port.getShapeState(id)
          return state ? [{ id, x: state.x + action.dx, y: state.y + action.dy }] : []
        })
      )
      return
    }
    case 'scale': {
      for (const id of existingTargets(ctx, action.targetShapeIds)) {
        ctx.port.resizeShapeBy(id, action.scale, action.scale)
      }
      return
    }
    case 'rotate': {
      const ids = existingTargets(ctx, action.targetShapeIds)
      if (ids.length) ctx.port.rotateShapesBy(ids, (action.degrees * Math.PI) / 180)
      return
    }
    case 'highlight': {
      applyHighlightColor(ctx, action)
      return
    }
    case 'camera': {
      ctx.port.setCamera({ ...ctx.port.getCamera(), ...action.camera })
      return
    }
  }
}

async function runFadeIn(
  ctx: RunContext,
  action: FadeInAction,
  durationMs: number,
  easing: (t: number) => number
): Promise<void> {
  const ids = existingTargets(ctx, action.targetShapeIds)
  if (!ids.length) return
  const targetOpacity = new Map(ids.map((id) => [id, originalOpacity(ctx, id)]))
  ctx.port.updateShapes(ids.map((id) => ({ id, opacity: 0, meta: { hidden: false } })))
  await ctx.wait(
    ctx.animator.tween({
      durationMs,
      easing,
      onUpdate: (t) => {
        ctx.port.updateShapes(ids.map((id) => ({ id, opacity: t * (targetOpacity.get(id) ?? 1) })))
      },
    })
  )
}

async function runFadeOut(
  ctx: RunContext,
  action: FadeOutAction,
  durationMs: number,
  easing: (t: number) => number
): Promise<void> {
  const ids = existingTargets(ctx, action.targetShapeIds)
  if (!ids.length) return
  const startOpacity = new Map(
    ids.map((id) => [id, ctx.port.getShapeState(id)?.opacity ?? 1] as const)
  )
  const handle = ctx.animator.tween({
    durationMs,
    easing,
    onUpdate: (t) => {
      ctx.port.updateShapes(
        ids.map((id) => ({ id, opacity: (1 - t) * (startOpacity.get(id) ?? 1) }))
      )
    },
  })
  await ctx.wait(handle)
  if (!ctx.cancelled) {
    ctx.port.updateShapes(ids.map((id) => ({ id, meta: { hidden: true } })))
  }
}

async function runMove(
  ctx: RunContext,
  action: MoveAction,
  durationMs: number,
  easing: (t: number) => number
): Promise<void> {
  const ids = existingTargets(ctx, action.targetShapeIds)
  if (!ids.length) return
  const starts = new Map(
    ids.flatMap((id) => {
      const state = ctx.port.getShapeState(id)
      return state ? [[id, { x: state.x, y: state.y }] as const] : []
    })
  )
  await ctx.wait(
    ctx.animator.tween({
      durationMs,
      easing,
      onUpdate: (t) => {
        ctx.port.updateShapes(
          [...starts].map(([id, start]) => ({
            id,
            x: start.x + action.dx * t,
            y: start.y + action.dy * t,
          }))
        )
      },
    })
  )
}

async function runScale(
  ctx: RunContext,
  action: ScaleAction,
  durationMs: number,
  easing: (t: number) => number
): Promise<void> {
  const ids = existingTargets(ctx, action.targetShapeIds)
  if (!ids.length) return
  // resizeShapeBy is relative, so apply per-frame ratios; onUpdate(1) makes the
  // final factor exact.
  const applied = new Map(ids.map((id) => [id, 1]))
  await ctx.wait(
    ctx.animator.tween({
      durationMs,
      easing,
      onUpdate: (t) => {
        const total = 1 + (action.scale - 1) * t
        for (const id of ids) {
          const prev = applied.get(id) ?? 1
          if (total !== prev) ctx.port.resizeShapeBy(id, total / prev, total / prev)
          applied.set(id, total)
        }
      },
    })
  )
}

async function runRotate(
  ctx: RunContext,
  action: RotateAction,
  durationMs: number,
  easing: (t: number) => number
): Promise<void> {
  const ids = existingTargets(ctx, action.targetShapeIds)
  if (!ids.length) return
  const totalRadians = (action.degrees * Math.PI) / 180
  let applied = 0
  await ctx.wait(
    ctx.animator.tween({
      durationMs,
      easing,
      onUpdate: (t) => {
        const target = totalRadians * t
        if (target !== applied) ctx.port.rotateShapesBy(ids, target - applied)
        applied = target
      },
    })
  )
}

async function runHighlight(
  ctx: RunContext,
  action: HighlightAction,
  durationMs: number,
  easing: (t: number) => number
): Promise<void> {
  const ids = existingTargets(ctx, action.targetShapeIds)
  if (!ids.length) return
  applyHighlightColor(ctx, action)
  // A scale pulse: grows to +12% mid-way and returns, so the end state is
  // geometry-neutral (instant apply = color change only).
  const applied = new Map(ids.map((id) => [id, 1]))
  const pulse = (t: number) => 1 + 0.12 * Math.sin(Math.PI * t)
  await ctx.wait(
    ctx.animator.tween({
      durationMs,
      easing,
      onUpdate: (t) => {
        const total = t >= 1 ? 1 : pulse(t)
        for (const id of ids) {
          const prev = applied.get(id) ?? 1
          if (total !== prev) ctx.port.resizeShapeBy(id, total / prev, total / prev)
          applied.set(id, total)
        }
      },
    })
  )
}

function applyHighlightColor(ctx: RunContext, action: HighlightAction): void {
  if (!action.color) return
  const ids = existingTargets(ctx, action.targetShapeIds)
  const partials = ids.flatMap((id) => {
    const state = ctx.port.getShapeState(id)
    // Only shapes that already have a color style (geo, draw, text, note, ...).
    return state && 'color' in state.props ? [{ id, props: { color: action.color } }] : []
  })
  if (partials.length) ctx.port.updateShapes(partials)
}

async function runCamera(
  ctx: RunContext,
  action: CameraAction,
  durationMs: number,
  easing: (t: number) => number
): Promise<void> {
  const from = ctx.port.getCamera()
  const to: CameraState = { ...from, ...action.camera }
  await tweenCamera(ctx, from, to, durationMs, easing)
}

export async function tweenCamera(
  ctx: RunContext,
  from: CameraState,
  to: CameraState,
  durationMs: number,
  easing: (t: number) => number
): Promise<void> {
  await ctx.wait(
    ctx.animator.tween({
      durationMs,
      easing,
      onUpdate: (t) => {
        ctx.port.setCamera({
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t,
          zoom: from.zoom + (to.zoom - from.zoom) * t,
        })
      },
    })
  )
}
