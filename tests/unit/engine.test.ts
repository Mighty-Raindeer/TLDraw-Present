import { describe, expect, it } from 'vitest'
import { Animator } from '../../src/animations/animator'
import { PresentationEngine } from '../../src/presentation/engine'
import type { AnimationStep, Presentation } from '../../src/schemas/presentation'
import { flush, makePresentation, makeSlide, ManualDriver, MockPort, runUntilIdle } from './helpers'

function setup(presentation: Presentation, port = new MockPort()) {
  const driver = new ManualDriver()
  const engine = new PresentationEngine(port, new Animator(driver))
  engine.loadPresentation(presentation)
  return { engine, driver, port }
}

let stepCounter = 0
function step(partial: Partial<AnimationStep>): AnimationStep {
  stepCounter++
  return {
    id: `step-${stepCounter}`,
    order: 0,
    trigger: { type: 'click' },
    actions: [],
    ...partial,
  }
}

function fadeMovePresentation() {
  // Slide 1: fade in 'a', then move 'b'. Slide 2: appear 'c'.
  return makePresentation([
    makeSlide({
      camera: { x: 0, y: 0, zoom: 1 },
      steps: [
        step({
          order: 0,
          actions: [{ type: 'fadeIn', targetShapeIds: ['a'], durationMs: 400 }],
        }),
        step({
          order: 1,
          actions: [{ type: 'move', targetShapeIds: ['b'], dx: 100, dy: 50, durationMs: 400 }],
        }),
      ],
    }),
    makeSlide({
      camera: { x: -500, y: 0, zoom: 2 },
      steps: [step({ order: 0, actions: [{ type: 'appear', targetShapeIds: ['c'] }] })],
    }),
  ])
}

function portWithAbc() {
  const port = new MockPort()
  port.addShape('a', { opacity: 0.8 })
  port.addShape('b', { x: 10, y: 20 })
  port.addShape('c')
  return port
}

describe('slide entry and initial state', () => {
  it('hides shapes whose first action reveals them, and moves the camera', async () => {
    const port = portWithAbc()
    const { engine, driver } = setup(fadeMovePresentation(), port)
    await engine.startPresentation()
    await runUntilIdle(engine, driver)

    expect(port.isHidden('a')).toBe(true) // fadeIn target starts hidden
    expect(port.isHidden('b')).toBe(false)
    expect(port.getCamera()).toEqual({ x: 0, y: 0, zoom: 1 })
    expect(engine.getPlaybackState()).toMatchObject({
      isPresenting: true,
      currentSlideIndex: 0,
      currentStepIndex: 0,
      totalSteps: 2,
      isSlideComplete: false,
    })
  })

  it('animates the camera transition when transitionMs is set', async () => {
    const presentation = fadeMovePresentation()
    presentation.slides[0]!.transitionMs = 500
    const port = portWithAbc()
    port.camera = { x: 100, y: 100, zoom: 0.5 }
    const { engine, driver } = setup(presentation, port)

    void engine.startPresentation()
    await flush()
    expect(engine.getPlaybackState().isAnimating).toBe(true)
    driver.tick(250)
    await flush()
    const mid = port.getCamera()
    expect(mid.x).toBeGreaterThan(0)
    expect(mid.x).toBeLessThan(100)
    await runUntilIdle(engine, driver)
    expect(port.getCamera()).toEqual({ x: 0, y: 0, zoom: 1 })
  })
})

