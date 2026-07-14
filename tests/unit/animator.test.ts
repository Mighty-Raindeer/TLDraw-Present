import { describe, expect, it } from 'vitest'
import { Animator } from '../../src/animations/animator'
import { EASING_FUNCTIONS } from '../../src/animations/easings'
import { ManualDriver } from './helpers'

describe('Animator.tween', () => {
  it('progresses with time and ends exactly at 1', async () => {
    const driver = new ManualDriver()
    const animator = new Animator(driver)
    const values: number[] = []
    const handle = animator.tween({
      durationMs: 100,
      easing: EASING_FUNCTIONS.linear,
      onUpdate: (t) => values.push(t),
    })
    driver.tick(50)
    driver.tick(25)
    driver.tick(50) // past the end
    expect(await handle.done).toBe(true)
    expect(values.at(-1)).toBe(1)
    expect(values).toContain(0.5)
    expect(values).toContain(0.75)
  })

  it('finish() jumps to the end state immediately', async () => {
    const driver = new ManualDriver()
    const animator = new Animator(driver)
    const values: number[] = []
    const handle = animator.tween({
      durationMs: 1000,
      easing: EASING_FUNCTIONS.linear,
      onUpdate: (t) => values.push(t),
    })
    handle.finish()
    expect(await handle.done).toBe(true)
    expect(values).toEqual([1])
  })

  it('cancel() stops without applying the end state', async () => {
    const driver = new ManualDriver()
    const animator = new Animator(driver)
    const values: number[] = []
    const handle = animator.tween({
      durationMs: 1000,
      easing: EASING_FUNCTIONS.linear,
      onUpdate: (t) => values.push(t),
    })
    driver.tick(100)
    handle.cancel()
    driver.tick(2000)
    expect(await handle.done).toBe(false)
    expect(values.at(-1)).toBeLessThan(1)
  })

  it('zero-duration tweens complete synchronously', async () => {
    const animator = new Animator(new ManualDriver())
    const values: number[] = []
    const handle = animator.tween({
      durationMs: 0,
      easing: EASING_FUNCTIONS.linear,
      onUpdate: (t) => values.push(t),
    })
    expect(values).toEqual([1])
    expect(await handle.done).toBe(true)
  })
})

describe('Animator.delay', () => {
  it('resolves true when time elapses', async () => {
    const driver = new ManualDriver()
    const animator = new Animator(driver)
    const handle = animator.delay(200)
    driver.tick(199)
    driver.tick(1)
    expect(await handle.done).toBe(true)
  })

  it('resolves false when cancelled and does not fire later', async () => {
    const driver = new ManualDriver()
    const animator = new Animator(driver)
    const handle = animator.delay(200)
    handle.cancel()
    driver.tick(500)
    expect(await handle.done).toBe(false)
  })

  it('finish() fires early', async () => {
    const driver = new ManualDriver()
    const animator = new Animator(driver)
    const handle = animator.delay(10_000)
    handle.finish()
    expect(await handle.done).toBe(true)
  })
})

describe('Animator.cancelAll', () => {
  it('cancels every active tween and delay', async () => {
    const driver = new ManualDriver()
    const animator = new Animator(driver)
    const tween = animator.tween({
      durationMs: 1000,
      easing: EASING_FUNCTIONS.linear,
      onUpdate: () => {},
    })
    const delay = animator.delay(1000)
    animator.cancelAll()
    expect(await tween.done).toBe(false)
    expect(await delay.done).toBe(false)
  })
})
