import type { EasingFn } from './easings'

/**
 * A handle to a running tween or delay.
 *
 * - `finish()` jumps to the end state (final `onUpdate(1)`) and resolves `done` with `true`.
 * - `cancel()` stops without applying the end state and resolves `done` with `false`.
 *
 * `done` never rejects, so callers can always `await` safely.
 */
export interface AnimationHandle {
  readonly done: Promise<boolean>
  finish(): void
  cancel(): void
}

/** Injectable clock/scheduler so unit tests can drive animations deterministically. */
export interface AnimatorDriver {
  now(): number
  requestFrame(cb: (nowMs: number) => void): number
  cancelFrame(handle: number): void
  setTimeout(cb: () => void, ms: number): ReturnType<typeof setTimeout>
  clearTimeout(handle: ReturnType<typeof setTimeout>): void
}

function createDefaultDriver(): AnimatorDriver {
  const hasRaf = typeof requestAnimationFrame === 'function'
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

  if (!hasRaf) {
    return {
      now,
      requestFrame: (cb) => setTimeout(() => cb(now()), 16) as unknown as number,
      cancelFrame: (handle) => clearTimeout(handle as unknown as ReturnType<typeof setTimeout>),
      setTimeout: (cb, ms) => setTimeout(cb, ms),
      clearTimeout: (handle) => clearTimeout(handle),
    }
  }

  // Browsers throttle (or fully pause) requestAnimationFrame for hidden or
  // occluded pages, which would stall animations forever — and with them the
  // engine's isAnimating state. Race each frame against a timeout fallback so
  // playback always makes progress.
  let nextHandle = 1
  const frames = new Map<number, { rafId: number; timeoutId: ReturnType<typeof setTimeout> }>()
  return {
    now,
    requestFrame: (cb) => {
      const handle = nextHandle++
      const fire = (nowMs: number) => {
        const entry = frames.get(handle)
        if (!entry) return
        frames.delete(handle)
        cancelAnimationFrame(entry.rafId)
        clearTimeout(entry.timeoutId)
        cb(nowMs)
      }
      frames.set(handle, {
        rafId: requestAnimationFrame(fire),
        timeoutId: setTimeout(() => fire(now()), 100),
      })
      return handle
    },
    cancelFrame: (handle) => {
      const entry = frames.get(handle)
      if (!entry) return
      frames.delete(handle)
      cancelAnimationFrame(entry.rafId)
      clearTimeout(entry.timeoutId)
    },
    setTimeout: (cb, ms) => setTimeout(cb, ms),
    clearTimeout: (handle) => clearTimeout(handle),
  }
}

export interface TweenOpts {
  durationMs: number
  easing: EasingFn
  /** Called with eased progress in [0, 1]. Guaranteed to be called with exactly 1 unless cancelled. */
  onUpdate(easedT: number): void
}

/**
 * A small requestAnimationFrame tween/delay engine.
 *
 * Built instead of `editor.animateShape` because presentation playback needs
 * handles that can be finished-immediately (skip) or cancelled (slide exit),
 * which tldraw's fire-and-forget animations don't expose.
 */
export class Animator {
  private active = new Set<AnimationHandle>()

  constructor(private driver: AnimatorDriver = createDefaultDriver()) {}

  tween(opts: TweenOpts): AnimationHandle {
    const { durationMs, easing, onUpdate } = opts
    let settled = false
    let frame: number | null = null
    let resolveDone!: (completed: boolean) => void
    const done = new Promise<boolean>((resolve) => (resolveDone = resolve))

    const settle = (completed: boolean) => {
      if (settled) return
      settled = true
      if (frame !== null) this.driver.cancelFrame(frame)
      this.active.delete(handle)
      if (completed) onUpdate(1)
      resolveDone(completed)
    }

    const handle: AnimationHandle = {
      done,
      finish: () => settle(true),
      cancel: () => settle(false),
    }

    if (durationMs <= 0) {
      settle(true)
      return handle
    }

    const start = this.driver.now()
    const loop = (nowMs: number) => {
      if (settled) return
      const t = Math.min(1, (nowMs - start) / durationMs)
      if (t >= 1) {
        settle(true)
        return
      }
      onUpdate(easing(t))
      frame = this.driver.requestFrame(loop)
    }
    this.active.add(handle)
    frame = this.driver.requestFrame(loop)
    return handle
  }

  /** A cancellable delay. `finish()` fires it early (`done` resolves `true`). */
  delay(ms: number): AnimationHandle {
    let settled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    let resolveDone!: (completed: boolean) => void
    const done = new Promise<boolean>((resolve) => (resolveDone = resolve))

    const settle = (completed: boolean) => {
      if (settled) return
      settled = true
      if (timer !== null) this.driver.clearTimeout(timer)
      this.active.delete(handle)
      resolveDone(completed)
    }

    const handle: AnimationHandle = {
      done,
      finish: () => settle(true),
      cancel: () => settle(false),
    }

    if (ms <= 0) {
      settle(true)
      return handle
    }
    this.active.add(handle)
    timer = this.driver.setTimeout(() => settle(true), ms)
    return handle
  }

  /** Cancel everything without applying end states (used when tearing down). */
  cancelAll(): void {
    for (const handle of [...this.active]) handle.cancel()
  }
}