describe('next-step logic', () => {
  it('plays steps in order and completes the slide', async () => {
    const port = portWithAbc()
    const { engine, driver } = setup(fadeMovePresentation(), port)
    await engine.startPresentation()
    await runUntilIdle(engine, driver)

    void engine.next()
    await runUntilIdle(engine, driver)
    expect(port.isHidden('a')).toBe(false)
    expect(port.getShapeState('a')!.opacity).toBeCloseTo(0.8) // restored to original, not 1
    expect(engine.getPlaybackState().currentStepIndex).toBe(1)

    void engine.next()
    await runUntilIdle(engine, driver)
    expect(port.getShapeState('b')).toMatchObject({ x: 110, y: 70 })
    expect(engine.getPlaybackState().isSlideComplete).toBe(true)
  })

  it('advances to the next slide when the slide is complete', async () => {
    const port = portWithAbc()
    const { engine, driver } = setup(fadeMovePresentation(), port)
    await engine.startPresentation()
    await runUntilIdle(engine, driver)
    for (let i = 0; i < 3; i++) {
      void engine.next()
      await runUntilIdle(engine, driver)
    }
    expect(engine.getPlaybackState().currentSlideIndex).toBe(1)
    expect(port.getCamera()).toEqual({ x: -500, y: 0, zoom: 2 })
    // Slide 1's shapes were restored when leaving it.
    expect(port.isHidden('a')).toBe(false)
    expect(port.getShapeState('b')).toMatchObject({ x: 10, y: 20 })
  })

  it('ends the presentation on next() after the last slide completes, restoring all shapes', async () => {
    const port = portWithAbc()
    const { engine, driver } = setup(fadeMovePresentation(), port)
    await engine.startPresentation()
    await runUntilIdle(engine, driver)
    for (let i = 0; i < 5; i++) {
      void engine.next()
      await runUntilIdle(engine, driver)
    }
    expect(engine.getPlaybackState().isPresenting).toBe(false)
    expect(port.getShapeState('a')).toMatchObject({ opacity: 0.8 })
    expect(port.getShapeState('b')).toMatchObject({ x: 10, y: 20 })
    expect(port.isHidden('a')).toBe(false)
    expect(port.isHidden('c')).toBe(false)
  })
})

describe('rapid repeated input', () => {
  it('a second next() finishes the running animation instead of queueing', async () => {
    const port = portWithAbc()
    const { engine, driver } = setup(fadeMovePresentation(), port)
    await engine.startPresentation()
    await runUntilIdle(engine, driver)

    void engine.next() // starts the 400ms fadeIn
    await flush()
    driver.tick(50)
    await flush()
    expect(engine.getPlaybackState().isAnimating).toBe(true)

    void engine.next() // should finish it instantly, not queue
    await flush()
    expect(port.getShapeState('a')!.opacity).toBeCloseTo(0.8)
    expect(engine.getPlaybackState()).toMatchObject({
      currentStepIndex: 1,
      isAnimating: false,
    })

    // A burst of next() calls never skips more than one boundary at a time.
    void engine.next()
    void engine.next()
    void engine.next()
    await runUntilIdle(engine, driver)
    expect(engine.getPlaybackState().currentSlideIndex).toBe(0)
    expect(engine.getPlaybackState().currentStepIndex).toBe(2)
  })
})

describe('previous-step logic', () => {
  it('goes back one step by rebuilding state', async () => {
    const port = portWithAbc()
    const { engine, driver } = setup(fadeMovePresentation(), port)
    await engine.startPresentation()
    await runUntilIdle(engine, driver)
    void engine.next()
    await runUntilIdle(engine, driver)
    void engine.next()
    await runUntilIdle(engine, driver)
    expect(port.getShapeState('b')).toMatchObject({ x: 110, y: 70 })

    await engine.previous()
    expect(engine.getPlaybackState().currentStepIndex).toBe(1)
    expect(port.getShapeState('b')).toMatchObject({ x: 10, y: 20 }) // move undone
    expect(port.isHidden('a')).toBe(false) // step 1 still applied

    await engine.previous()
    expect(engine.getPlaybackState().currentStepIndex).toBe(0)
    expect(port.isHidden('a')).toBe(true)
  })

  it('goes to the previous slide fully played', async () => {
    const port = portWithAbc()
    const { engine, driver } = setup(fadeMovePresentation(), port)
    await engine.startPresentation(1)
    await runUntilIdle(engine, driver)
    expect(engine.getPlaybackState().currentSlideIndex).toBe(1)

    void engine.previous()
    await runUntilIdle(engine, driver)
    expect(engine.getPlaybackState()).toMatchObject({
      currentSlideIndex: 0,
      currentStepIndex: 2,
      isSlideComplete: true,
    })
    expect(port.isHidden('a')).toBe(false)
    expect(port.getShapeState('b')).toMatchObject({ x: 110, y: 70 })
  })

  it('interrupts a running animation and rewinds cleanly', async () => {
    const port = portWithAbc()
    const { engine, driver } = setup(fadeMovePresentation(), port)
    await engine.startPresentation()
    await runUntilIdle(engine, driver)
    void engine.next()
    await runUntilIdle(engine, driver)
    void engine.next() // start move animation
    await flush()
    driver.tick(100)
    await flush()

    await engine.previous() // during the animation
    await runUntilIdle(engine, driver)
    expect(engine.getPlaybackState().currentStepIndex).toBe(0)
    expect(port.getShapeState('b')).toMatchObject({ x: 10, y: 20 })
    expect(port.isHidden('a')).toBe(true)
  })
})

