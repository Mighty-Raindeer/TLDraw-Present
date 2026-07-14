import { describe, expect, it } from 'vitest'
import {
  createEmptyPresentation,
  sortedSlides,
  sortedSteps,
  type Presentation,
} from '../../src/schemas/presentation'
import * as ops from '../../src/state/operations'

const camera = { x: 0, y: 0, zoom: 1 }

function presentationWithSlides(count: number): Presentation {
  let presentation = createEmptyPresentation('Test')
  for (let i = 0; i < count; i++) {
    presentation = ops.addSlideFromCamera(presentation, camera, `S${i}`).presentation
  }
  return presentation
}

describe('slide ordering', () => {
  it('assigns contiguous orders when adding slides', () => {
    const presentation = presentationWithSlides(3)
    expect(sortedSlides(presentation).map((s) => [s.name, s.order])).toEqual([
      ['S0', 0],
      ['S1', 1],
      ['S2', 2],
    ])
  })

  it('moves slides up and down and clamps at the ends', () => {
    const presentation = presentationWithSlides(3)
    const [, second] = sortedSlides(presentation)
    let moved = ops.moveSlide(presentation, second!.id, -1)
    expect(sortedSlides(moved).map((s) => s.name)).toEqual(['S1', 'S0', 'S2'])
    moved = ops.moveSlide(moved, second!.id, -1)
    expect(sortedSlides(moved).map((s) => s.name)).toEqual(['S1', 'S0', 'S2']) // clamped
    moved = ops.moveSlide(moved, second!.id, 5)
    expect(sortedSlides(moved).map((s) => s.name)).toEqual(['S0', 'S2', 'S1']) // clamped to end
  })

  it('re-normalizes orders after deletion', () => {
    const presentation = presentationWithSlides(3)
    const [, second] = sortedSlides(presentation)
    const next = ops.deleteSlide(presentation, second!.id)
    expect(sortedSlides(next).map((s) => [s.name, s.order])).toEqual([
      ['S0', 0],
      ['S2', 1],
    ])
  })
})

describe('duplicateSlide', () => {
  it('deep-copies steps with fresh ids and preserves animations', () => {
    let presentation = presentationWithSlides(2)
    const original = sortedSlides(presentation)[0]!
    presentation = ops.addStep(presentation, original.id).presentation
    const stepId = sortedSlides(presentation)[0]!.steps[0]!.id
    presentation = ops.addActionToStep(presentation, original.id, stepId, {
      type: 'fadeIn',
      targetShapeIds: ['x'],
      durationMs: 300,
    })

    const { presentation: next, slide: copy } = ops.duplicateSlide(presentation, original.id)
    expect(copy).not.toBeNull()
    expect(copy!.id).not.toBe(original.id)
    expect(copy!.name).toBe('S0 (copy)')
    expect(sortedSlides(next).map((s) => s.name)).toEqual(['S0', 'S0 (copy)', 'S1'])

    const copiedStep = copy!.steps[0]!
    expect(copiedStep.id).not.toBe(stepId)
    expect(copiedStep.actions).toEqual([{ type: 'fadeIn', targetShapeIds: ['x'], durationMs: 300 }])
    // The original is untouched.
    const originalAfter = sortedSlides(next)[0]!
    expect(originalAfter.steps[0]!.id).toBe(stepId)
  })
})

describe('step ordering', () => {
  it('adds, reorders, and deletes steps with contiguous orders', () => {
    let presentation = presentationWithSlides(1)
    const slideId = sortedSlides(presentation)[0]!.id
    presentation = ops.addStep(presentation, slideId).presentation
    presentation = ops.addStep(presentation, slideId, { type: 'timer', delayMs: 500 }).presentation
    presentation = ops.addStep(presentation, slideId).presentation

    let steps = sortedSteps(sortedSlides(presentation)[0]!)
    expect(steps.map((s) => s.order)).toEqual([0, 1, 2])
    const timerStep = steps[1]!

    presentation = ops.moveStep(presentation, slideId, timerStep.id, -1)
    steps = sortedSteps(sortedSlides(presentation)[0]!)
    expect(steps[0]!.id).toBe(timerStep.id)
    expect(steps.map((s) => s.order)).toEqual([0, 1, 2])

    presentation = ops.deleteStep(presentation, slideId, timerStep.id)
    steps = sortedSteps(sortedSlides(presentation)[0]!)
    expect(steps).toHaveLength(2)
    expect(steps.map((s) => s.order)).toEqual([0, 1])
  })

  it('updates triggers and edits actions in place', () => {
    let presentation = presentationWithSlides(1)
    const slideId = sortedSlides(presentation)[0]!.id
    const { presentation: withStep, step } = ops.addStep(presentation, slideId)
    presentation = withStep
    presentation = ops.updateStepTrigger(presentation, slideId, step!.id, {
      type: 'timer',
      delayMs: 250,
    })
    presentation = ops.addActionToStep(presentation, slideId, step!.id, {
      type: 'move',
      targetShapeIds: ['x'],
      dx: 1,
      dy: 2,
    })
    presentation = ops.updateAction(presentation, slideId, step!.id, 0, {
      type: 'move',
      targetShapeIds: ['x'],
      dx: 9,
      dy: 9,
    })

    const updated = sortedSlides(presentation)[0]!.steps[0]!
    expect(updated.trigger).toEqual({ type: 'timer', delayMs: 250 })
    expect(updated.actions[0]).toMatchObject({ dx: 9, dy: 9 })

    presentation = ops.deleteAction(presentation, slideId, step!.id, 0)
    expect(sortedSlides(presentation)[0]!.steps[0]!.actions).toHaveLength(0)
  })
})