describe('timer triggers', () => {
  function timerPresentation() {
    return makePresentation([
      makeSlide({
        steps: [
          step({
            order: 0,
            trigger: { type: 'timer', delayMs: 1000 },
            actions: [{ type: 'appear', targetShapeIds: ['a'] }],
          }),
          step({
            order: 1,
            actions: [{ type: 'appear', targetShapeIds: ['b'] }],
          }),
        ],
      }),
      makeSlide({ steps: [] }),
    ])
  }

  function timerPort() {
    const port = new MockPort()
    port.addShape('a', { meta: { hidden: true } })
    port.addShape('b', { meta: { hidden: true } })
    return port
  }

  it('fires after the delay and respects it', async () => {
    const port = timerPort()
    const { engine, driver } = setup(timerPresentation(), port)
    await engine.startPresentation()
    await flush()
    expect(engine.getPlaybackState().hasPendingTimer).toBe(true)

    driver.tick(999)
    await flush()
    expect(port.isHidden('a')).toBe(true)
    driver.tick(1)
    await flush()
    expect(port.isHidden('a')).toBe(false)
    expect(engine.getPlaybackState().currentStepIndex).toBe(1)
  })

  it('next() during a pending timer fires the step immediately', async () => {
    const port = timerPort()
    const { engine, driver } = setup(timerPresentation(), port)
    await engine.startPresentation()
    await flush()
    void engine.next()
    await runUntilIdle(engine, driver)
    expect(port.isHidden('a')).toBe(false)
    expect(engine.getPlaybackState().currentStepIndex).toBe(1)
    // The original timer must not fire again later.
    driver.tick(5000)
    await flush()
    expect(engine.getPlaybackState().currentStepIndex).toBe(1)
  })

  it('is cancelled when leaving the slide', async () => {
    const port = timerPort()
    const { engine, driver } = setup(timerPresentation(), port)
    await engine.startPresentation()
    await flush()
    await engine.goToSlide(1)
    driver.tick(5000)
    await flush()
    expect(port.isHidden('a')).toBe(true) // restored, timer never fired
    expect(engine.getPlaybackState().currentSlideIndex).toBe(1)
  })

  it('stops when the presentation ends', async () => {
    const port = timerPort()
    const { engine, driver } = setup(timerPresentation(), port)
    await engine.startPresentation()
    await flush()
    engine.endPresentation()
    driver.tick(5000)
    await flush()
    expect(engine.getPlaybackState().isPresenting).toBe(false)
    expect(port.isHidden('a')).toBe(true) // back to document state
  })

  it('does not run after navigating backward', async () => {
    const port = timerPort()
    const { engine, driver } = setup(timerPresentation(), port)
    await engine.startPresentation()
    await flush()
    driver.tick(1000)
    await flush()
    expect(engine.getPlaybackState().currentStepIndex).toBe(1)

    await engine.previous() // back before the timer step
    driver.tick(5000)
    await flush()
    expect(engine.getPlaybackState().currentStepIndex).toBe(0)
    expect(port.isHidden('a')).toBe(true)
  })

  it('does not create duplicate timers when the slide is replayed', async () => {
    const port = timerPort()
    const { engine, driver } = setup(timerPresentation(), port)
    await engine.startPresentation()
    await flush()
    void engine.resetSlide()
    await flush()
    void engine.resetSlide()
    await runUntilIdle(engine, driver) // waits out the single pending timer
    expect(engine.getPlaybackState().currentStepIndex).toBe(1)
  })

  it('supports mixed click and timer steps in one slide', async () => {
    const port = timerPort()
    const { engine, driver } = setup(timerPresentation(), port)
    await engine.startPresentation()
    await flush()
    driver.tick(1000) // timer step fires
    await flush()
    expect(port.isHidden('a')).toBe(false)
    expect(port.isHidden('b')).toBe(true) // click step waits for input
    void engine.next()
    await runUntilIdle(engine, driver)
    expect(port.isHidden('b')).toBe(false)
    expect(engine.getPlaybackState().isSlideComplete).toBe(true)
  })
})

describe('state restoration and robustness', () => {
  it('restores highlight color changes when the presentation ends', async () => {
    const port = new MockPort()
    port.addShape('a', { props: { color: 'black' } })
    const presentation = makePresentation([
      makeSlide({
        steps: [
          step({
            order: 0,
            actions: [{ type: 'highlight', targetShapeIds: ['a'], color: 'red', durationMs: 200 }],
          }),
        ],
      }),
    ])
    const { engine, driver } = setup(presentation, port)
    await engine.startPresentation()
    await runUntilIdle(engine, driver)
    void engine.next()
    await runUntilIdle(engine, driver)
    expect(port.getShapeState('a')!.props.color).toBe('red')
    expect(port.getShapeState('a')!.props.w).toBeCloseTo(100) // pulse is net-zero

    engine.endPresentation()
    expect(port.getShapeState('a')!.props.color).toBe('black')
  })

  it('ignores deleted shape ids without throwing', async () => {
    const port = new MockPort()
    port.addShape('real')
    const presentation = makePresentation([
      makeSlide({
        steps: [
          step({
            order: 0,
            actions: [
              { type: 'fadeIn', targetShapeIds: ['ghost', 'real'], durationMs: 100 },
              { type: 'move', targetShapeIds: ['ghost'], dx: 50, dy: 0, durationMs: 100 },
            ],
          }),
        ],
      }),
    ])
    const { engine, driver } = setup(presentation, port)
    await engine.startPresentation()
    await runUntilIdle(engine, driver)
    void engine.next()
    await runUntilIdle(engine, driver)
    expect(port.isHidden('real')).toBe(false)
    expect(engine.getPlaybackState().isSlideComplete).toBe(true)
  })

  it('camera actions apply and rewind with previous()', async () => {
    const port = new MockPort()
    port.addShape('a')
    const presentation = makePresentation([
      makeSlide({
        camera: { x: 0, y: 0, zoom: 1 },
        steps: [
          step({
            order: 0,
            actions: [{ type: 'camera', camera: { x: -300, zoom: 3 }, durationMs: 200 }],
          }),
        ],
      }),
    ])
    const { engine, driver } = setup(presentation, port)
    await engine.startPresentation()
    await runUntilIdle(engine, driver)
    void engine.next()
    await runUntilIdle(engine, driver)
    expect(port.getCamera()).toEqual({ x: -300, y: 0, zoom: 3 })

    await engine.previous()
    expect(port.getCamera()).toEqual({ x: 0, y: 0, zoom: 1 })
  })

  it('runs wait, sequence, and parallel groups', async () => {
    const port = new MockPort()
    port.addShape('a', { meta: { hidden: true } })
    port.addShape('b', { meta: { hidden: true } })
    const presentation = makePresentation([
      makeSlide({
        steps: [
          step({
            order: 0,
            actions: [
              {
                type: 'sequence',
                actions: [
                  {
                    type: 'parallel',
                    actions: [
                      { type: 'fadeIn', targetShapeIds: ['a'], durationMs: 200 },
                      { type: 'fadeIn', targetShapeIds: ['b'], durationMs: 200 },
                    ],
                  },
                  { type: 'wait', durationMs: 300 },
                  { type: 'move', targetShapeIds: ['a'], dx: 10, dy: 0, durationMs: 100 },
                ],
              },
            ],
          }),
        ],
      }),
    ])
    const { engine, driver } = setup(presentation, port)
    await engine.startPresentation()
    await runUntilIdle(engine, driver)

    void engine.next()
    await flush()
    driver.tick(200) // both fades complete together
    await flush()
    expect(port.isHidden('a')).toBe(false)
    expect(port.isHidden('b')).toBe(false)
    expect(port.getShapeState('a')!.x).toBe(0) // still waiting

    await runUntilIdle(engine, driver)
    expect(port.getShapeState('a')!.x).toBe(10)
  })
})
